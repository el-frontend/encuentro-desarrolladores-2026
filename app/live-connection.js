const checkEvery = 15000
const replyWithin = 10000

// A connection that dies silently (locked phone, new network) can stay OPEN for minutes.
export function watchConnection(client, lost) {
  let reply = setTimeout(lost, replyWithin + checkEvery)
  function check() {
    if (reply || client.readyState !== WebSocket.OPEN) return
    client.send('ping')
    reply = setTimeout(lost, replyWithin)
  }
  function wake() {
    if (document.visibilityState === 'visible') check()
  }
  const timer = setInterval(check, checkEvery)
  window.addEventListener('online', check)
  document.addEventListener('visibilitychange', wake)
  return {
    alive() {
      clearTimeout(reply)
      reply = null
    },
    stop() {
      clearTimeout(reply)
      clearInterval(timer)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', wake)
    },
  }
}

export function discard(client) {
  client.onopen = client.onmessage = client.onclose = null
  client.close()
}
