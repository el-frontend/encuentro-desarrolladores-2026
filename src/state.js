import { slides, defaults } from '../public/agenda.js'

export const validIndex = (n, size) => Number.isInteger(n) && n >= 0 && n < size
export function label(value, limit = 24) {
  if (typeof value !== 'string') return ''
  const name = value
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
  return name.length <= limit ? name : ''
}

export function initial(models = defaults) {
  return {
    index: 0,
    questions: slides.map(() => 0),
    blocks: slides.map(() => 0),
    running: false,
    start: 0,
    speaker: 'Carlos Chao',
    turn: 0,
    models: [...models],
    ranks: models.map(() => 5),
    selected: 0,
    ballots: {},
    revision: 0,
  }
}

export function snapshot(state, id, now) {
  const { ballots, ...data } = state
  const tally = state.models.map(() => Array(5).fill(0))
  for (const votes of Object.values(ballots)) {
    votes.forEach((rank, index) => {
      if (validIndex(rank, 5)) tally[index][rank]++
    })
  }
  return { type: 'state', state: data, tally, mine: ballots[id] || [], now }
}

export function transition(current, event, actor, now = Date.now()) {
  const { type, index } = event
  if (type === 'vote') {
    if (
      current.index !== 5 ||
      index !== current.selected ||
      !validIndex(event.rank, 5) ||
      event.revision !== current.revision
    )
      return
    const votes = [...(current.ballots[actor.id] || [])]
    if (votes[index] === event.rank) return
    votes[index] = event.rank
    return { ...current, ballots: { ...current.ballots, [actor.id]: votes } }
  }
  if (!actor.host || event.revision !== current.revision) return
  const state = {
    ...current,
    revision: current.revision + 1,
    blocks: [...current.blocks],
    questions: [...current.questions],
    ranks: [...current.ranks],
  }
  if (state.running) {
    const elapsed = Math.max(0, now - state.start)
    state.blocks[state.index] += elapsed
    state.turn += elapsed
    state.start = now
  }
  switch (type) {
    case 'slide':
      if (!validIndex(index, slides.length)) return
      state.index = index
      break
    case 'question':
      if (!validIndex(index, slides[state.index][4].length)) return
      state.questions[state.index] = index
      break
    case 'speaker': {
      const name = label(event.name)
      if (!name) return
      state.speaker = name
      state.turn = 0
      break
    }
    case 'timer':
      state.running = !state.running
      state.start = now
      break
    case 'reset':
      return { ...initial(state.models), revision: state.revision }
    case 'model':
      if (state.index !== 5 || !validIndex(index, state.models.length)) return
      state.selected = index
      break
    case 'rank':
      if (
        state.index !== 5 ||
        !validIndex(index, state.models.length) ||
        !validIndex(event.rank, 6)
      )
        return
      state.ranks[index] = event.rank
      state.selected = state.ranks.indexOf(5)
      if (state.selected === -1) state.selected = index
      break
    case 'models': {
      if (!Array.isArray(event.names) || event.names.length < 1 || event.names.length > 6) return
      const models = event.names.map((n) => label(n, 22))
      if (models.some((n) => !n) || new Set(models).size !== models.length) return
      const remap = (list, fallback) =>
        models.map((name) => list[current.models.indexOf(name)] ?? fallback)
      state.models = models
      state.ranks = remap(current.ranks, 5)
      state.selected = 0
      state.ballots = Object.fromEntries(
        Object.entries(current.ballots).map(([id, v]) => [id, remap(v, null)]),
      )
      break
    }
    default:
      return
  }
  return state
}
