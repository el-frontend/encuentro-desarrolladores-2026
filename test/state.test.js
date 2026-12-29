import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activeTier, initial, transition, snapshot, biography, restore, questionsFor, visitorResults,
} from '../src/state.js'
import { anecdotesSlide, slides, slideOrder, orderFor, durationFor } from '../src/agenda.js'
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
  const fullName = 'Á'.repeat(50)
  assert.equal(apply(state, 'speaker', { name: fullName }).speaker, fullName)
  assert.equal(apply(state, 'speaker', { name: fullName + 'z' }), undefined)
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

test('The event follows the new order and replaces the saved Agents discussion only once', () => {
  assert.deepEqual(orderFor(initial()).map((index) => slides[index][0]), [
    'Inicio', 'Balance', 'Empleo', 'Educación', 'Anécdotas', 'Tier List', 'Rápidas', 'Cierre',
  ])
  const saved = initial()
  delete saved.agendaVersion
  saved.discussion[1] = ['Pregunta guardada de Balance']
  saved.discussion[anecdotesSlide] = ['Pregunta guardada de Agentes']
  saved.questions[anecdotesSlide] = 2
  saved.blocks[anecdotesSlide] = 400
  const restored = restore(saved)
  assert.deepEqual(questionsFor(restored, 1), saved.discussion[1])
  assert.deepEqual(questionsFor(restored, anecdotesSlide), slides[anecdotesSlide][4])
  assert.equal(questionsFor(restored, anecdotesSlide).length, 4)
  assert.equal(restored.questions[anecdotesSlide], 0)
  assert.equal(restored.blocks[anecdotesSlide], 400)
  assert.equal(restored.contentRevision, saved.contentRevision + 1)
  assert.deepEqual(restore(restored), restored)

  const updated = apply(restored, 'content', {
    section: anecdotesSlide,
    value: ['¿Qué aprendiste de esa experiencia?'],
    contentRevision: restored.contentRevision,
  })
  assert.deepEqual(questionsFor(restore(updated), anecdotesSlide), updated.discussion[anecdotesSlide])
})
test('Only moderation edits discussion questions and a stale editor cannot overwrite changes', () => {
  const state = { ...initial(), index: 2 }
  const edit = { section: 2, value: ['¿Qué quieres compartir?'], contentRevision: 0 }
  assert.equal(apply(state, 'content', edit, 0, guest), undefined)
  const saved = apply(state, 'content', edit)
  assert.deepEqual(questionsFor(saved, 2), edit.value)
  assert.equal(apply(saved, 'content', { ...edit, value: [] }), undefined)
  assert.equal(apply(saved, 'question', { index: 1 }), undefined)
  assert.deepEqual(questionsFor(restore(saved), 2), edit.value)
  assert.deepEqual(questionsFor(apply(saved, 'reset'), 2), edit.value)
  assert.deepEqual(questionsFor(apply(saved, 'goLive'), 2), edit.value)
  assert.deepEqual(questionsFor(restore({ ...state, discussion: undefined }), 2), slides[2][4])
})

test('Editing the Tier List retains ballots and ranks for the names that remain', () => {
  let state = apply(initial(), 'slide', { index: 5 })
  const [first, keep] = state.models
  state = apply(state, 'rank', { index: 0, rank: 1 })
  state = apply(state, 'vote', { index: 1, rank: 2 }, 0, guest)
  state = apply(state, 'content', {
    section: 'models',
    value: [keep, first, 'Nuevo modelo'],
    contentRevision: 0,
  })
  assert.deepEqual(state.ranks, [5, 1, 5])
  assert.deepEqual(state.ballots.guest, [2, null, null])
  assert.equal(apply(state, 'content', { section: 'models', value: [keep, keep], contentRevision: 1 }), undefined)
})

test('Tier Lists can grow and retain independent models, ranks and private votes', () => {
  let state = apply(initial(), 'slide', { index: 5 })
  const first = { ...activeTier(state), title: 'Modelos del año', description: 'Vota por tu favorito' }
  const second = {
    id: '524180f6-e015-44da-a26c-97112d9b2353',
    title: 'Herramientas',
    description: '',
    models: Array.from({ length: 12 }, (_, i) => 'Modelo ' + (i + 1)),
  }
  state = apply(state, 'vote', { index: 0, rank: 1 }, 0, guest)
  state = apply(state, 'rank', { index: 0, rank: 2 })
  state = apply(state, 'content', { section: 'tierLists', value: [first, second], contentRevision: 0 })
  assert.deepEqual(activeTier(state), first)
  assert.equal(state.ranks[0], 2)
  assert.equal(apply(state, 'tierList', { listId: second.id }, 0, guest), undefined)
  state = apply(state, 'tierList', { listId: second.id })
  assert.deepEqual(state.models, second.models)
  assert.equal(snapshot(state, guest.id, 0).state.savedTiers, undefined)
  assert.deepEqual(snapshot(state, guest.id, 0).mine, [])
  state = apply(state, 'vote', { index: 0, rank: 4 }, 0, guest)
  state = apply(state, 'tierList', { listId: first.id })
  assert.equal(state.ranks[0], 2)
  assert.deepEqual(snapshot(state, guest.id, 0).mine, [1])
  state = apply(restore(state), 'tierList', { listId: second.id })
  assert.deepEqual(snapshot(state, guest.id, 0).mine, [4])
  const reset = apply(state, 'goLive')
  assert.deepEqual(reset.tierLists, [first, second])
  assert.deepEqual(reset.savedTiers, {})
  assert.deepEqual(reset.ballots, {})
  const legacy = { ...initial() }
  for (const field of ['tierLists', 'activeTierId', 'savedTiers']) delete legacy[field]
  assert.deepEqual(activeTier(restore(legacy)).models, legacy.models)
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
test('Visitor ballots stay separate, follow model edits, and appear in the moderator totals', () => {
  const visitor = { id: 'shared-link', spectator: true, visitorId: 'browser-a' }
  const otherVisitor = { ...visitor, visitorId: 'browser-b' }
  const legacy = initial()
  delete legacy.visitorBallots
  delete legacy.visitorAnswers
  let tier = apply(restore(legacy), 'slide', { index: 5 })
  tier = apply(tier, 'vote', { index: 0, rank: 1 }, 0, guest)
  tier = apply(tier, 'vote', { index: 0, rank: 2 }, 0, visitor)
  tier = apply(tier, 'vote', { index: 0, rank: 2 }, 0, otherVisitor)
  const [first, second] = tier.models
  tier = apply(tier, 'models', { names: [second, first] })
  const visitorView = snapshot(tier, visitor.visitorId, 0, true)
  assert.deepEqual(visitorView.mine, [null, 2])
  assert.deepEqual(visitorView.tally[1], [0, 0, 2, 0, 0])
  assert.deepEqual(snapshot(tier, guest.id, 0).tally[1], [0, 1, 0, 0, 0])
  assert.ok(!('visitorBallots' in visitorView.state))

  const principal = activeTier(tier)
  const alternate = {
    id: '8f1e40f6-8445-4114-92b3-7e32b4643704',
    title: 'Alternativa', description: '', models: ['Otro'],
  }
  tier = apply(tier, 'content', {
    section: 'tierLists', value: [principal, alternate], contentRevision: tier.contentRevision,
  })
  tier = apply(tier, 'tierList', { listId: alternate.id })
  const restored = restore(tier)
  assert.deepEqual(
    visitorResults(restored, snapshot(restored, '', 0, true)).tiers[principal.id][1],
    [0, 0, 2, 0, 0],
  )
  assert.deepEqual(apply(restored, 'reset').visitorBallots, {})
})

test('Only the visitor with a voting cookie can vote from a viewing link', () => {
  const tier = apply(initial(), 'slide', { index: 5 })
  const round = apply(apply(tier, 'slide', { index: 6 }), 'startRound', {}, 100)
  for (const actor of [
    { id: 'watcher', spectator: true },
    { id: 'obs', screen: true },
  ]) {
    assert.equal(apply(tier, 'vote', { index: 0, rank: 2 }, 0, actor), undefined)
    assert.equal(
      apply(round, 'answer', { index: 0, choice: 1, start: round.roundStart }, 101, actor),
      undefined,
    )
  }
  const visitor = { id: 'watcher', spectator: true, visitorId: 'browser' }
  const ballot = { index: 0, start: round.roundStart }
  const answered = apply(round, 'answer', { ...ballot, choice: 1 }, 110, visitor)
  const revised = apply(answered, 'answer', { ...ballot, choice: 2 }, 120, visitor)
  const finished = 60_100
  assert.equal(snapshot(revised, visitor.visitorId, 130, true).results, null)
  assert.deepEqual(snapshot(revised, visitor.visitorId, finished, true).picks, [2])
  assert.deepEqual(snapshot(revised, '', finished, true).results[0], [0, 0, 1])
  assert.deepEqual(snapshot(revised, guest.id, finished).results[0], [0, 0, 0])
  assert.ok(!('visitorAnswers' in snapshot(revised, visitor.visitorId, 130, true).state))
  assert.deepEqual(apply(revised, 'startRound', {}, finished).visitorAnswers, {})
})

test('Bios allow plain text and emoji, remove control characters and enforce the limit', () => {
  assert.equal(biography('  Hola\n\u202e   Cuba 👋  '), 'Hola Cuba 👋')
  assert.equal(biography('    '), '')
  assert.equal(biography(42), undefined)
  assert.equal(biography('a'.repeat(161)), undefined)
  assert.equal(biography('a'.repeat(160)).length, 160)
})

test('Sponsor intermissions preserve the original slide IDs, clocks and answers', () => {
  const saved = {
    ...initial(),
    index: 5,
    blocks: [0, 1, 2, 3, 4, 5, 6, 7],
    questions: [0, 1, 0, 1, 0, 0, 0, 1],
  }
  const next = restore(saved)
  assert.equal(next.blocks.length, slides.length)
  assert.deepEqual(next.questions.slice(0, 8), saved.questions)
  assert.deepEqual(next.blocks.slice(0, 8), saved.blocks)
  assert.equal(next.blocks[slideOrder[1]], 0)
  assert.equal(slides[next.index][0], 'Tier List')
  assert.deepEqual(slideOrder.slice(0, 4), [0, 8, 9, 1])
  assert.equal(slides[slideOrder[1]][6], 'platforms')
  assert.equal(slides[slideOrder[2]][6], 'payments')
  assert.equal(slides[slideOrder.at(-1)][6], 'closing')
  assert.deepEqual(
    [...new Set(slideOrder)].sort((a, b) => a - b),
    slides.map((_, i) => i),
  )
})

test('Sponsors default to hidden. Only moderation can publish or retract the three slots', () => {
  const hidden = initial()
  assert.equal(hidden.sponsorsVisible, false)
  assert.deepEqual(orderFor(hidden), [0, 1, 4, 3, anecdotesSlide, 5, 6, 7])
  assert.equal(restore({ ...hidden, sponsorsVisible: undefined, index: 9 }).index, 0)
  for (const index of [8, 9, 10]) assert.equal(apply(hidden, 'slide', { index }), undefined)
  assert.equal(apply(hidden, 'sponsors', { visible: true }, 0, guest), undefined)
  assert.equal(apply(hidden, 'sponsors', { visible: 1 }), undefined)
  const visible = apply(hidden, 'sponsors', { visible: true })
  assert.equal(orderFor(visible).length, 11)
  for (const state of [hidden, visible]) {
    assert.equal(
      orderFor(state).reduce((total, id) => total + durationFor(state, id), 0),
      120,
    )
    assert.equal(restore(state).sponsorsVisible, state.sponsorsVisible)
    for (const type of ['reset', 'goLive'])
      assert.equal(apply(state, type).sponsorsVisible, state.sponsorsVisible)
  }
  for (const [index, prior] of [
    [8, 0],
    [9, 0],
    [10, 7],
  ]) {
    const current = apply(visible, 'slide', { index })
    const off = apply(current, 'sponsors', { visible: false })
    assert.equal(off.index, prior)
    assert.equal(off.sponsorsVisible, false)
  }
})
