import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, transition, snapshot, biography } from '../src/state.js'
import { slides } from '../src/agenda.js'
const host = { id: 'host', host: true }
const guest = { id: 'guest', host: false }
const apply = (state, type, params = {}, time = 0, actor = host) =>
  transition(state, { type, revision: state.revision, ...params }, actor, time)

test('Only the host can change stage, including after a stale update', () => {
  const state = initial()
  assert.equal(
    slides.reduce((sum, slide) => sum + slide[2], 0),
    120,
  )
  for (const type of [
    'slide',
    'timer',
    'question',
    'speaker',
    'models',
    'rank',
    'model',
    'reset',
  ]) {
    assert.equal(apply(state, type, { index: 1, name: 'Alex' }, 100, guest), undefined)
  }
  assert.equal(apply(state, 'slide', { index: 99 }), undefined)
  assert.equal(apply(state, 'question', { index: -1 }), undefined)
  assert.equal(apply(state, 'slide', { index: 4, revision: -1 }), undefined)
  assert.equal(apply(state, 'speaker', { name: ' '.repeat(3) }), undefined)
})
test('Timers split at transitions, retain earlier blocks and exclude pause', () => {
  let s = apply(initial(), 'timer', {}, 1000)
  s = apply(s, 'slide', { index: 1 }, 6000)
  s = apply(s, 'speaker', { name: 'Ana' }, 8000)
  s = apply(s, 'timer', {}, 11000)
  assert.deepEqual(s.blocks.slice(0, 2), [5000, 5000])
  assert.equal(s.turn, 3000)
  s = apply(s, 'slide', { index: 0 }, 14000)
  s = apply(s, 'timer', {}, 15000)
  s = apply(s, 'timer', {}, 17000)
  assert.equal(s.turn, 5000)
  assert.equal(s.blocks[0], 7000)
})
test('A question is retained independently for each slide', () => {
  let s = apply(initial(), 'question', { index: 2 })
  s = apply(s, 'slide', { index: 1 })
  s = apply(s, 'question', { index: 1 })
  assert.deepEqual(s.questions.slice(0, 2), [2, 1])
})
test('Votes can be revised, never exposed to peers and follow retained models', () => {
  let s = apply(initial(), 'slide', { index: 5 })
  assert.equal(apply(s, 'vote', { rank: 4, index: 1 }, 0, guest), undefined)
  s = apply(s, 'vote', { rank: 0, index: 0 }, 0, guest)
  s = apply(s, 'vote', { rank: 1, index: 0 }, 0, guest)
  s = apply(s, 'vote', { rank: 2, index: 0 })
  const view = snapshot(s, guest.id, 0)
  assert.deepEqual(view.tally[0], [0, 1, 1, 0, 0])
  assert.deepEqual(view.mine, [1])
  assert.equal('ballots' in view.state, false)
  s = apply(s, 'rank', { index: 0, rank: 2 })
  s = apply(s, 'models', { names: ['Custom', s.models[0]] })
  assert.deepEqual(s.ranks, [5, 2])
  assert.equal(s.ballots.guest[1], 1)
  assert.equal(apply(s, 'models', { names: ['A', 'A'] }), undefined)
  s = apply(s, 'reset')
  assert.equal(s.models.length, 2)
  assert.deepEqual(s.ballots, {})
  assert.equal(s.index, 0)
})
test('Only the host can publish a YouTube URL and the link survives resets and going live', () => {
  const state = initial()
  const url = 'https://www.youtube.com/watch?v=abcdefghijk'
  for (const bad of [
    'javascript:alert(1)',
    'https://youtube.com.evil.example/live/abcdefghijk',
    'https://youtube.com/redirect?q=example.org',
    'https://example.org',
    'https://youtu.be/123',
  ]) {
    assert.equal(apply(state, 'youtube', { url: bad }), undefined)
  }
  assert.equal(apply(state, 'youtube', { url }, 0, guest), undefined)
  const changed = apply(state, 'youtube', { url })
  assert.equal(apply(changed, 'reset').youtube, url)
  assert.equal(apply(changed, 'goLive').youtube, url)
})
test('Read-only views cannot vote in the tier list or quick round', () => {
  const tier = apply(initial(), 'slide', { index: 5 })
  const round = apply(apply(tier, 'slide', { index: 6 }), 'startRound')
  for (const actor of [
    { id: 'watcher', spectator: true },
    { id: 'obs', screen: true },
  ]) {
    assert.equal(apply(tier, 'vote', { index: 0, rank: 2 }, 0, actor), undefined)
    assert.equal(
      apply(round, 'answer', { index: 0, choice: 1, start: round.roundStart }, 1, actor),
      undefined,
    )
  }
})

test('Bios allow plain text and emoji, remove control characters and enforce the limit', () => {
  assert.equal(biography('  Hola\n\u202e   Cuba 👋  '), 'Hola Cuba 👋')
  assert.equal(biography('    '), '')
  assert.equal(biography(42), undefined)
  assert.equal(biography('a'.repeat(161)), undefined)
  assert.equal(biography('a'.repeat(160)).length, 160)
})
