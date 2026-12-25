const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

function cookieName(url) {
  return url.protocol === 'https:' ? '__Host-raffle-csrf' : 'raffle-csrf'
}

function cookieToken(request, url) {
  const prefix = cookieName(url) + '='
  const token = request.headers.get('Cookie')?.split(/;\s*/).find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)
  if (token && uuid.test(token)) return token
}

export function raffleCsrfToken(request, url) {
  const site = request.headers.get('Sec-Fetch-Site')
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (site && site !== 'same-origin') return new Response(null, { status: 403, headers })
  const existing = cookieToken(request, url)
  const token = existing ?? crypto.randomUUID()
  if (!existing) {
    const secure = url.protocol === 'https:' ? '; Secure' : ''
    headers.set('Set-Cookie', `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict${secure}`)
  }
  return Response.json({ token }, { headers })
}

export function validRaffleCsrf(request, url) {
  const token = cookieToken(request, url)
  return !!token && request.headers.get('X-Raffle-CSRF') === token
}
