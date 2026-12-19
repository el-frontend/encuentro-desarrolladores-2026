// Only these objects are public. Never turn a URL into an arbitrary R2 key.
const media = new Map([
  ['/tour-movil.mp4', 'video/mp4'],
  ['/tour.mp4', 'video/mp4'],
  ['/tour.webm', 'video/webm'],
  ['/tour.jpg', 'image/jpeg'],
  ['/tour.es.vtt', 'text/vtt; charset=utf-8'],
])

export function tourAsset(path, request, bucket) {
  const type = media.get(path)
  if (!type) return null
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  return stream(bucket, path.slice(1), type, request)
}

async function stream(bucket, key, type, request) {
  const head = request.method === 'HEAD'
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range'))
  const partial = !head && range && (range[1] || range[2]) && !request.headers.has('If-Range')
  let object
  try {
    object = head
      ? await bucket.head(key)
      : await bucket.get(key, partial ? { range: request.headers } : {})
  } catch (error) {
    if (!partial || !error.message.endsWith('(10039)')) throw error
    const info = await bucket.head(key)
    if (!info) return new Response(null, { status: 404 })
    return unsatisfiable(info.size)
  }
  if (!object) return new Response(null, { status: 404 })
  const headers = new Headers({
    'Content-Type': type,
    'Content-Length': String(object.size),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    ETag: object.httpEtag,
  })
  if (partial && object.range) {
    // The local R2 emulator can return the entire object for an invalid range.
    const [, start, end] = range
    if (start ? +start >= object.size || (end && +end < +start) : +end === 0) {
      await object.body.cancel()
      return unsatisfiable(object.size)
    }
    const { offset, length } = object.range
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
    headers.set('Content-Length', String(length))
    return new Response(object.body, { status: 206, headers })
  }
  return new Response(head ? null : object.body, { headers })
}

function unsatisfiable(size) {
  return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
}
