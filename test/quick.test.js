import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, restore, transition, snapshot, questionAt, roundDuration } from '../src/state.js'
import { quickSlide, quickQuestions, questionMs, roundMs, slides } from '../src/agenda.js'

const host = { id: 'host', host: true }
const a = { id: 'a' }
const b = { id: 'b' }
const start = 100_000
const room = { ...initial(), index: quickSlide }
const begin = (s = room, time = start) =>
  transition(s, { type: 'startRound', revision: s.revision }, host, time)
const vote = (s, index, choice, time, actor = a) =>
  transition(s, { type: 'answer', start, index, choice }, actor, start + time)

test('Only moderation starts a round on its slide, protected against stale and duplicate starts', () => {
  assert.equal(begin(initial()), undefined)
  assert.equal(transition(room, { type: 'startRound', revision: 0 }, a, start), undefined)
  assert.equal(transition(room, { type: 'startRound', revision: 9 }, host, start), undefined)
  assert.equal(vote(room, 0, 0, 0), undefined)
  const s = begin()
  assert.equal(begin(s, start + 59999), undefined)
  for (const type of ['slide', 'question']) {
    assert.equal(transition(s, { type, index: 1, revision: 1 }, host, start + 9999), undefined)
  }
})

test('Each server deadline switches the accepted question, even without a connected host', () => {
  assert.equal(questionMs, 10_000)
  assert.equal(roundMs, 60_000)
  assert.equal(quickQuestions.length, 6)
  let s = begin()
  for (let i = 0; i < 6; i++) {
    const t = 10000 * i
    assert.equal(questionAt(start, start + t), i)
    assert.equal(vote(s, i, 0, t - 1), undefined)
    s = vote(s, i, 0, t)
    assert.equal(vote(s, i, 0, t + 1), undefined)
    s = vote(s, i, 1, t + 9999)
    assert.equal(vote(s, i, 2, t + 10000), undefined)
  }
  assert.equal(questionAt(start, start + roundMs), -1)
  assert.deepEqual(snapshot(s, a.id, start + roundMs).picks, [1, 1, 1, 1, 1, 1])
})

test('A quick-round edit applies to the next run and preserves earlier results', () => {
  const nextQuestions = [{ title: '¿Mañana o tarde?', options: ['Mañana', 'Tarde'] }]
  const running = vote(begin(), 0, 2, 1000)
  const edited = transition(running, {
    type: 'content',
    section: 'quick',
    value: nextQuestions,
    contentRevision: 0,
  }, host, start + 2500)
  assert.equal(roundDuration(edited), roundMs)
  assert.deepEqual(snapshot(restore(edited), a.id, start + roundMs).results[0], [0, 0, 1])
  const nextStart = start + roundMs + 100
  const next = begin(edited, nextStart)
  assert.deepEqual(next.roundQuestions, nextQuestions)
  assert.equal(roundDuration(next), questionMs)
  const packet = { type: 'answer', start: nextStart, index: 0, choice: 2 }
  assert.equal(transition(next, packet, a, nextStart), undefined)
  const answered = transition(next, { ...packet, choice: 1 }, a, nextStart)
  assert.deepEqual(snapshot(answered, a.id, nextStart + questionMs).results, [[0, 1]])
})

test('Private choices survive reconnects, totals count one answer per browser, including skipped questions', () => {
  let s = begin()
  for (const choice of [null, '0', 1.5, -1, 3]) assert.equal(vote(s, 0, choice, 5), undefined)
  assert.equal(vote(s, 0, 1, 5, { ...a, screen: true }), undefined)
  s = vote(s, 0, 1, 20)
  s = vote(s, 0, 2, 30, { ...a })
  s = vote(s, 0, 2, 90, b)
  s = vote(s, 2, 0, 20000, b)
  const privateView = snapshot(s, a.id, start + 59999)
  assert.equal('answers' in privateView.state, false)
  assert.equal(privateView.results, null)
  assert.deepEqual(privateView.picks, [2])
  const publicView = snapshot(s, 'other', start + roundMs)
  assert.deepEqual(publicView.picks, [])
  assert.deepEqual(publicView.results[0], [0, 0, 2])
  assert.deepEqual(
    publicView.results[1],
    quickQuestions[1].options.map(() => 0),
  )
  assert.deepEqual(publicView.results[2], [1, 0, 0, 0])
  const reviewed = transition(
    s,
    { type: 'question', index: 3, revision: 1 },
    host,
    start + roundMs,
  )
  assert.equal(reviewed.questions[quickSlide], 3)
  const next = begin(reviewed, start + roundMs + 100)
  assert.equal(next.questions[quickSlide], 0)
  assert.deepEqual(next.answers, {})
  assert.equal(vote(next, 0, 1, roundMs + 101), undefined)
  assert.deepEqual(transition(s, { type: 'reset', revision: 1 }, host, start + 30000), {
    ...initial(),
    revision: 2,
  })
})

test('Stored sessions keep the old closing slide and its time and question', () => {
  const old = {
    ...initial(),
    index: 6,
    blocks: [1, 2, 3, 4, 5, 6, 7],
    questions: [0, 0, 0, 0, 0, 0, 2],
  }
  delete old.roundStart
  delete old.answers
  const s = restore(old)
  assert.equal(slides[s.index][0], 'Cierre')
  assert.equal(s.blocks[s.index], 7)
  assert.equal(s.questions[s.index], 2)
  assert.equal(s.blocks[quickSlide], 0)
  assert.deepEqual(restore(s), s)
})

test('Only the host can switch rehearsal to live and no rehearsal votes or times carry over', () => {
  let s = begin()
  assert.equal(s.preview, true)
  s = vote(s, 0, 1, 900)
  const cmd = { type: 'goLive', revision: s.revision }
  const when = start + 1050
  assert.equal(transition(s, cmd, a, when), undefined)
  const live = transition(s, cmd, host, when)
  assert.deepEqual(live, {
    ...initial(),
    running: true,
    preview: false,
    start: when,
    revision: s.revision + 1,
  })
  assert.equal(transition(live, { ...cmd, revision: live.revision }, host, when + 50), undefined)
  assert.equal(
    transition(live, { type: 'reset', revision: live.revision }, host, when + 50).preview,
    false,
  )
})
