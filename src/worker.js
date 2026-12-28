import { pollPath, pollRequest, SchedulePoll } from './schedule-poll.js'
import { createRequestHandler } from 'react-router'
import { DurableObject } from 'cloudflare:workers'
import {
  biography, moderator, restore, transition, snapshot, questionAt, roundDuration,
  voterId, voteField, visitorResults,
} from './state.js'
import { sponsors } from './brands/index.js'
import { Raffles } from './raffles.js'
import { RaffleAccess } from './raffle-access.js'
import { Invitations } from './invitations.js'
import { maxInvites, validateRecipients } from './recipients.js'
import { sendInvitations } from './email.js'
import { tourAsset } from './tour.js'
import { participantChatPath, spectatorChatPath } from './chat.js'
import { clientNetwork, hostNetworkAllowed, HostAttempts, PendingJoins } from './socket-access.js'
import { liveCommand, parsePacket, validJoin } from './live-protocol.js'
import { raffleCsrfToken, validRaffleCsrf } from './raffle-csrf.js'
import { issueVisitorCookie, visitorId } from './visitor-cookie.js'

export { ChatRoom } from './chat-room.js'

const handleRequest = createRequestHandler(
  () => import('virtual:react-router/server-build'),
  import.meta.env.MODE,
)

const eventDomain = 'encuentro.elfrontend.com'
const eventAlias = 'www.' + eventDomain

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isEventDomain = url.hostname === eventDomain || url.hostname === eventAlias
    const secure = url.protocol === 'https:'
    const response = await route(request, env, url)
    if (!isEventDomain || !secure || response.status === 101) return response
    const result = new Response(response.body, response)
    result.headers.set('Strict-Transport-Security', 'max-age=63072000')
    return result
  },
}

function route(request, env, url) {
  if (url.hostname === eventAlias) {
    url.protocol = 'https:'
    url.hostname = eventDomain
    url.port = ''
    return Response.redirect(url, 308)
  }
  if (url.pathname === pollPath) return pollRequest(request, env)
  const media = tourAsset(url.pathname, request, env.TOUR)
  if (media) return media
  if (url.pathname === '/directo' && request.method === 'GET')
    return env.EVENT.getByName('encuentro-2026').fetch(request)
  if (url.pathname === '/invitation' || url.pathname === '/sorteos/participar') {
    const raffle = url.pathname === '/sorteos/participar'
    if (raffle && request.method === 'GET') return raffleCsrfToken(request, url)
    const size = Number(request.headers.get('content-length'))
    if (
      request.method !== 'POST' ||
      request.headers.get('Origin') !== url.origin ||
      request.headers.get('content-type') !== 'application/json' ||
      !(size > 0 && size <= (raffle ? 1600 : 160))
    )
      return new Response(null, { status: 403 })
    if (raffle && !validRaffleCsrf(request, url))
      return Response.json({ refreshToken: true }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    return env.EVENT.getByName('encuentro-2026').fetch(request)
  }
  const chatRoom = url.pathname === participantChatPath
    ? 'participantes-2026'
    : url.pathname === spectatorChatPath
      ? 'espectadores-2026'
      : null
  if (!chatRoom && url.pathname !== '/live' && url.pathname !== '/sorteos/live')
    return handleRequest(request, {
      adminAllowed: hostNetworkAllowed(request, env),
      publicRaffle: () => env.EVENT.getByName('encuentro-2026').publicRaffle().catch(() => null),
      issueVisitorCookie: (request) => issueVisitorCookie(request, env.HOST_KEY),
    })
  if (
    request.method !== 'GET' ||
    request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
  )
    return new Response('WebSocket required', { status: 426 })
  if (request.headers.get('Origin') !== url.origin)
    return new Response('Invalid origin', { status: 403 })
  if (chatRoom) return env.CHAT.getByName(chatRoom).fetch(request)
  return env.EVENT.getByName('encuentro-2026').fetch(request)
}

function deliver(socket, data) {
  try {
    socket.send(JSON.stringify(data))
  } catch {
    /* The peer disconnected before broadcast. */
  }
}

function forAudience(packet) {
  return packet.raffle?.preview ? { ...packet, raffle: null } : packet
}

export class EventRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.limits = new WeakMap()
    this.pending = new PendingJoins()
    this.sessions = new Map()
    this.invitations = new Invitations(ctx.storage.sql)
    this.hostAttempts = new HostAttempts(ctx.storage.sql)
    this.raffles = new Raffles(ctx.storage.sql)
    this.raffleAccess = new RaffleAccess(ctx.storage.sql, this.raffles)
    for (const socket of ctx.getWebSockets()) {
      if (socket.readyState !== WebSocket.OPEN) continue
      const user = socket.deserializeAttachment()
      if (user?.audience) continue
      if (user?.authorized && user.expires > Date.now()) {
        if (user.host) user.avatar = moderator.avatar
        this.sessions.set(socket, user)
      } else socket.close(4001, 'Invitation required')
    }
    ctx.blockConcurrencyWhile(async () => {
      this.state = restore(await ctx.storage.get('stage'))
    })
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  checkHost(network, key) {
    return this.hostAttempts.check(network, key, this.env.HOST_KEY)
  }

  async participantChatMember({ key, ticket }, network, hostAllowed) {
    if (key !== undefined) {
      if (!hostAllowed) return null
      const { ok, retryAfter } = this.checkHost(network, key)
      if (retryAfter) return { retryAfter }
      return ok
        ? { id: 'moderator', name: moderator.name, avatar: moderator.avatar, expires: Number.MAX_SAFE_INTEGER }
        : null
    }
    const person = await this.invitations.lookup(ticket)
    if (!person || person.screen || person.spectator) return null
    return { id: person.id, name: person.name, avatar: person.avatar, expires: person.expires }
  }

  async spectatorChatMember(cookie) {
    const session = await this.raffleAccess.session(cookie)
    if (!session) return null
    const entry = this.raffles.entry(session.participant)
    if (!entry) return null
    return {
      id: session.participant,
      name: 'Espectador N.º ' + String(entry.number).padStart(2, '0'),
      expires: session.expires,
    }
  }

  async fetch(request) {
    if (new URL(request.url).pathname === pollPath) {
      this.poll ??= new SchedulePoll(this.ctx.storage.sql)
      return this.poll.handle(request, this.env, (key) =>
        hostNetworkAllowed(request, this.env)
          ? this.env.EVENT.getByName('encuentro-2026').checkHost(clientNetwork(request), key)
          : { ok: false },
      )
    }
    const { pathname } = new URL(request.url)
    if (pathname === '/sorteos/participar')
      return this.raffleAccess.handle(request, this.env, this.ctx.storage, (hostsOnly) =>
        this.publishRaffle(null, hostsOnly),
      )
    if (pathname === '/sorteos/live') {
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server, ['raffle'])
      server.serializeAttachment({ audience: true })
      this.publishRaffle(server)
      deliver(server, { type: 'sponsors', brands: this.publicBrands() })
      return new Response(null, { status: 101, webSocket: client })
    }
    if (pathname === '/directo')
      return Response.json(
        { url: this.state.youtube },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    if (request.method === 'POST') {
      const body = await request.json().catch(() => null)
      const ticket = await this.invitations.lookup(body?.ticket)
      return Response.json(
        ticket && !ticket.screen && !ticket.spectator
          ? {
              name: ticket.name,
              avatar: ticket.avatar,
              bio: this.invitations.getBio(ticket.id),
            }
          : null,
        {
          status: ticket && !ticket.screen && !ticket.spectator ? 200 : 403,
          headers: { 'Cache-Control': 'no-store' },
        },
      )
    }
    const network = clientNetwork(request)
    const browserId = await visitorId(request, this.env.HOST_KEY)
    if (this.sessions.size >= 100 || !this.pending.hasRoom(network))
      return new Response('Room full', { status: 503 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    if (browserId) server.serializeAttachment({ visitorId: browserId })
    this.pending.track(server, network, hostNetworkAllowed(request, this.env))
    return new Response(null, { status: 101, webSocket: client })
  }

  rafflePacket() {
    return {
      type: 'raffle',
      raffle: this.raffles.active(),
      registration: this.raffles.registration(),
      now: Date.now(),
    }
  }

  publicBrands() {
    return this.state.sponsorsVisible ? sponsors : null
  }

  publicRaffle() {
    return { ...forAudience(this.rafflePacket()), brands: this.publicBrands() }
  }

  publishRaffle(only, hostsOnly = false) {
    const packet = this.rafflePacket()
    // A rehearsal is visible in the presentation, never announced to the public.
    const audiencePacket = forAudience(packet)
    if (only && !this.sessions.has(only)) return deliver(only, audiencePacket)
    if (!only && !hostsOnly) {
      for (const peer of this.ctx.getWebSockets('raffle')) deliver(peer, audiencePacket)
    }
    let hostPacket
    for (const [peer, user] of this.sessions) {
      if ((only && only !== peer) || (hostsOnly && !user.host)) continue
      if (user.host)
        hostPacket ??= {
          ...packet,
          catalog: this.raffles.catalog(),
          usage: this.raffleAccess.codes.usage(),
          mailReady: !!this.env.RESEND_API_KEY || this.env.RAFFLE_LOCAL_CODES === '1',
        }
      deliver(peer, user.host ? hostPacket : packet)
    }
  }

  presence({ only, handChanged, hostsOnly } = {}) {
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
    let speakerStats
    for (const [ws, user] of this.sessions) {
      if (user.screen || (only && ws !== only) || (hostsOnly && !user.host)) continue
      if (handChanged && !user.host && ws !== handChanged) continue
      if (user.host) speakerStats ??= this.invitations.speakerStats()
      deliver(ws, {
        type: 'presence',
        count,
        hand: user.hand,
        bio: user.bio,
        roster: user.host ? roster : profiles,
        ...(user.host && { speakerStats }),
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

  broadcast({ only, voter } = {}) {
    const now = Date.now()
    const state = this.state
    let participantPacket, visitorPacket, overview
    const peers = only ? [[only, this.sessions.get(only)]] : this.sessions
    for (const [peer, user] of peers) {
      const id = voterId(user)
      if (voter && (user.spectator !== voter.spectator || id !== voterId(voter))) continue
      const packet = user.spectator
        ? (visitorPacket ??= snapshot(state, '', now, true))
        : (participantPacket ??= snapshot(state, '', now))
      if (user.host)
        overview ??= visitorResults(state, visitorPacket ??= snapshot(state, '', now, true))
      deliver(peer, {
        ...packet,
        mine: state[voteField('vote', user.spectator)][id] || [],
        picks: state[voteField('answer', user.spectator)][id] || [],
        ...(user.host && { visitorResults: overview }),
        ...(user.spectator && { canVote: !!id }),
      })
    }
  }

  // The six deadlines are absolute. Only publishing the final totals needs a wake-up.
  async alarm() {
    const start = this.state.roundStart
    if (start === null) return
    const end = start + roundDuration(this.state)
    if (Date.now() < end) return this.ctx.storage.setAlarm(end)
    this.broadcast()
  }

  async join(ws, msg, attempt) {
    const reject = (code, reason) => this.pending.reject(ws, code, reason)
    const host = msg.key !== undefined
    if (host) {
      if (!attempt.hostAllowed) return reject(4003, 'Invalid key')
      const { ok, retryAfter } = this.checkHost(attempt.network, msg.key)
      if (retryAfter) return reject(4029, 'Too many key attempts')
      if (!ok) return reject(4003, 'Invalid key')
    }
    const ticket = host ? null : await this.invitations.lookup(msg.ticket)
    if (
      !host &&
      (!ticket ||
        ticket.screen !== !!msg.screen ||
        ticket.spectator !== !!msg.spectator ||
        (!ticket.screen && !ticket.spectator && msg.ready !== true))
    )
      return reject(4001, 'Invitation required')
    if (this.sessions.size >= 100) return reject(1013, 'Room full')
    const bio = msg.bio === undefined ? undefined : biography(msg.bio)
    if (msg.bio !== undefined && bio === undefined)
      return reject(1008, 'Invalid biography')
    if (!this.pending.complete(ws, attempt)) return reject(4008, 'Join timed out')
    const user = {
      authorized: true,
      expires: ticket?.expires ?? Number.MAX_SAFE_INTEGER,
      id: ticket?.id ?? 'moderator',
      tag: crypto.randomUUID(),
      host,
      hand: false,
      screen: !!ticket?.screen,
      spectator: !!ticket?.spectator,
      visitorId: ticket?.spectator ? ws.deserializeAttachment()?.visitorId : undefined,
      name: host ? moderator.name : ticket.name,
      avatar: host ? moderator.avatar : ticket.avatar,
    }
    if (!user.screen && !user.spectator) {
      if (!host) this.invitations.recordJoin(user.id)
      user.bio = this.invitations.getBio(user.id)
      if (bio !== undefined) {
        if (bio !== user.bio) this.saveBio(user.id, bio)
        user.bio = bio
      }
    }
    this.update(ws, user)
    deliver(ws, { type: 'welcome', host, tag: user.tag, name: user.name, avatar: user.avatar })
    this.broadcast({ only: ws })
    this.publishRaffle(ws)
    if (host || this.state.sponsorsVisible) deliver(ws, { type: 'sponsors', brands: sponsors })
    if (!user.screen) this.presence({ only: user.spectator ? ws : undefined })
  }

  async disconnect(ids) {
    for (const [socket, user] of this.sessions)
      if (ids.includes(user.id)) socket.close(4001, 'Invitation replaced')
    await this.env.CHAT.getByName('participantes-2026').disconnect(ids)
  }

  async invite(ws, msg, budget) {
    const screen = msg.type === 'screenLink'
    const spectator = msg.type === 'spectatorLink'
    const readOnly = screen || spectator
    const reply = (data) => deliver(ws, { type: 'invitation', screen, spectator, ...data })
    let people
    if (msg.type === 'resend') {
      const recipients = await this.invitations.resendRecipients(msg.people, this.env.HOST_KEY)
      if (recipients.error) return reply({ error: recipients.error })
      people = recipients.people
    } else if (!readOnly) {
      const recipients = validateRecipients(msg.people)
      if (recipients.errors.length) return reply({ error: recipients.errors[0] })
      people = recipients.people
    }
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
      const replaced = entries.filter((entry) => entry.replaces).map(({ id }) => id)
      if (replaced.length) await this.disconnect(replaced)
      this.presence({ hostsOnly: true })
      const { sent, error, errors } = await sendInvitations(this.env.RESEND_API_KEY, entries)
      entries.forEach(({ id }, i) => this.invitations.recordMail(id,
        sent?.[i] ? null : errors?.[i] ?? error ?? 'Resend no confirmó el envío.'))
      this.presence({ hostsOnly: true })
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
    if (ws.readyState !== WebSocket.OPEN) return
    const user = this.sessions.get(ws)
    if (!user && ws.deserializeAttachment()?.audience) return ws.close(1008, 'Read only')
    if (typeof raw !== 'string' || raw.length > (user?.host ? 48000 : 1600))
      return this.pending.reject(ws, 1009, 'Invalid packet')
    const msg = parsePacket(raw)
    if (!msg) return this.pending.reject(ws, 1008, 'Invalid packet')
    if (!user) {
      if (msg.type !== 'join' || !validJoin(msg))
        return this.pending.reject(ws, 1008, 'Valid join required')
      const attempt = this.pending.begin(ws)
      if (!attempt) return this.pending.reject(ws, 1008, 'Join already attempted')
      return this.join(ws, msg, attempt)
    }
    const now = Date.now()
    if (user.expires <= now) return ws.close(4001, 'Invitation expired')
    const budget = this.limits.get(ws) ?? { since: now, count: 0, cursor: 0, vote: 0 }
    if (now - budget.since >= 1000) {
      budget.since = now
      budget.count = 0
    }
    this.limits.set(ws, budget)
    if (++budget.count > 35) return ws.close(1008, 'Too many messages')
    const command = liveCommand(msg, user)
    if (command === 'invalid') return ws.close(1008, 'Invalid command')
    if (command === 'forbidden') return
    if (msg.type === 'dashboardDetails') {
      const { section, page } = msg
      const size = section === 'speakers' ? maxInvites : 25
      const rows = section === 'registrations'
        ? this.raffles.registrationsPage(page, size)
        : this.invitations.speakersPage(page, size)
      return deliver(ws, { type: 'dashboardDetails', section, page, rows: rows.slice(0, size), more: rows.length > size })
    }
    if (msg.type === 'raffle') {
      const error =
        msg.action === 'launch' &&
        questionAt(this.state.roundStart, now, roundDuration(this.state)) !== -1
          ? 'Espera a que termine la ronda de preguntas.'
          : this.ctx.storage.transactionSync(() =>
              this.raffles.manage(msg, this.state.preview, now),
            )
      if (error) return deliver(ws, { type: 'raffleError', error })
      this.publishRaffle(null, ['create', 'edit'].includes(msg.action))
      if (msg.requestId) deliver(ws, { type: 'raffleAck', requestId: msg.requestId })
      return
    }
    if (
      user.host &&
      ['startRound', 'slide', 'question', 'tierList'].includes(msg.type) &&
      this.raffles.active()
    )
      return deliver(ws, { type: 'error', text: 'Termina primero el sorteo.' })
    if (msg.type === 'bio') {
      const bio = biography(msg.bio)
      if (bio === undefined)
        return deliver(ws, { type: 'error', text: 'Revisa la biografía.' })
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
    if (msg.type === 'invite' || msg.type === 'resend' || msg.type === 'screenLink' || msg.type === 'spectatorLink') {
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
      const id = voterId(user)
      if (!id) return deliver(ws, { type: 'error', text: 'Habilita las cookies y recarga para votar.' })
      if (!quick && now - budget.vote < 200) return
      budget.vote = now
      const votes = this.state[voteField(msg.type, user.spectator)]
      if (!votes[id] && Object.keys(votes).length >= 500)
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
      if (user.host && msg.type === 'content') {
        return deliver(ws, {
          type: 'contentResult',
          id: msg.id,
          error: msg.contentRevision === this.state.contentRevision
            ? 'Revisa los campos antes de guardar.'
            : 'El contenido cambió en otra sesión. Revisa la versión actual.',
        })
      }
      if (user.host || msg.type === 'vote' || quick) this.broadcast({ only: ws })
      return
    }
    const { storage } = this.ctx
    const writes = [storage.put('stage', next)]
    if (msg.type === 'startRound')
      writes.push(storage.setAlarm(next.roundStart + roundDuration(next)))
    const clear = msg.type === 'reset' || msg.type === 'goLive'
    if (msg.type === 'goLive') storage.transactionSync(() => this.raffles.endRehearsal())
    if (clear && this.state.roundStart !== null) writes.push(storage.deleteAlarm())
    await Promise.all(writes)
    this.state = next
    if (msg.type === 'sponsors') {
      // Authenticated hosts already have the private preview. Send the artwork
      // to the audience only on publication, and clear it when unpublished.
      const packet = { type: 'sponsors', brands: next.sponsorsVisible ? sponsors : null }
      for (const peer of this.ctx.getWebSockets('raffle')) deliver(peer, packet)
      for (const [peer, person] of this.sessions) if (!person.host) deliver(peer, packet)
    }
    if (msg.type === 'goLive') this.publishRaffle()
    if (msg.type === 'speaker' || clear) {
      for (const [peer, other] of this.sessions)
        if (
          other.hand &&
          (clear || (other.name === next.speaker && other.avatar === next.speakerAvatar))
        )
          this.update(peer, { ...other, hand: false })
      this.presence()
    }
    this.broadcast(quick ? { voter: user } : undefined)
    if (msg.type === 'content') deliver(ws, { type: 'contentResult', id: msg.id })
  }

  webSocketClose(ws) {
    this.pending.remove(ws)
    const user = this.sessions.get(ws)
    if (this.sessions.delete(ws) && !user.screen && !user.spectator) this.presence()
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
