const paths = {
  wheel: 'M12 2a10 10 0 1 0 .1 0M12 9a3 3 0 1 0 .1 0M12 2v7m0 6v7M2 12h7m6 0h7M5 5l5 5m4 4 5 5M5 19l5-5m4-4 5-5',
  confetti:
    'M3 21 7 8l9 9-13 4ZM6 13l5 5M5 17l2 2M11 7l1-4m2 7q4 0 4-4t4-3M17 13l4-1M16 2v1M21 17v1M3 5h1',
  edit: 'M15 5l4 4M4 20l4-1L21 6l-4-4L4 15z',
  cursor: 'M4 3l6 18 2-8 8-3z',
  window: 'M3 4h18v16H3zM3 9h18M7 6.5h1',
  screen: 'M3 4h18v13H3zM12 17v4m-4 0h8M10 8l5 2.5-5 2.5z',
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  reset: 'M4 10a8.4 8.4 0 1 1 1 7M4 4v6h6',
  play: 'M6 4l13 8-13 8z',
  link: 'M10 14l4-4M8 10l-3 3a4.24 4.24 0 0 0 6 6l3-3M16 14l3-3a4.24 4.24 0 0 0-6-6l-3 3',
  pause: 'M7 5v14m10-14v14',
  chat: 'M4 5h16v11H10l-6 4V5zM8 9h8m-8 3h5',
  dashboard: 'M3 3h18v18H3zM3 9h18m-12 0v12',
  people:
    'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 .1 0M16 4a4 4 0 0 1 0 7m2 3q4 1 4 6',
  shuffle: 'M3 6h3c5 0 7 12 11 12h4m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 3-3h4m-3-3 3 3-3 3',
  close: 'M5 5l14 14M19 5 5 19',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 7v4m-4 0h8',
  arrow: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  down: 'M6 9l6 6 6-6',
  send: 'M12 20V5m-7 7 7-7 7 7',
}
export const pad = (n) => String(n).padStart(2, '0')
export const fmt = (ms, hours = false) => {
  const s = Math.floor(ms / 1000)
  return (
    (hours || s >= 3600 ? pad(Math.floor(s / 3600)) + ':' : '') +
    pad(Math.floor(s / 60) % 60) +
    ':' +
    pad(s % 60)
  )
}

export const initials = (name) =>
  name
    .split(' ')
    .map((t) => t[0])
    .slice(0, 2)
    .join('')
export function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
