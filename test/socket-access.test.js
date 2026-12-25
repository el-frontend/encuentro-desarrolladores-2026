import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { clientNetwork, hostNetworkAllowed, HostAttempts, PendingJoins } from '../src/socket-access.js'
import { liveCommand, parsePacket, validJoin } from '../src/live-protocol.js'
import { raffleCsrfToken, validRaffleCsrf } from '../src/raffle-csrf.js'

test('Moderation failures persist across connections, expire and are isolated by network', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const sql = {
    exec(query, ...args) {
      const stmt = db.prepare(query)
      if (stmt.columns().length) return { toArray: () => stmt.all(...args) }
      return stmt.run(...args)
    },
  }
  const attempts = new HostAttempts(sql)
  const key = crypto.randomUUID()
  const start = 1000
  const network = '192.0.2.1'
  for (let i = 0; i < 5; i++)
    assert.deepEqual(attempts.check(network, 'incorrect', key, start + i), { ok: false })
  const restored = new HostAttempts(sql)
  assert.deepEqual(restored.check(network, key, key, start + 5000), { ok: false, retryAfter: 595 })
  assert.deepEqual(restored.check('192.0.2.2', key, key, start + 5000), { ok: true })
  assert.deepEqual(restored.check(network, key, key, start + 600_000), { ok: true })
})

test('Admission has a fixed deadline and completes only once on an open socket', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  const pending = new PendingJoins()
  const socket = { readyState: WebSocket.OPEN, close: t.mock.fn() }
  pending.track(socket, '192.0.2.1', true)
  const attempt = pending.begin(socket)
  assert.ok(attempt)
  assert.equal(pending.begin(socket), undefined)
  t.mock.timers.tick(30000)
  assert.equal(pending.complete(socket, attempt), false)
  assert.deepEqual(socket.close.mock.calls[0].arguments, [4008, 'Join timed out'])

  pending.track(socket, '192.0.2.1', true)
  const next = pending.begin(socket)
  socket.readyState = WebSocket.CLOSING
  assert.equal(pending.complete(socket, next), false)
  pending.remove(socket)
})

test('Pending capacity is grouped by IPv6 prefix and the optional allowlist matches full addresses', () => {
  const pending = new PendingJoins()
  const request = (ip) => new Request('https://example.com', { headers: { 'CF-Connecting-IP': ip } })
  const network = clientNetwork(request('2001:db8::1'))
  assert.equal(clientNetwork(request('2001:db8:0:0:ff::1')), network)
  const sockets = Array.from({ length: 12 }, () => ({}))
  for (const socket of sockets) pending.track(socket, network, false)
  try {
    assert.equal(pending.hasRoom(network), false)
    assert.equal(pending.hasRoom(clientNetwork(request('2001:db8:0:1::1'))), true)
  } finally {
    for (const socket of sockets) pending.remove(socket)
  }
  const env = { ADMIN_ALLOWED_IPS: '192.0.2.1, 2001:db8:0:0:0:0:0:1' }
  assert.equal(hostNetworkAllowed(request('2001:db8::1'), env), true)
  assert.equal(hostNetworkAllowed(request('2001:db8::2'), env), false)
})

test('The live protocol validates packet fields and role permissions', () => {
  assert.equal(parsePacket('[]'), undefined)
  assert.equal(validJoin({ ticket: 'invitation', ready: true }), true)
  assert.equal(validJoin({ ticket: 'invitation', ready: 1 }), false)
  const packet = { type: 'raffle', action: 'registration', open: true }
  assert.equal(liveCommand(packet, { host: false }), 'forbidden')
  assert.equal(liveCommand(packet, { host: true }), 'valid')
  assert.equal(liveCommand({ ...packet, open: 'yes' }, { host: true }), 'invalid')
  assert.equal(liveCommand({ type: 'hand', raised: false }, { spectator: true }), 'forbidden')
})

test('Raffle requests require a browser token that matches the host-only HTTPS cookie', async () => {
  const url = new URL('https://example.com/sorteos/participar')
  const response = raffleCsrfToken(new Request(url), url)
  const { token } = await response.json()
  const cookie = response.headers.get('Set-Cookie')
  assert.match(cookie, /^__Host-raffle-csrf=.*; Path=\/; HttpOnly; SameSite=Strict; Secure$/)
  const request = (value) => new Request(url, {
    headers: { Cookie: cookie.split(';')[0], 'X-Raffle-CSRF': value },
  })
  assert.equal(validRaffleCsrf(request(token), url), true)
  assert.equal(validRaffleCsrf(request('different'), url), false)
  assert.equal(validRaffleCsrf(new Request(url), url), false)
  assert.equal(raffleCsrfToken(new Request(url, {
    headers: { 'Sec-Fetch-Site': 'cross-site' },
  }), url).status, 403)
})
