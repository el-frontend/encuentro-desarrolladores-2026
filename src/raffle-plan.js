import { durationFor, orderFor } from './agenda.js'

const firstMinute = 20
const minutesToClose = 10

export function rafflePlan(state, catalog) {
  const duration = orderFor(state).reduce((total, slide) => total + durationFor(state, slide), 0)
  const draws = catalog.filter((draw) => !draw.preview).reverse()
  const interval = draws.length > 1
    ? (duration - minutesToClose - firstMinute) / (draws.length - 1)
    : 0
  return draws.map((draw, index) => ({
    id: draw.id,
    title: draw.title,
    status: draw.status,
    winnerCount: draw.winnerCount,
    minute: Math.round(firstMinute + interval * index),
  }))
}

export function eventElapsed(state, now) {
  const current = state.running ? Math.max(0, now - state.start) : 0
  return state.blocks.reduce((total, elapsed) => total + elapsed, current)
}
