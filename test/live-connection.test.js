import test from 'node:test'
import assert from 'node:assert/strict'
import { watchConnection } from '../app/live-connection.js'

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const page = new EventTarget()
  page.visibilityState = 'visible'
  const globals = { window: new EventTarget(), document: page, WebSocket: { OPEN: 1 } }
  const previous = Object.fromEntries(Object.keys(globals).map((name) => [name, globalThis[name]]))
  Object.assign(globalThis, globals)
  const client = { readyState: 1, pings: 0, send() { this.pings++ } }
  const result = { lost: 0 }
  const connection = watchConnection(client, () => result.lost++)
  t.after(() => {
    connection.stop()
    Object.assign(globalThis, previous)
  })
  return { client, connection, result, tick: (ms) => t.mock.timers.tick(ms) }
}

test('A silent connection is reported and an answering one is kept', (t) => {
  const { client, connection, result, tick } = setup(t)
  connection.alive()
  for (let i = 0; i < 5; i++) {
    tick(15000)
    connection.alive()
  }
  assert.equal(client.pings, 5)
  assert.equal(result.lost, 0)
  tick(15000)
  tick(10000)
  assert.equal(result.lost, 1)
})

test('Returning to the page or the network checks the connection at once', (t) => {
  const { client, connection, result, tick } = setup(t)
  connection.alive()
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(client.pings, 1)
  connection.alive()
  window.dispatchEvent(new Event('online'))
  assert.equal(client.pings, 2)
  tick(10000)
  assert.equal(result.lost, 1)
})
