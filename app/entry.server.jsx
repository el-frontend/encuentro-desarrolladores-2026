import { renderToReadableStream } from 'react-dom/server.edge'
import { ServerRouter } from 'react-router'
import { Nonce } from './nonce'

export default async function handleRequest(request, status, headers, context) {
  const nonce = crypto.randomUUID()
  const stream = await renderToReadableStream(
    <Nonce.Provider value={nonce}>
      <ServerRouter context={context} url={request.url} nonce={nonce} />
    </Nonce.Provider>,
    { nonce, signal: request.signal },
  )
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('Permissions-Policy', 'microphone=(), camera=(), geolocation=()')
  headers.set('X-Content-Type-Options', 'nosniff')
  if (import.meta.env.PROD) {
    const socketOrigin = new URL(request.url).origin.replace(/^http/, 'ws')
    headers.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'nonce-" + nonce + "'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        `connect-src 'self' ${socketOrigin} https://cloudflareinsights.com/cdn-cgi/rum`,
        "object-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join('; '),
    )
  }
  return new Response(stream, { status, headers })
}
