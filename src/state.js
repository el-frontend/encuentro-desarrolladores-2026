import { channelLive, youtubeLink } from './youtube.js'
import { slides, defaults, quickQuestions, quickSlide, questionMs, roundMs } from './agenda.js'

export const moderator = { name: 'Carlos Chao', avatar: 2672 }
export const bioLimit = 160

export function biography(value) {
  if (typeof value !== 'string' || value.length > bioLimit) return
  return label(value.replace(/\s+/g, ' '), bioLimit)
}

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
    preview: true,
    youtube: channelLive,
    index: 0,
    questions: slides.map(() => 0),
    blocks: slides.map(() => 0),
    running: false,
    start: 0,
    speaker: moderator.name,
    speakerAvatar: moderator.avatar,
    turn: 0,
    models: [...models],
    ranks: models.map(() => 5),
    selected: 0,
    ballots: {},
    roundStart: null,
    answers: {},
    revision: 0,
  }
}

// Rooms saved before the quick round had Cierre immediately after Tier List.
export function restore(saved) {
  if (!saved) return initial()
  saved = { youtube: channelLive, ...saved }
  if (saved.speaker === moderator.name && saved.speakerAvatar == null)
    saved.speakerAvatar = moderator.avatar
  if (saved.roundStart !== undefined) return { preview: true, speakerAvatar: null, ...saved }
  const insert = (values) => [...values.slice(0, quickSlide), 0, ...values.slice(quickSlide)]
  return {
    ...saved,
    preview: true,
    index: saved.index >= quickSlide ? saved.index + 1 : saved.index,
    blocks: insert(saved.blocks),
    questions: insert(saved.questions),
    roundStart: null,
    answers: {},
  }
}

export function questionAt(start, now) {
  if (start === null || now < start || now >= start + roundMs) return -1
  return Math.floor((now - start) / questionMs)
}

export function snapshot(state, id, now) {
  const { ballots, answers, ...data } = state
  const tally = state.models.map(() => Array(5).fill(0))
  for (const votes of Object.values(ballots)) {
    votes.forEach((rank, index) => {
      if (validIndex(rank, 5)) tally[index][rank]++
    })
  }
  let results = null
  if (state.roundStart !== null && now >= state.roundStart + roundMs) {
    results = quickQuestions.map(({ options }) => options.map(() => 0))
    for (const votes of Object.values(answers)) {
      votes.forEach((choice, index) => {
        if (validIndex(choice, results[index].length)) results[index][choice]++
      })
    }
  }
  return {
    type: 'state',
    state: data,
    tally,
    mine: ballots[id] || [],
    results,
    picks: answers[id] || [],
    now,
  }
}

export function transition(current, event, actor, now = Date.now()) {
  if (actor.screen || actor.spectator) return
  const { type, index } = event
  const active = questionAt(current.roundStart, now)
  if (type === 'answer') {
    if (
      current.index !== quickSlide ||
      event.start !== current.roundStart ||
      active === -1 ||
      index !== active ||
      !validIndex(event.choice, quickQuestions[active].options.length)
    )
      return
    const picks = [...(current.answers[actor.id] || [])]
    if (picks[index] === event.choice) return
    picks[index] = event.choice
    return { ...current, answers: { ...current.answers, [actor.id]: picks } }
  }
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
    case 'youtube': {
      const url = youtubeLink(event.url)
      if (!url) return
      state.youtube = url
      break
    }
    case 'slide':
      if (active !== -1 || !validIndex(index, slides.length)) return
      state.index = index
      break
    case 'startRound':
      if (state.index !== quickSlide || active !== -1) return
      state.roundStart = now
      state.answers = {}
      state.questions[quickSlide] = 0
      break
    case 'question':
      if (state.index === quickSlide && (state.roundStart === null || active !== -1)) return
      if (!validIndex(index, slides[state.index][4].length)) return
      state.questions[state.index] = index
      break
    case 'speaker': {
      const name = label(event.name)
      if (!name) return
      state.speaker = name
      state.speakerAvatar = event.avatar ?? null
      state.turn = 0
      break
    }
    case 'timer':
      state.running = !state.running
      state.start = now
      break
    case 'goLive':
      if (!state.preview) return
      return {
        ...initial(state.models),
        youtube: state.youtube,
        preview: false,
        running: true,
        start: now,
        revision: state.revision,
      }
    case 'reset':
      return {
        ...initial(state.models),
        youtube: state.youtube,
        preview: state.preview,
        revision: state.revision,
      }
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
