import { createRequestHandler } from 'react-router'
import { DurableObject } from 'cloudflare:workers'
import { biography, moderator, restore, transition, snapshot } from './state.js'
import { roundMs } from './agenda.js'
import { Invitations, hostMatches } from './invitations.js'
import { validateRecipients } from './recipients.js'
import { sendInvitations } from './email.js'
import { tourAsset } from './tour.js'

const handleRequest = createRequestHandler(
  () => import('virtual:react-router/server-build'),
  import.meta.env.MODE,
)

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const media = tourAsset(url.pathname, request, env.TOUR)
    if (media) return media
    if (url.pathname === '/directo' && request.method === 'GET')
      return env.EVENT.getByName('encuentro-2026').fetch(request)
    if (url.pathname === '/invitation') {
      if (
        request.method !== 'POST' ||
        request.headers.get('Origin') !== url.origin ||
        request.headers.get('content-type') !== 'application/json' ||
        Number(request.headers.get('content-length') || Infinity) > 160
      )
        return new Response(null, { status: 403 })
      return env.EVENT.getByName('encuentro-2026').fetch(request)
    }
    if (url.pathname !== '/live') return handleRequest(request)
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket required', { status: 426 })
    if (request.headers.get('Origin') !== url.origin)
      return new Response('Invalid origin', { status: 403 })
    return env.EVENT.getByName('encuentro-2026').fetch(request)
  },
}

function deliver(socket, data) {
  try {
    socket.send(JSON.stringify(data))
  } catch {
    /* The peer disconnected before broadcast. */
  }
}

export class EventRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.limits = new WeakMap()
    this.sessions = new Map()
    this.invitations = new Invitations(ctx.storage.sql)
    for (const socket of ctx.getWebSockets()) {
      const user = socket.deserializeAttachment()
      if (user?.authorized && user.expires > Date.now()) {
        if (user.host) user.avatar = moderator.avatar
        this.sessions.set(socket, user)
      } else if (user) socket.close(4001, 'Invitation required')
    }
    ctx.blockConcurrencyWhile(async () => {
      this.state = restore(await ctx.storage.get('stage'))
    })
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request) {
    if (new URL(request.url).pathname === '/directo')
      return Response.json(
        { url: this.state.youtube },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    if (request.method === 'POST') {
      const body = await request.json().catch(() => null)
      const ticket = await this.invitations.lookup(body?.ticket)
      return Response.json(
        ticket && !ticket.screen && !ticket.spectator
          ? { name: ticket.name, avatar: ticket.avatar, bio: this.invitations.getBio(ticket.id) }
          : null,
        {
          status: ticket && !ticket.screen && !ticket.spectator ? 200 : 403,
          headers: { 'Cache-Control': 'no-store' },
        },
      )
    }
    if (this.sessions.size >= 100) return new Response('Room full', { status: 503 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  presence({ only, handChanged } = {}) {
    const unique = new Map()
    for (const user of this.sessions.values()) {
      if (!user.screen && !user.spectator && (!unique.has(user.id) || user.hand))
        unique.set(user.id, user)
    }
    const roster = Array.from(unique.values(), ({ name, avatar, tag, hand, host, bio }) => ({
      name,
      avatar,
      tag,
      hand,
      host,
      bio: bio || '',
    }))
    const profiles = roster.map(({ name, avatar, host, bio }) => ({ name, avatar, host, bio }))
    const count = roster.length
    for (const [ws, user] of this.sessions) {
      if (user.screen || (only && ws !== only)) continue
      if (handChanged && !user.host && ws !== handChanged) continue
      deliver(ws, {
        type: 'presence',
        count,
        hand: user.hand,
        bio: user.bio,
        roster: user.host ? roster : profiles,
      })
    }
  }

  update(ws, user) {
    this.sessions.set(ws, user)
    ws.serializeAttachment(user)
  }

  saveBio(id, bio) {
    this.invitations.saveBio(id, bio)
    for (const [peer, person] of this.sessions)
      if (person.id === id) this.update(peer, { ...person, bio })
  }

  broadcast(onlyId) {
    const { ballots, answers } = this.state
    const packet = snapshot(this.state, '', Date.now())
    for (const [peer, other] of this.sessions) {
      if (onlyId && other.id !== onlyId) continue
      deliver(peer, { ...packet, mine: ballots[other.id] || [], picks: answers[other.id] || [] })
    }
  }

  // The six deadlines are absolute. Only publishing the final totals needs a wake-up.
  async alarm() {
    const start = this.state.roundStart
    if (start === null) return
    if (Date.now() < start + roundMs) return this.ctx.storage.setAlarm(start + roundMs)
    this.broadcast()
  }

  async join(ws, msg) {
    const host = !!msg.key && hostMatches(msg.key, this.env.HOST_KEY)
    if (msg.key && !host) return ws.close(4003, 'Invalid key')
    const ticket = host ? null : await this.invitations.lookup(msg.ticket)
    if (
      !host &&
      (!ticket ||
        ticket.screen !== !!msg.screen ||
        ticket.spectator !== !!msg.spectator ||
        (!ticket.screen && !ticket.spectator && msg.ready !== true))
    )
      return ws.close(4001, 'Invitation required')
    if (this.sessions.size >= 100) return ws.close(1013, 'Room full')
    const user = {
      authorized: true,
      expires: ticket?.expires ?? Number.MAX_SAFE_INTEGER,
      id: ticket?.id ?? 'moderator',
      tag: crypto.randomUUID(),
      host,
      hand: false,
      screen: !!ticket?.screen,
      spectator: !!ticket?.spectator,
      name: host ? moderator.name : ticket.name,
      avatar: host ? moderator.avatar : ticket.avatar,
    }
    if (!user.screen && !user.spectator) {
      user.bio = this.invitations.getBio(user.id)
      if (msg.bio !== undefined) {
        const bio = biography(msg.bio)
        if (bio === undefined) return ws.close(1008, 'Invalid biography')
        if (bio !== user.bio) this.saveBio(user.id, bio)
        user.bio = bio
      }
    }
    this.update(ws, user)
    deliver(ws, { type: 'welcome', host, tag: user.tag, name: user.name, avatar: user.avatar })
    deliver(ws, snapshot(this.state, user.id, Date.now()))
    if (!user.screen) this.presence({ only: user.spectator ? ws : undefined })
  }

  async invite(ws, msg, budget) {
    const screen = msg.type === 'screenLink'
    const spectator = msg.type === 'spectatorLink'
    const readOnly = screen || spectator
    const reply = (data) => deliver(ws, { type: 'invitation', screen, spectator, ...data })
    const { people, errors } = readOnly ? {} : validateRecipients(msg.people)
    if (!readOnly && errors.length) return reply({ error: errors[0] })
    if (!readOnly && (typeof msg.batch !== 'string' || !/^[a-f0-9-]{36}$/.test(msg.batch)))
      return reply({ error: 'Vuelve a crear la invitación.' })
    if (budget.sending || (!readOnly && Date.now() - (budget.lastInvite || 0) < 1000))
      return reply({ error: 'Espera un momento antes de crear otra invitación.' })
    budget.sending = true
    if (!readOnly) budget.lastInvite = Date.now()
    try {
      const entries = await this.invitations.create(
        readOnly ? [null] : people,
        this.env.HOST_KEY,
        readOnly ? crypto.randomUUID() : msg.batch,
        spectator,
      )
      if (readOnly) return reply({ ticket: entries[0].ticket })
      const { sent, error } = await sendInvitations(this.env.RESEND_API_KEY, entries)
      reply({
        error,
        items: entries.map(({ ticket, email }, i) => ({ ticket, email, sent: !!sent?.[i] })),
      })
    } catch {
      reply({ error: 'No se pudieron crear los enlaces. Inténtalo de nuevo.' })
    } finally {
      budget.sending = false
    }
  }

  async webSocketMessage(ws, raw) {
    const user = this.sessions.get(ws)
    if (typeof raw !== 'string' || raw.length > (user?.host ? 48000 : 1600))
      return ws.close(1009, 'Invalid packet')
    const now = Date.now()
    const budget = this.limits.get(ws) ?? { since: now, count: 0, cursor: 0, vote: 0 }
    if (now - budget.since >= 1000) {
      budget.since = now
      budget.count = 0
    }
    this.limits.set(ws, budget)
    if (++budget.count > 35) return ws.close(1008, 'Too many messages')
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!msg || typeof msg.type !== 'string') return
    if (!user) return msg.type === 'join' ? this.join(ws, msg) : ws.close(1008, 'Join first')
    if (user.expires <= now) return ws.close(4001, 'Invitation expired')
    if (user.screen || user.spectator) return
    if (msg.type === 'bio') {
      const bio = biography(msg.bio)
      if (bio === undefined) return deliver(ws, { type: 'error', text: 'Revisa la biografía.' })
      if (bio === user.bio) return
      if (now - (budget.bio || 0) < 1000)
        return deliver(ws, {
          type: 'error',
          text: 'Espera un segundo y vuelve a guardar la biografía.',
        })
      budget.bio = now
      this.saveBio(user.id, bio)
      this.presence()
      return
    }
    if (msg.type === 'confetti') {
      if (!user.host || now - (budget.confetti || 0) < 1000) return
      budget.confetti = now
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      for (const peer of this.sessions.keys()) deliver(peer, { type: 'confetti', seed })
      return
    }
    if (msg.type === 'invite' || msg.type === 'screenLink' || msg.type === 'spectatorLink') {
      if (user.host) return this.invite(ws, msg, budget)
      return
    }
    if (msg.type === 'cursor') {
      if (
        !user.name ||
        now - budget.cursor < 95 ||
        ![msg.x, msg.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      )
        return
      budget.cursor = now
      const update = {
        type: 'cursor',
        x: msg.x,
        y: msg.y,
        tag: user.tag,
        name: user.name,
        avatar: user.avatar,
      }
      for (const peer of this.sessions.keys()) if (peer !== ws) deliver(peer, update)
      return
    }
    if (msg.type === 'hand' && user.name && !user.host) {
      if (user.hand === !!msg.raised) return
      this.update(ws, { ...user, hand: !!msg.raised })
      this.presence({ handChanged: ws })
      return
    }
    const quick = msg.type === 'answer'
    if (msg.type === 'vote' || quick) {
      if (!quick && (!user.name || now - budget.vote < 200)) return
      budget.vote = now
      const votes = quick ? this.state.answers : this.state.ballots
      if (!votes[user.id] && Object.keys(votes).length >= 500)
        return deliver(ws, { type: 'error', text: 'Se alcanzó el límite de votos.' })
    }
    if (msg.type === 'speaker' && user.host) {
      const chosen = Array.from(this.sessions.values()).find(
        (person) =>
          !person.screen &&
          !person.spectator &&
          person.name === msg.name &&
          (!msg.tag || person.tag === msg.tag),
      )
      msg.avatar = chosen?.avatar ?? null
    }
    const next = transition(this.state, msg, user, now)
    if (!next) {
      if (user.host || msg.type === 'vote' || quick)
        deliver(ws, snapshot(this.state, user.id, now))
      return
    }
    const { storage } = this.ctx
    const writes = [storage.put('stage', next)]
    if (msg.type === 'startRound') writes.push(storage.setAlarm(next.roundStart + roundMs))
    const clear = msg.type === 'reset' || msg.type === 'goLive'
    if (clear && this.state.roundStart !== null) writes.push(storage.deleteAlarm())
    await Promise.all(writes)
    this.state = next
    if (msg.type === 'speaker' || clear) {
      for (const [peer, other] of this.sessions)
        if (
          other.hand &&
          (clear || (other.name === next.speaker && other.avatar === next.speakerAvatar))
        )
          this.update(peer, { ...other, hand: false })
      this.presence()
    }
    this.broadcast(quick ? user.id : undefined)
  }

  webSocketClose(ws) {
    const user = this.sessions.get(ws)
    if (this.sessions.delete(ws) && !user.screen && !user.spectator) this.presence()
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
