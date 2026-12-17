import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const origin = 'http://127.0.0.1:8792'
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const sockets = []
function join(key = '', id = crypto.randomUUID()) {
  const socket = new WebSocket(origin.replace('http', 'ws') + '/live', { origin })
  sockets.push(socket)
  const stream = []
  const send = (data) => socket.send(JSON.stringify(data))
  socket.on('open', () => send({ type: 'join', key, id }))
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
  return { id, socket, send, wait }
}
try {
  const http = await fetch(origin)
  assert.equal(http.status, 200)
  const html = await http.text()
  assert.match(html, /Encuentro de desarrolladores cubanos/)
  assert.match(html, /id="login"/)
  assert.ok(!html.includes(key))
  const screen = await fetch(origin + '/screen')
  assert.equal(screen.status, 200)
  const capture = await screen.text()
  assert.match(capture, /class="room guest audience screen"/)
  assert.doesNotMatch(capture, /<aside|<header|id="login"/)
  assert.ok(!capture.includes(key))
  const policy = http.headers.get('content-security-policy')
  if (policy) {
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1]
    assert.ok(nonce && html.includes('nonce="' + nonce + '"'))
    assert.ok(!capture.includes(nonce))
  }
  assert.equal((await fetch(origin + '/art/logo.svg')).status, 200)
  assert.equal((await fetch(origin + '/live')).status, 426)
  assert.equal((await fetch(origin + '/missing-page')).status, 404)
  const invalid = join('invalid')
  assert.equal((await invalid.wait('close')).code, 4003)
  const host = join(key),
    viewer = join()
  assert.equal((await host.wait('welcome')).host, true)
  assert.equal((await viewer.wait('welcome')).host, false)
  let { state } = await host.wait('state')
  async function control(type, params = {}) {
    host.send({ type, ...params, revision: state.revision })
    state = (await host.wait('state', (m) => m.state.revision === state.revision + 1)).state
  }
  await control('reset')
  viewer.send({ type: 'profile', name: 'Prueba' })
  await viewer.wait('profile')
  viewer.send({ type: 'hand', raised: true })
  await host.wait('presence', (p) => p.roster.some((user) => user.hand))
  viewer.send({ type: 'cursor', x: 0.42, y: 0.33 })
  assert.equal((await host.wait('cursor')).name, 'Prueba')
  viewer.send({ type: 'slide', index: 6, revision: state.revision })
  await control('speaker', { name: 'Prueba' })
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
  viewer.send({ type: 'vote', rank: 1, index: 0, revision: state.revision })
  await host.wait('state', (p) => p.tally[0][1] === 1)
  viewer.socket.close()
  const again = join('', viewer.id)
  const restored = await again.wait('state')
  assert.equal(restored.mine[0], 1)
  assert.equal(restored.state.index, 5)
  await control('reset')
  console.log(
    'Live: assets, auth, peers, cursor, hand, speaker, timer, slides, questions, votes and reconnect OK',
  )
} finally {
  for (const ws of sockets) ws.close()
}
