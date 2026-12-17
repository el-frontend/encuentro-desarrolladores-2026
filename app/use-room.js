import { useCallback, useEffect, useRef, useState } from 'react'
import { initial, snapshot } from '../src/state'

function getSessionId() {
  const key = 'encuentro-id'
  try {
    const saved = localStorage.getItem(key)
    if (
      saved &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(saved)
    )
      return saved
    const id = crypto.randomUUID()
    localStorage.setItem(key, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

export function useRoom(screen) {
  const [data, setData] = useState(() => ({ ...snapshot(initial(), '', 0), offset: 0 }))
  const [presence, setPresence] = useState({ count: 0, roster: [], hand: false })
  const [status, setStatus] = useState('Conectando a la sala…')
  const [host, setHost] = useState(false)
  const [alias, setAlias] = useState('')
  const [message, setMessage] = useState('')
  const [session, setSession] = useState(0)
  const key = useRef('')
  const name = useRef('')
  const socket = useRef(null)
  const pointer = useRef(null)
  const timer = useRef(null)
  const notice = useCallback((text) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), 3200)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  function authenticate(value) {
    key.current = value
    setHost(false)
    setPresence({ count: 0, roster: [], hand: false })
    setStatus('Conectando a la sala…')
    setSession((s) => s + 1)
  }

  useEffect(() => {
    let active = true,
      retry = 0,
      timeout,
      lastSeen = 0,
      client
    const id = getSessionId()
    function connect() {
      client = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/live',
      )
      client.onopen = () => {
        lastSeen = Date.now()
        client.send(JSON.stringify({ type: 'join', id, key: key.current, screen }))
      }
      client.onmessage = (event) => {
        lastSeen = Date.now()
        if (event.data === 'pong') return
        const packet = JSON.parse(event.data)
        switch (packet.type) {
          case 'welcome':
            setHost(packet.host)
            if (!packet.host && name.current && !screen)
              client.send(JSON.stringify({ type: 'profile', name: name.current }))
            break
          case 'state':
            retry = 0
            socket.current = client
            setData({ ...packet, offset: packet.now - lastSeen })
            setStatus('')
            break
          case 'presence':
            setPresence({ count: packet.count, hand: packet.hand, roster: packet.roster || [] })
            break
          case 'profile':
            name.current = packet.name
            setAlias(packet.name)
            break
          case 'cursor':
            pointer.current?.(packet)
            break
          case 'error':
            notice(packet.text)
            break
        }
      }
      client.onclose = (event) => {
        if (!active) return
        socket.current = null
        if (event.code === 4003) {
          key.current = ''
          setHost(false)
          notice('Clave incorrecta o sin configurar.')
        }
        setStatus('Reconectando a la sala…')
        timeout = setTimeout(connect, Math.min(12000, 500 * 2 ** retry++))
      }
    }
    connect()
    const heartbeat = setInterval(() => {
      if (client.readyState !== WebSocket.OPEN) return
      if (Date.now() - lastSeen > 55000) client.close()
      else client.send('ping')
    }, 20000)
    return () => {
      active = false
      clearInterval(heartbeat)
      clearTimeout(timeout)
      client.onopen = client.onmessage = client.onclose = null
      client.close()
      socket.current = null
    }
  }, [session, screen, notice])

  const send = useCallback(
    (type, fields = {}) => {
      if (socket.current?.readyState === WebSocket.OPEN)
        socket.current.send(JSON.stringify({ type, ...fields }))
      else if (type !== 'cursor') notice('Esperando conexión…')
    },
    [notice],
  )
  const revision = data.state.revision
  const command = useCallback(
    (type, fields = {}) => {
      if (host || type === 'vote') send(type, { ...fields, revision })
    },
    [host, revision, send],
  )
  return {
    ...data,
    ...presence,
    status,
    host,
    alias,
    message,
    authenticate,
    send,
    command,
    notice,
    pointer,
  }
}
