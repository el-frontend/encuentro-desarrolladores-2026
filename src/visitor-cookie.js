import { createCookie } from 'react-router'

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

function visitorCookie(request, key) {
  if (typeof key !== 'string' || key.length < 24) return
  const secure = new URL(request.url).protocol === 'https:'
  return createCookie(secure ? '__Host-encuentro-visitor' : 'encuentro-visitor', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 30 * 86400,
    secrets: [key],
  })
}

async function readId(cookie, request) {
  const id = await cookie?.parse(request.headers.get('Cookie'))
  if (typeof id === 'string' && uuid.test(id)) return id
}

export function visitorId(request, key) {
  return readId(visitorCookie(request, key), request)
}

export async function issueVisitorCookie(request, key) {
  const cookie = visitorCookie(request, key)
  if (cookie && !await readId(cookie, request)) return cookie.serialize(crypto.randomUUID())
}
