// Cuba skipped the November 2026 clock change. Older browsers still apply UTC−5.
// Anchor this single event to its announced offset, including for Havana viewers.
export const havana = 'America/Havana'
export const choices = [570, 600, 660]
export const eventDate = '2026-12-29'
export const officialMinute = 11 * 60
const start = Date.parse(eventDate + 'T00:00:00-04:00')
export const officialStart = new Date(start + officialMinute * 60_000).toISOString()
export const validMinute = (value) => Number.isInteger(value) && value >= 0 && value < 1440

export function clock(minute) {
  const h = Math.floor(minute / 60)
  return (
    (h % 12 || 12) +
    ':' +
    String(minute % 60).padStart(2, '0') +
    (h < 12 ? ' a. m.' : ' p. m.')
  )
}

// There are no offset transitions on this date. Use the offset on the day of
// the meeting, not the current offset of the device or the server.
export function zoneOffset(zone) {
  if (zone === havana || zone === 'Cuba') return 0
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  })
  const fields = Object.fromEntries(
    formatter.formatToParts(start).map((p) => [p.type, +p.value]),
  )
  return (fields.day - 29) * 1440 + fields.hour * 60 + fields.minute
}

export function localTime(minute, offset) {
  const local = minute + offset
  const day = 29 + Math.floor(local / 1440)
  const time = (local + 1440) % 1440
  return { day, time, label: clock(time) + (day === 29 ? '' : ' · ' + day + ' dic') }
}

// A full Cuban day covers each local clock time once. Show the resulting
// local date before confirmation when the two calendars differ.
export function fromLocal(value, offset) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  const [h, m] = value.split(':').map(Number)
  return (h * 60 + m - offset + 1440) % 1440
}
