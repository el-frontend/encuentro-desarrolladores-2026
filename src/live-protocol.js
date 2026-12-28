const text = (value) => typeof value === 'string'
const boolean = (value) => typeof value === 'boolean'
const number = Number.isFinite
const integer = Number.isSafeInteger
const optional = (check, value) => value === undefined || check(value)

export function parsePacket(raw) {
  try {
    const packet = JSON.parse(raw)
    if (packet && !Array.isArray(packet) && text(packet.type)) return packet
  } catch {
    // Malformed frames are rejected by the caller.
  }
}

export function validJoin({ key, ticket, ready, screen, spectator, bio }) {
  return (
    optional((value) => text(value) && value.length <= 512, key) &&
    optional(text, ticket) &&
    (key === undefined || ticket === undefined) &&
    optional(boolean, ready) &&
    optional(boolean, screen) &&
    optional(boolean, spectator) &&
    optional(text, bio)
  )
}

const raffleFields = {
  registration: ({ open }) => boolean(open),
  create: ({ title, description, winnerCount }) =>
    text(title) && text(description) && integer(winnerCount),
  edit: ({ id, version, title, description, winnerCount }) =>
    text(id) && integer(version) && text(title) && text(description) && integer(winnerCount),
  launch: ({ id, version, preview }) => text(id) && integer(version) && boolean(preview),
  finish: ({ id }) => text(id),
}

const shared = {
  answer: ({ start, index, choice }) => integer(start) && integer(index) && integer(choice),
  vote: ({ revision, index, rank }) => integer(revision) && integer(index) && integer(rank),
  cursor: ({ x, y }) => number(x) && number(y),
  hand: ({ raised }) => boolean(raised),
  bio: ({ bio }) => text(bio),
}

const revise = (check = () => true) => (packet) => integer(packet.revision) && check(packet)
const index = ({ index }) => integer(index)
const host = {
  dashboardDetails: ({ section, page }) =>
    (section === 'registrations' || section === 'speakers') && integer(page) && page > 0 && page <= 100_000,
  raffle: (packet) =>
    text(packet.action) && Object.hasOwn(raffleFields, packet.action) &&
    optional(text, packet.requestId) && raffleFields[packet.action](packet),
  content: ({ id, section, value, contentRevision }) =>
    text(id) && (text(section) || integer(section)) && Array.isArray(value) && integer(contentRevision),
  invite: ({ batch, people }) => text(batch) && Array.isArray(people),
  resend: ({ batch, people }) => text(batch) && Array.isArray(people),
  screenLink: () => true,
  spectatorLink: () => true,
  confetti: () => true,
  slide: revise(index),
  question: revise(index),
  model: revise(index),
  rank: revise((packet) => index(packet) && integer(packet.rank)),
  sponsors: revise(({ visible }) => boolean(visible)),
  youtube: revise(({ url }) => text(url)),
  speaker: revise(({ name, tag }) => text(name) && optional(text, tag)),
  tierList: revise(({ listId }) => text(listId)),
  models: revise(({ names }) => Array.isArray(names)),
  startRound: revise(),
  timer: revise(),
  goLive: revise(),
  reset: revise(),
}

export function liveCommand(packet, user) {
  if (Object.hasOwn(shared, packet.type)) {
    if (user.screen || (user.spectator && packet.type !== 'vote' && packet.type !== 'answer'))
      return 'forbidden'
    return shared[packet.type](packet) ? 'valid' : 'invalid'
  }
  if (Object.hasOwn(host, packet.type)) {
    if (!user.host) return 'forbidden'
    return host[packet.type](packet) ? 'valid' : 'invalid'
  }
  return 'invalid'
}
