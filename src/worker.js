import { createRequestHandler } from 'react-router'
import { DurableObject } from 'cloudflare:workers'
import { initial, transition, label, snapshot } from './state.js'

const handleRequest = createRequestHandler(
  () => import('virtual:react-router/server-build'),
  import.meta.env.MODE,
)

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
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

const validId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export class EventRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.limits = new WeakMap()
    this.sessions = new Map()
    for (const socket of ctx.getWebSockets()) {
      const user = socket.deserializeAttachment()
      if (user) this.sessions.set(socket, user)
    }
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get('stage')) || initial()
    })
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  fetch() {
    if (this.ctx.getWebSockets().length >= 100) return new Response('Room full', { status: 503 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  presence() {
    const roster = Array.from(this.sessions.values())
      .filter((u) => u.name && !u.screen)
      .map((u) => ({ name: u.name, hand: u.hand, host: u.host }))
    const count = Array.from(this.sessions.values()).filter((u) => !u.screen).length
    for (const [ws, user] of this.sessions) {
      deliver(ws, {
        type: 'presence',
        count,
        hand: user.hand,
        roster: user.host ? roster : undefined,
      })
    }
  }

  update(ws, user) {
    this.sessions.set(ws, user)
    ws.serializeAttachment(user)
  }

  join(ws, msg) {
    if (typeof msg.id !== 'string' || !validId.test(msg.id))
      return ws.close(1008, 'Invalid session')
    let host = false
    if (msg.key) {
      const key = this.env.HOST_KEY
      if (typeof msg.key !== 'string' || !key || key.length < 24 || msg.key !== key)
        return ws.close(4003, 'Invalid key')
      host = true
    }
    const user = {
      id: msg.id,
      tag: crypto.randomUUID(),
      host,
      hand: false,
      screen: !!msg.screen && !host,
      name: host ? 'Carlos Chao' : '',
    }
    this.update(ws, user)
    deliver(ws, { type: 'welcome', host, tag: user.tag })
    deliver(ws, snapshot(this.state, user.id, Date.now()))
    this.presence()
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 1600) return ws.close(1009, 'Invalid packet')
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
    const user = this.sessions.get(ws)
    if (!user) return msg.type === 'join' ? this.join(ws, msg) : ws.close(1008, 'Join first')
    if (user.screen) return
    if (msg.type === 'cursor') {
      if (
        !user.name ||
        now - budget.cursor < 95 ||
        ![msg.x, msg.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      )
        return
      budget.cursor = now
      const update = { type: 'cursor', x: msg.x, y: msg.y, tag: user.tag, name: user.name }
      for (const peer of this.sessions.keys()) if (peer !== ws) deliver(peer, update)
      return
    }
    if (msg.type === 'profile' && !user.host) {
      const name = label(msg.name)
      if (!name || name.toLowerCase() === 'carlos chao')
        return deliver(ws, { type: 'error', text: 'Elige otro nombre.' })
      this.update(ws, { ...user, name })
      deliver(ws, { type: 'profile', name })
      this.presence()
      return
    }
    if (msg.type === 'hand' && user.name && !user.host) {
      this.update(ws, { ...user, hand: !!msg.raised })
      this.presence()
      return
    }
    if (msg.type === 'vote') {
      if (!user.name || now - budget.vote < 200) return
      budget.vote = now
      if (!this.state.ballots[user.id] && Object.keys(this.state.ballots).length >= 500)
        return deliver(ws, { type: 'error', text: 'Se alcanzó el límite de votos.' })
    }
    const next = transition(this.state, msg, user, now)
    if (!next) {
      if (user.host || msg.type === 'vote') deliver(ws, snapshot(this.state, user.id, now))
      return
    }
    this.state = next
    await this.ctx.storage.put('stage', next)
    if (msg.type === 'speaker' || msg.type === 'reset') {
      for (const [peer, other] of this.sessions)
        if (other.hand && (msg.type === 'reset' || other.name === next.speaker))
          this.update(peer, { ...other, hand: false })
      this.presence()
    }
    const packet = snapshot(next, '', Date.now())
    for (const [peer, other] of this.sessions)
      deliver(peer, { ...packet, mine: next.ballots[other.id] || [] })
  }

  webSocketClose(ws) {
    if (this.sessions.delete(ws)) this.presence()
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
