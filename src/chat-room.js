import { DurableObject } from 'cloudflare:workers'
import { chatHistoryLimit, chatMessageLimit, spectatorChatPath } from './chat.js'
import { clientNetwork, hostNetworkAllowed, PendingJoins } from './socket-access.js'
import { parsePacket, validJoin } from './live-protocol.js'

function deliver(socket, packet) {
  try {
    socket.send(JSON.stringify(packet))
  } catch {
    // The connection closed between lookup and delivery.
  }
}

export class ChatRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.pending = new PendingJoins()
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL,
      name TEXT NOT NULL,
      text TEXT NOT NULL,
      at INTEGER NOT NULL,
      avatar INTEGER
    )`)
    const columns = ctx.storage.sql.exec('PRAGMA table_info(chat_messages)').toArray()
    if (!columns.some(({ name }) => name === 'avatar'))
      ctx.storage.sql.exec('ALTER TABLE chat_messages ADD COLUMN avatar INTEGER')
    ctx.storage.sql.exec('CREATE INDEX IF NOT EXISTS chat_author ON chat_messages(author, id)')
    for (const socket of ctx.getWebSockets()) {
      if (socket.readyState === WebSocket.OPEN && !socket.deserializeAttachment()?.id)
        socket.close(4001, 'Invitation required')
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request) {
    const spectators = new URL(request.url).pathname === spectatorChatPath
    const network = clientNetwork(request)
    if (!spectators && !this.pending.hasRoom(network))
      return new Response('Room full', { status: 503 })
    const member = spectators
      ? await this.env.EVENT.getByName('encuentro-2026').spectatorChatMember(
          request.headers.get('Cookie'),
        )
      : null
    const [client, server] = Object.values(new WebSocketPair())
    if (spectators && !member) {
      server.accept()
      server.close(4001, 'Verification required')
      return new Response(null, { status: 101, webSocket: client })
    }
    this.ctx.acceptWebSocket(server)
    if (member) this.admit(server, member)
    else this.pending.track(server, network, hostNetworkAllowed(request, this.env))
    return new Response(null, { status: 101, webSocket: client })
  }

  disconnect(ids) {
    for (const socket of this.ctx.getWebSockets())
      if (ids.includes(socket.deserializeAttachment()?.id)) socket.close(4001, 'Invitation replaced')
  }

  admit(socket, member) {
    socket.serializeAttachment(member)
    const messages = this.ctx.storage.sql
      .exec(
        'SELECT id, author, name, avatar, text, at FROM chat_messages ORDER BY id DESC LIMIT ?',
        chatHistoryLimit,
      )
      .toArray()
      .reverse()
      .map(({ author, ...message }) => ({ ...message, mine: author === member.id }))
    deliver(socket, { type: 'history', messages })
  }

  async webSocketMessage(socket, raw) {
    if (socket.readyState !== WebSocket.OPEN) return
    const reject = (code, reason) => this.pending.reject(socket, code, reason)
    if (typeof raw !== 'string' || raw.length > 4096) return reject(1009, 'Message too large')
    const packet = parsePacket(raw)
    if (!packet) return reject(1008, 'Invalid message')
    const member = socket.deserializeAttachment()
    if (!member?.id) {
      if (packet.type !== 'join' || !validJoin(packet)) return reject(4001, 'Invitation required')
      const attempt = this.pending.begin(socket)
      if (!attempt) return reject(1008, 'Join already attempted')
      const authorized = await this.env.EVENT.getByName('encuentro-2026').participantChatMember(
        { key: packet.key, ticket: packet.ticket },
        attempt.network,
        attempt.hostAllowed,
      )
      if (authorized?.retryAfter) return reject(4029, 'Too many key attempts')
      if (!authorized) return reject(4001, 'Invitation required')
      if (!this.pending.complete(socket, attempt)) return reject(4008, 'Join timed out')
      this.admit(socket, authorized)
      return
    }
    const now = Date.now()
    if (member.expires <= now) return socket.close(4001, 'Session expired')
    const text = typeof packet?.text === 'string' ? packet.text.trim() : ''
    if (
      packet?.type !== 'message' ||
      !text ||
      text.length > chatMessageLimit ||
      /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(text)
    )
      return deliver(socket, { type: 'error', text: 'Escribe un mensaje de hasta 500 caracteres.' })
    const sql = this.ctx.storage.sql
    const [last] = sql
      .exec('SELECT at FROM chat_messages WHERE author=? ORDER BY id DESC LIMIT 1', member.id)
      .toArray()
    if (last && now - last.at < 1000)
      return deliver(socket, { type: 'error', text: 'Espera un segundo antes de enviar otro mensaje.' })
    const message = sql.exec(
      'INSERT INTO chat_messages (author, name, avatar, text, at) VALUES (?, ?, ?, ?, ?) RETURNING id, name, avatar, text, at',
      member.id,
      member.name,
      member.avatar ?? null,
      text,
      now,
    ).one()
    sql.exec('DELETE FROM chat_messages WHERE id <= ?', message.id - chatHistoryLimit)
    for (const peer of this.ctx.getWebSockets()) {
      const recipient = peer.deserializeAttachment()
      if (!recipient?.id || peer.readyState !== WebSocket.OPEN) continue
      if (recipient.expires <= now) peer.close(4001, 'Session expired')
      else deliver(peer, {
        type: 'message',
        message: { ...message, mine: recipient.id === member.id },
        own: peer === socket,
      })
    }
  }

  webSocketClose(socket, code, reason) {
    this.pending.remove(socket)
    if (socket.readyState !== WebSocket.CLOSED) {
      if (code === 1005 || code === 1006) socket.close()
      else socket.close(code, reason)
    }
  }

  webSocketError(socket) {
    this.pending.remove(socket)
  }
}
