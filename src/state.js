import { channelLive, youtubeLink } from './youtube.js'
import {
  slides,
  slideOrder,
  orderFor,
  defaults,
  discussionSlides,
  contentLimits,
  anecdotesSlide,
  quickQuestions,
  quickSlide,
  questionMs,
  roundMs,
} from './agenda.js'

export const moderator = { name: 'Carlos Chao', avatar: 2672 }
export const participantNameLimit = 50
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

const defaultDiscussion = Object.fromEntries(
  discussionSlides.map((id) => [id, id === 0 ? slides[id][4].slice(1) : slides[id][4]]),
)
const anecdotesAgendaVersion = 1

export function questionsFor(state, index) {
  if (index === quickSlide) return roundContent(state).map(({ title }) => title)
  const questions = state.discussion[index] ?? []
  return index === 0 ? [slides[0][4][0], ...questions] : questions
}

export const roundContent = (state) => state.roundQuestions ?? state.quickQuestions
export const roundDuration = (state) => roundContent(state).length * questionMs

const principalTier = 'principal'
const firstTier = (models) => ({
  id: principalTier,
  title: 'Tier List de modelos de IA',
  description: '',
  models: [...models],
})

export function activeTier(state) {
  return state.tierLists.find(({ id }) => id === state.activeTierId)
}

export function validateContent(section, value) {
  if (!Array.isArray(value)) return null
  if (section === 'models') {
    if (!value.length || value.length > contentLimits.models) return null
    const names = value.map((entry) => label(entry, contentLimits.modelLength))
    return names.every(Boolean) && new Set(names).size === names.length ? names : null
  }
  if (section === 'tierLists') {
    if (!value.length || value.length > contentLimits.tierLists) return null
    const lists = value.map((entry) => {
      const id = entry?.id
      const title = label(entry?.title, contentLimits.tierTitleLength)
      const description = label(entry?.description, contentLimits.tierDescriptionLength)
      const models = validateContent('models', entry?.models)
      if (
        typeof id !== 'string' ||
        (id !== principalTier && !/^[a-f0-9-]{36}$/.test(id)) ||
        !title ||
        typeof entry?.description !== 'string' ||
        (!description && entry.description.trim()) ||
        !models
      ) return null
      return { id, title, description, models }
    })
    if (!lists.every(Boolean) || new Set(lists.map(({ id }) => id)).size !== lists.length)
      return null
    if (new Set(lists.map(({ title }) => title.toLowerCase())).size !== lists.length)
      return null
    return lists
  }
  if (section === 'quick') {
    if (!value.length || value.length > contentLimits.quick) return null
    const questions = value.map((entry) => {
      const title = label(entry?.title, contentLimits.quickTitleLength)
      const options = entry?.options
      if (!title || !Array.isArray(options) || options.length < 2 || options.length > contentLimits.options)
        return null
      const labels = options.map((option) => label(option, contentLimits.optionLength))
      if (!labels.every(Boolean) || new Set(labels.map((option) => option.toLowerCase())).size !== labels.length)
        return null
      return { title, options: labels }
    })
    return questions.every(Boolean) ? questions : null
  }
  if (!discussionSlides.includes(section) || value.length > contentLimits.questions) return null
  const questions = value.map((entry) => label(entry, contentLimits.questionLength))
  return questions.every(Boolean) ? questions : null
}

const freshTier = (models) => ({
  ranks: models.map(() => 5),
  selected: 0,
  ballots: {},
  visitorBallots: {},
})

function remapTier(previous, progress, models) {
  if (previous.length === models.length && previous.every((name, i) => name === models[i]))
    return progress
  const remap = (list, fallback) =>
    models.map((name) => list[previous.indexOf(name)] ?? fallback)
  const remapBallots = (ballots) => Object.fromEntries(
    Object.entries(ballots).map(([id, votes]) => [id, remap(votes, null)]),
  )
  return {
    ranks: remap(progress.ranks, 5),
    selected: Math.max(0, models.indexOf(previous[progress.selected])),
    ballots: remapBallots(progress.ballots),
    visitorBallots: remapBallots(progress.visitorBallots),
  }
}

function tierProgress({ ranks, selected, ballots, visitorBallots = {} }) {
  return { ranks, selected, ballots, visitorBallots }
}

function updateTierLists(state, current, lists) {
  state.tierLists = lists
  const { models } = activeTier(state)
  Object.assign(state, remapTier(current.models, tierProgress(current), models), { models })
  state.savedTiers = Object.fromEntries(Object.entries(current.savedTiers).map(([id, progress]) => {
    const before = current.tierLists.find((tier) => tier.id === id)
    const after = lists.find((tier) => tier.id === id)
    return [id, remapTier(before.models, tierProgress(progress), after.models)]
  }))
}

export function initial(models = defaults) {
  return {
    preview: true,
    sponsorsVisible: false,
    youtube: channelLive,
    index: 0,
    questions: slides.map(() => 0),
    discussion: { ...defaultDiscussion },
    agendaVersion: anecdotesAgendaVersion,
    quickQuestions,
    contentRevision: 0,
    blocks: slides.map(() => 0),
    running: false,
    start: 0,
    speaker: moderator.name,
    speakerAvatar: moderator.avatar,
    turn: 0,
    models: [...models],
    tierLists: [firstTier(models)],
    activeTierId: principalTier,
    savedTiers: {},
    ...freshTier(models),
    roundStart: null,
    roundQuestions: null,
    answers: {},
    visitorAnswers: {},
    revision: 0,
  }
}

// Rooms saved before the quick round had Cierre immediately after Tier List.
export function restore(saved) {
  if (!saved) return initial()
  saved = { youtube: channelLive, ...saved }
  if (saved.speaker === moderator.name && saved.speakerAvatar == null)
    saved.speakerAvatar = moderator.avatar
  if (saved.roundStart !== undefined) {
    const extend = (values) => slides.map((_, i) => values[i] ?? 0)
    const discussion = { ...defaultDiscussion, ...saved.discussion }
    const questions = extend(saved.questions)
    const replaceAgents = (saved.agendaVersion ?? 0) < anecdotesAgendaVersion
    if (replaceAgents) {
      discussion[anecdotesSlide] = defaultDiscussion[anecdotesSlide]
      questions[anecdotesSlide] = 0
    }
    return {
      preview: true,
      speakerAvatar: null,
      quickQuestions,
      roundQuestions: saved.roundStart === null ? null : quickQuestions,
      tierLists: [firstTier(saved.models ?? defaults)],
      activeTierId: principalTier,
      savedTiers: {},
      visitorBallots: {},
      visitorAnswers: {},
      ...saved,
      agendaVersion: replaceAgents ? anecdotesAgendaVersion : saved.agendaVersion,
      contentRevision: (saved.contentRevision ?? 0) + Number(replaceAgents),
      discussion,
      sponsorsVisible: saved.sponsorsVisible === true,
      index: orderFor(saved).includes(saved.index) ? saved.index : 0,
      blocks: extend(saved.blocks),
      questions,
    }
  }
  const insert = (values) => [...values.slice(0, quickSlide), 0, ...values.slice(quickSlide)]
  return restore({
    ...saved,
    preview: true,
    index: saved.index >= quickSlide ? saved.index + 1 : saved.index,
    blocks: insert(saved.blocks),
    questions: insert(saved.questions),
    roundStart: null,
    answers: {},
  })
}

export function questionAt(start, now, duration = roundMs) {
  if (start === null || now < start || now >= start + duration) return -1
  return Math.floor((now - start) / questionMs)
}

function tierTally(models, ballots = {}) {
  const tally = models.map(() => Array(5).fill(0))
  for (const votes of Object.values(ballots)) {
    votes.forEach((rank, index) => {
      if (validIndex(rank, 5)) tally[index][rank]++
    })
  }
  return tally
}

function quickTally(state, answers, now) {
  if (state.roundStart === null || now < state.roundStart + roundDuration(state)) return null
  const results = roundContent(state).map(({ options }) => options.map(() => 0))
  for (const votes of Object.values(answers)) {
    votes.forEach((choice, index) => {
      if (validIndex(choice, results[index].length)) results[index][choice]++
    })
  }
  return results
}

export const voterId = (user) => user.spectator ? user.visitorId : user.id

export function voteField(type, spectator) {
  if (type === 'answer') return spectator ? 'visitorAnswers' : 'answers'
  return spectator ? 'visitorBallots' : 'ballots'
}

export function visitorResults(state, packet) {
  return {
    tiers: Object.fromEntries(state.tierLists.map(({ id, models }) => [
      id,
      id === state.activeTierId ? packet.tally : tierTally(models, state.savedTiers[id]?.visitorBallots),
    ])),
    quick: packet.results,
  }
}

export function snapshot(state, id, now, spectator = false) {
  const { ballots, answers, visitorBallots, visitorAnswers, savedTiers, ...data } = state
  const tierVotes = spectator ? visitorBallots : ballots
  const quickVotes = spectator ? visitorAnswers : answers
  return {
    type: 'state',
    state: data,
    tally: tierTally(state.models, tierVotes),
    mine: tierVotes[id] || [],
    results: quickTally(state, quickVotes, now),
    picks: quickVotes[id] || [],
    now,
  }
}

export function transition(current, event, actor, now = Date.now()) {
  if (actor.screen) return
  const { type, index } = event
  const active = questionAt(current.roundStart, now, roundDuration(current))
  if (type === 'answer') {
    const id = voterId(actor)
    if (
      !id || current.index !== quickSlide ||
      event.start !== current.roundStart ||
      active === -1 ||
      index !== active ||
      !validIndex(event.choice, roundContent(current)[active].options.length)
    )
      return
    const field = voteField(type, actor.spectator)
    const picks = [...(current[field][id] || [])]
    if (picks[index] === event.choice) return
    picks[index] = event.choice
    return { ...current, [field]: { ...current[field], [id]: picks } }
  }
  if (type === 'vote') {
    const id = voterId(actor)
    if (
      !id || current.index !== 5 ||
      index !== current.selected ||
      !validIndex(event.rank, 5) ||
      event.revision !== current.revision
    )
      return
    const field = voteField(type, actor.spectator)
    const votes = [...(current[field][id] || [])]
    if (votes[index] === event.rank) return
    votes[index] = event.rank
    return { ...current, [field]: { ...current[field], [id]: votes } }
  }
  if (
    !actor.host || actor.spectator ||
    (type === 'content'
      ? event.contentRevision !== current.contentRevision
      : event.revision !== current.revision)
  ) return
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
    case 'sponsors':
      if (typeof event.visible !== 'boolean' || event.visible === state.sponsorsVisible) return
      state.sponsorsVisible = event.visible
      if (!event.visible && slides[state.index][6]) {
        const preceding = slideOrder.slice(0, slideOrder.indexOf(state.index))
        state.index = preceding.findLast((id) => !slides[id][6]) ?? 0
      }
      break
    case 'slide':
      if (active !== -1 || !orderFor(state).includes(index)) return
      state.index = index
      break
    case 'startRound':
      if (state.index !== quickSlide || active !== -1) return
      state.roundStart = now
      state.roundQuestions = state.quickQuestions
      state.answers = {}
      state.visitorAnswers = {}
      state.questions[quickSlide] = 0
      break
    case 'question':
      if (state.index === quickSlide && (state.roundStart === null || active !== -1)) return
      if (!validIndex(index, questionsFor(state, state.index).length)) return
      state.questions[state.index] = index
      break
    case 'speaker': {
      const name = label(event.name, participantNameLimit)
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
        discussion: state.discussion,
        quickQuestions: state.quickQuestions,
        contentRevision: state.contentRevision,
        tierLists: state.tierLists,
        activeTierId: state.activeTierId,
        youtube: state.youtube,
        sponsorsVisible: state.sponsorsVisible,
        preview: false,
        running: true,
        start: now,
        revision: state.revision,
      }
    case 'reset':
      return {
        ...initial(state.models),
        discussion: state.discussion,
        quickQuestions: state.quickQuestions,
        contentRevision: state.contentRevision,
        tierLists: state.tierLists,
        activeTierId: state.activeTierId,
        youtube: state.youtube,
        sponsorsVisible: state.sponsorsVisible,
        preview: state.preview,
        revision: state.revision,
      }
    case 'model':
      if (state.index !== 5 || !validIndex(index, state.models.length)) return
      state.selected = index
      break
    case 'tierList': {
      if (state.index !== 5 || event.listId === state.activeTierId) return
      const chosen = state.tierLists.find(({ id }) => id === event.listId)
      if (!chosen) return
      const savedTiers = { ...state.savedTiers, [state.activeTierId]: tierProgress(current) }
      const progress = savedTiers[chosen.id] ? tierProgress(savedTiers[chosen.id]) : freshTier(chosen.models)
      delete savedTiers[chosen.id]
      Object.assign(state, progress, { activeTierId: chosen.id, models: chosen.models, savedTiers })
      break
    }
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
      const models = validateContent('models', event.names)
      if (!models) return
      updateTierLists(state, current, state.tierLists.map((tier) =>
        tier.id === state.activeTierId ? { ...tier, models } : tier,
      ))
      state.contentRevision++
      break
    }
    case 'content': {
      const { section } = event
      const value = validateContent(section, event.value)
      if (!value) return
      if (section === 'models')
        updateTierLists(state, current, state.tierLists.map((tier) =>
          tier.id === state.activeTierId ? { ...tier, models: value } : tier,
        ))
      else if (section === 'tierLists') {
        if (state.tierLists.some(({ id }) => !value.some((tier) => tier.id === id))) return
        updateTierLists(state, current, value)
      }
      else if (section === 'quick') state.quickQuestions = value
      else {
        state.discussion = { ...state.discussion, [section]: value }
        const questions = questionsFor(state, section)
        const previous = questionsFor(current, section)[state.questions[section]]
        const same = questions.indexOf(previous)
        state.questions[section] = same < 0
          ? Math.min(state.questions[section], Math.max(0, questions.length - 1))
          : same
      }
      state.contentRevision++
      break
    }
    default:
      return
  }
  return state
}
