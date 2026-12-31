import { localOnly } from './access.js'
import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const origin = 'http://127.0.0.1:8792'
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const sockets = []
function join(fields = {}, cookie) {
  const headers = cookie ? { Cookie: cookie } : undefined
  const socket = new WebSocket(origin.replace('http', 'ws') + '/live', { origin, headers })
  sockets.push(socket)
  const stream = []
  const send = (data) => socket.send(JSON.stringify(data))
  socket.on('open', () => send({ type: 'join', ...fields }))
  socket.on('message', (data) => stream.push(JSON.parse(data)))
  socket.on('close', (code) => stream.push({ type: 'close', code }))
  socket.on('error', (error) => console.error(error.message))
  const wait = async (type, check = () => true) => {
    for (let tries = 0; tries < 200; tries++) {
      const i = stream.findIndex((msg) => msg.type === type && check(msg))
      if (i >= 0) return stream.splice(i, 1)[0]
      await delay(25)
    }
    throw Error('Timeout for ' + type + '; received ' + stream.map((item) => item.type).join(','))
  }
  return { socket, send, wait, stream }
}
try {
  localOnly()
  const http = await fetch(origin)
  assert.equal(http.status, 200)
  const html = await http.text()
  assert.match(html, /Encuentro de desarrolladores cubanos/)
  assert.match(html, /id="login"/)
  assert.ok(!html.includes(key))
  const screen = await fetch(origin + '/screen')
  assert.equal(screen.status, 200)
  const capture = await screen.text()
  assert.match(capture, /enlace privado/)
  assert.doesNotMatch(html, /id="stage"/)
  assert.doesNotMatch(capture, /<aside|id="stage"|id="login"/)
  assert.ok(!capture.includes(key))
  const policy = http.headers.get('content-security-policy')
  if (policy) {
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1]
    assert.ok(nonce && html.includes('nonce="' + nonce + '"'))
    assert.ok(!capture.includes(nonce))
    const beacons = html.match(/<script\b[^>]*\bdata-cf-beacon=[^>]*>/g) ?? []
    assert.equal(beacons.length, 1)
    assert.ok(beacons[0].includes('nonce="' + nonce + '"'))
    assert.ok(beacons[0].includes('src="https://static.cloudflareinsights.com/beacon.min.js"'))
    assert.match(policy, /connect-src [^;]*https:\/\/cloudflareinsights\.com\/cdn-cgi\/rum/)
  }
  assert.equal((await fetch(origin + '/art/logo.svg')).status, 200)
  assert.equal((await fetch(origin + '/live')).status, 426)
  assert.equal((await fetch(origin + '/missing-page')).status, 404)
  const invalid = join({ key: 'invalid' })
  assert.equal((await invalid.wait('close')).code, 4003)
  const host = join({ key })
  assert.equal((await host.wait('welcome')).host, true)
  const people = [
    { name: 'Manuel', email: 'manuel@example.com' },
    { name: 'Ana', email: 'ana@example.com' },
  ]
  host.send({ type: 'invite', people, batch: crypto.randomUUID() })
  const { items, error } = await host.wait('invitation')
  const [{ ticket }, other] = items
  assert.notEqual(ticket, other.ticket)
  assert.match(error, /RESEND_API_KEY/)
  assert.ok(ticket)
  host.send({ type: 'screenLink' })
  const captureTicket = (await host.wait('invitation')).ticket
  assert.ok(captureTicket)
  host.send({ type: 'spectatorLink' })
  const readTicket = (await host.wait('invitation')).ticket
  assert.ok(readTicket)
  for (const credentials of [
    {},
    { screen: true },
    { ticket },
    { ticket: '1'.repeat(64), ready: true },
    { ticket, ready: true, screen: true },
    { ticket: captureTicket, ready: true },
    { ticket: readTicket, ready: true },
    { ticket: readTicket, screen: true },
    { ticket, spectator: true },
    { spectator: true },
  ]) {
    const unauthorized = join(credentials)
    assert.equal((await unauthorized.wait('close')).code, 4001)
    assert.equal(unauthorized.stream.length, 0)
  }
  const monitor = join({ screen: true, ticket: captureTicket })
  assert.equal((await monitor.wait('welcome')).host, false)
  async function visitorCookie() {
    const page = await fetch(origin + '/invitado')
    const cookie = page.headers.get('Set-Cookie')
    assert.match(cookie, /; HttpOnly; SameSite=Lax/i)
    return cookie.split(';')[0]
  }
  const firstVisitor = await visitorCookie()
  const anotherVisitor = await visitorCookie()
  const visitorFields = { spectator: true, ticket: readTicket }
  const spectator = join(visitorFields, firstVisitor)
  assert.equal((await spectator.wait('welcome')).host, false)
  assert.equal((await spectator.wait('state')).canVote, true)
  const sameLink = join(visitorFields, anotherVisitor)
  assert.equal((await sameLink.wait('welcome')).host, false)
  const bio = 'Desarrollador de C++ y Go'
  const viewer = join({ ticket, ready: true, bio })
  const welcome = await viewer.wait('welcome')
  assert.equal(welcome.host, false)
  assert.equal(welcome.name, 'Manuel')
  assert.ok(Number.isInteger(welcome.avatar))
  const list = await spectator.wait('presence', (p) =>
    p.roster.some((person) => person.bio === bio),
  )
  assert.equal(list.count, 2)
  assert.deepEqual(
    list.roster.find((person) => person.name === 'Manuel'),
    { name: 'Manuel', host: false, bio, avatar: welcome.avatar },
  )
  const second = join({ ticket: other.ticket, ready: true })
  const otherUser = await second.wait('welcome')
  assert.equal(otherUser.name, 'Ana')
  assert.notEqual(otherUser.avatar, welcome.avatar)
  second.socket.close()
  let { state } = await host.wait('state')
  async function control(type, params = {}) {
    host.send({ type, ...params, revision: state.revision })
    state = (await host.wait('state', (m) => m.state.revision === state.revision + 1)).state
  }
  await control('reset')
  for (const peer of [spectator, monitor, viewer]) peer.send({ type: 'confetti', seed: 'fake' })
  spectator.send({ type: 'bio', bio: 'forged', id: 'moderator' })
  spectator.send({ type: 'hand', raised: true })
  spectator.send({ type: 'cursor', x: 0.2, y: 0.4 })
  spectator.send({
    type: 'youtube',
    url: 'https://youtu.be/abcdefghijk',
    revision: state.revision,
  })
  await delay(120)
  assert.ok(!host.stream.some((p) => p.type === 'confetti' || p.type === 'cursor'))
  host.send({ type: 'confetti' })
  const burst = await host.wait('confetti')
  assert.ok(Number.isInteger(burst.seed))
  for (const peer of [spectator, monitor, viewer])
    assert.equal((await peer.wait('confetti')).seed, burst.seed)
  const currentUrl = state.youtube
  await control('youtube', { url: 'https://youtu.be/abcdefghijk' })
  await spectator.wait('state', (p) => p.state.youtube === 'https://youtu.be/abcdefghijk')
  assert.deepEqual(await (await fetch(origin + '/directo')).json(), { url: state.youtube })
  await control('youtube', { url: currentUrl })
  viewer.send({ type: 'invite', name: 'Otro', email: 'test@example.com' })
  monitor.send({ type: 'invite', name: 'Otro', email: 'test@example.com' })

  viewer.send({ type: 'hand', raised: true })
  await host.wait('presence', (p) => p.roster.some((user) => user.hand))
  viewer.send({ type: 'cursor', x: 0.42, y: 0.33 })
  assert.equal((await host.wait('cursor')).name, 'Manuel')
  assert.equal((await spectator.wait('cursor')).name, 'Manuel')
  viewer.send({ type: 'bio', bio: 'a'.repeat(161) })
  assert.match((await viewer.wait('error')).text, /biografía/)
  viewer.send({ type: 'bio', bio: '  Kotlin   y Go  ', name: 'Otro', id: 'moderator' })
  const updated = await spectator.wait('presence', (p) =>
    p.roster.some((person) => person.bio === 'Kotlin y Go'),
  )
  assert.ok(
    updated.roster.some((person) => person.name === 'Manuel' && person.bio === 'Kotlin y Go'),
  )
  assert.equal(
    updated.roster.some((person) => person.bio === 'forged'),
    false,
  )
  assert.ok(!JSON.stringify(monitor.stream).includes('Kotlin y Go'))
  assert.ok(!JSON.stringify(spectator.stream).includes('manuel@example.com'))
  assert.ok(!JSON.stringify(spectator.stream).includes(ticket))
  const lookup = await fetch(origin + '/invitation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ ticket }),
  })
  assert.equal((await lookup.json()).bio, 'Kotlin y Go')
  viewer.send({ type: 'slide', index: 6, revision: state.revision })
  await control('speaker', { name: 'Manuel' })
  assert.equal(state.speakerAvatar, welcome.avatar)
  assert.equal(state.index, 0)
  await viewer.wait('presence', (p) => !p.hand && p.count === 2)
  await control('timer')
  await delay(65)
  await control('slide', { index: 2 })
  await control('question', { index: 1 })
  await viewer.wait('state', (p) => p.state.questions[2] === 1)
  assert.ok(state.blocks[0] > 0)
  await control('timer')
  await control('slide', { index: 5 })
  spectator.send({ type: 'vote', rank: 2, index: 0, revision: state.revision })
  sameLink.send({ type: 'vote', rank: 2, index: 0, revision: state.revision })
  viewer.send({ type: 'vote', rank: 1, index: 0, revision: state.revision })
  await host.wait('state', (p) => p.tally[0][1] === 1)
  const separate = await host.wait('state', (p) => p.visitorResults.tiers[state.activeTierId][0][2] === 2)
  assert.equal(separate.tally[0][2], 0)
  const rejoinedVisitor = join(visitorFields, firstVisitor)
  const own = await rejoinedVisitor.wait('state')
  assert.equal(own.visitorResults, undefined)
  assert.deepEqual(own.mine, [2])
  assert.deepEqual(own.tally[0], [0, 0, 2, 0, 0])
  viewer.socket.close()
  const again = join({ ticket, ready: true, id: crypto.randomUUID() })
  assert.equal((await again.wait('welcome')).avatar, welcome.avatar)
  assert.equal((await again.wait('presence')).bio, 'Kotlin y Go')
  const restored = await again.wait('state')
  assert.equal(restored.mine[0], 1)
  assert.equal(restored.state.index, 5)
  assert.equal(restored.tally[0][2], 0)
  assert.ok(!again.stream.some((p) => p.type === 'confetti'))
  assert.ok(!viewer.stream.some((p) => p.type === 'invitation'))
  assert.ok(!monitor.stream.some((p) => p.type === 'invitation'))
  assert.ok(!JSON.stringify(monitor.stream).includes(ticket))
  assert.ok(!JSON.stringify(monitor.stream).includes('manuel@example.com'))
  await control('reset')
  console.log(
    'Live: assets, auth, peers, cursor, hand, speaker, timer, slides, questions, votes and reconnect OK',
  )
} finally {
  for (const ws of sockets) ws.terminate()
}
