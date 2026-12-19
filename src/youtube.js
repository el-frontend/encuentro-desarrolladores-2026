export const channelLive = 'https://www.youtube.com/@ElFrontend/live'

export function youtubeLink(input) {
  if (typeof input !== 'string' || input.length > 500) return
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return
    if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      if (/^\/@[\w.-]+\/live\/?$/.test(url.pathname)) return url.href
      if (/^\/live\/[\w-]{11}\/?$/.test(url.pathname)) return url.href
      if (url.pathname === '/watch' && /^[\w-]{11}$/.test(url.searchParams.get('v')))
        return url.href
    }
    if (url.hostname === 'youtu.be' && /^\/[\w-]{11}\/?$/.test(url.pathname)) return url.href
  } catch {
    /* Invalid URL */
  }
}
