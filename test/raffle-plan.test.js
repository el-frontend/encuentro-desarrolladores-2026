import assert from 'node:assert/strict'
import test from 'node:test'
import { eventElapsed, rafflePlan } from '../src/raffle-plan.js'
import { initial } from '../src/state.js'

test('The planned draw times start at minute 20 and spread across the talk', () => {
  const state = initial()
  const draws = [
    { id: 'last', status: 'draft' },
    { id: 'practice', status: 'finished', preview: 1 },
    { id: 'middle', status: 'draft' },
    { id: 'first', status: 'finished' },
  ]
  assert.deepEqual(rafflePlan(state, draws).map(({ id, minute }) => [id, minute]), [
    ['first', 20], ['middle', 65], ['last', 110],
  ])
  assert.deepEqual(rafflePlan(state, [draws[0]]).map(({ minute }) => minute), [20])
  assert.deepEqual(rafflePlan(state, []), [])
})

test('The notification clock uses elapsed talk time and stops advancing while paused', () => {
  const state = { ...initial(), blocks: [17 * 60_000, 0], start: 10_000, running: true }
  assert.equal(eventElapsed(state, 190_000), 20 * 60_000)
  assert.equal(eventElapsed({ ...state, running: false }, 200_000), 17 * 60_000)
})
