import { useRaffle } from './components/raffle'
import { useCallback, useEffect, useRef, useState } from 'react'
import { initial, snapshot, questionAt, roundDuration } from '../src/state'
import { questionMs } from '../src/agenda'
import { useModeration } from './moderation'

function useRoundClock({ state, offset, results }) {
  const start = state.roundStart
  const duration = roundDuration(state)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (start === null || results) return
    let timer
    function update() {
      clearTimeout(timer)
      const now = Date.now() + offset
      setTick(now)
      if (questionAt(start, now, duration) >= 0)
        timer = setTimeout(update, 1000 - ((now - start) % 1000))
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [start, duration, offset, results])
  if (start === null || results) return null
  const now = Math.max(tick, start)
  const index = questionAt(start, now, duration)
  return { index, seconds: Math.ceil((start + (index + 1) * questionMs - now) / 1000) }
}

function remember(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch {
    /* Storage can be disabled. The original link still works. */
  }
}

export function useRoom(screen, spectator, admin = false) {
  const { key, setKey } = useModeration()
  const [initialHostKey] = useState(key)
  const [data, setData] = useState(() => ({ ...snapshot(initial(), '', 0), offset: 0 }))
  const round = useRoundClock(data)
  const { raffle, registration, catalog, mailReady, usage, receiveRaffle } = useRaffle()
  const [brands, setBrands] = useState(null)
  const [raffleError, setRaffleError] = useState('')
  const [raffleAck, setRaffleAck] = useState(null)
  const [contentResult, setContentResult] = useState(null)
  const [presence, setPresence] = useState({ count: 0, roster: [], hand: false })
  const [dashboardDetails, setDashboardDetails] = useState(null)
  const [status, setStatus] = useState('')
  const [host, setHost] = useState(false)
  const [alias, setAlias] = useState('')
  const [message, setMessage] = useState('')
  const [access, setAccess] = useState(null)
  const [admitted, setAdmitted] = useState(false)
  const [invitation, setInvitation] = useState(null)
  const [link, setLink] = useState(null)
  const fragment = screen ? 'pantalla' : spectator ? 'invitado' : 'invitacion'
  const savedKey = screen
    ? 'encuentro-screen'
    : spectator
      ? 'encuentro-view'
      : 'encuentro-invitation'
  const [avatar, setAvatar] = useState(null)
  const socket = useRef(null)
  const pointer = useRef(null)
  const confetti = useRef(null)
  const timer = useRef(null)
  const notice = useCallback((text) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), 3200)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const enter = useCallback(
    (credentials) => {
      receiveRaffle({ raffle: null })
      setBrands(null)
      setRaffleError('')
      setContentResult(null)
      setAvatar(null)
      setHost(false)
      setAdmitted(false)
      setAlias('')
      setMessage('')
      setPresence({ count: 0, roster: [], hand: false })
      setDashboardDetails(null)
      setStatus(credentials ? 'Conectando a la sala…' : '')
      setAccess(credentials)
      setLink(null)
    },
    [receiveRaffle],
  )

  function authenticate(value) {
    if (!admin) remember(savedKey, null)
    if (!value) setKey('')
    enter(value ? { key: value } : null)
  }

  useEffect(() => {
    function followLink() {
      if (location.hash.startsWith('#' + fragment + '=')) location.reload()
    }
    window.addEventListener('hashchange', followLink)
    return () => window.removeEventListener('hashchange', followLink)
  }, [fragment])

  useEffect(() => {
    if (admin) {
      if (initialHostKey) enter({ key: initialHostKey })
      return
    }
    const params = new URLSearchParams(location.hash.slice(1))
    const ticket = params.get(fragment)
    if (ticket === null) {
      if (!screen && !spectator && initialHostKey) {
        enter({ key: initialHostKey })
        return
      }
      try {
        const saved = sessionStorage.getItem(savedKey)
        if (saved) {
          enter({ ticket: saved, ready: true })
          return
        }
      } catch {
        /* Open the invitation again if storage is unavailable. */
      }
      return
    }
    remember(savedKey, null)
    if (screen || spectator) {
      enter({ ticket })
      return
    }
    const controller = new AbortController()
    setInvitation({ loading: true })
    fetch('/invitation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const person = res.ok ? await res.json() : null
        if (controller.signal.aborted) return
        setInvitation(
          person
            ? { name: person.name, avatar: person.avatar, bio: person.bio || '', ticket }
            : {
                error:
                  'La invitación no es válida o ya venció. Pide un enlace nuevo al moderador.',
              },
        )
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setInvitation({
            error: 'No se pudo verificar la invitación. Vuelve a cargar la página.',
          })
      })
    return () => controller.abort()
  }, [admin, screen, spectator, fragment, savedKey, enter, initialHostKey])

  useEffect(() => {
    if (!access) return
    const join = { type: 'join', ...access, screen, spectator }
    let active = true,
      retry = 0,
      timeout,
      lastSeen = 0,
      client
    function connect() {
      client = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/live',
      )
      client.onopen = () => {
        lastSeen = Date.now()
        client.send(JSON.stringify(join))
      }
      client.onmessage = (event) => {
        lastSeen = Date.now()
        if (event.data === 'pong') return
        const packet = JSON.parse(event.data)
        switch (packet.type) {
          case 'welcome':
            // A reconnect must not overwrite a biography edited since the first join.
            delete join.bio
            setHost(packet.host)
            if (packet.host) setKey(access.key)
            if (access.ticket) {
              remember(savedKey, access.ticket)
              history.replaceState(history.state, '', location.pathname)
            }
            if (!packet.host && !screen) setAlias(packet.name)
            setAvatar(packet.avatar)
            break
          case 'state':
            setAdmitted(true)
            retry = 0
            socket.current = client
            setData({ ...packet, offset: packet.now - lastSeen })
            setStatus('')
            break
          case 'sponsors':
            setBrands(packet.brands)
            break
          case 'raffle':
            receiveRaffle(packet)
            break
          case 'raffleAck':
            setRaffleAck(packet.requestId)
            break
          case 'raffleError':
            setRaffleError(packet.error)
            break
          case 'contentResult':
            setContentResult(packet)
            break
          case 'dashboardDetails':
            setDashboardDetails(packet)
            break
          case 'invitation':
            setLink((prev) => {
              if (!prev?.items) return packet
              const updates = new Map(packet.items?.map((item) => [item.email, item]))
              return {
                ...packet,
                items: prev.items.map((item) => updates.get(item.email) || item),
              }
            })
            break
          case 'presence':
            setPresence({
              count: packet.count,
              hand: packet.hand,
              roster: packet.roster || [],
              bio: packet.bio || '',
              speakerStats: packet.speakerStats,
            })
            break
          case 'confetti':
            confetti.current?.(packet.seed)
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
        setBrands(null)
        if (event.code === 4003 || event.code === 4001 || event.code === 4029) {
          if (access.key) setKey('')
          if (!admin) remember(savedKey, null)
          enter(null)
          if (event.code === 4003) notice('Clave incorrecta o sin configurar.')
          else if (event.code === 4029) notice('Demasiados intentos. Vuelve a intentarlo más tarde.')
          else
            setInvitation({ error: 'El enlace no es válido o ya venció. Solicita uno nuevo.' })
          return
        }
        setLink(null)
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
  }, [access, admin, screen, spectator, notice, savedKey, enter, receiveRaffle, setKey])

  const send = useCallback(
    (type, fields = {}) => {
      if (socket.current?.readyState === WebSocket.OPEN) {
        socket.current.send(JSON.stringify({ type, ...fields }))
        return true
      }
      if (type !== 'cursor') notice('Esperando conexión…')
      return false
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
    round,
    raffle,
    brands,
    registration,
    usage,
    catalog,
    mailReady,
    raffleError,
    raffleAck,
    contentResult,
    dashboardDetails,
    manage: (action, fields) => {
      setRaffleError('')
      if (host) send('raffle', { action, ...fields })
    },
    ...presence,
    status,
    host,
    alias,
    avatar,
    message,
    admitted,
    spectator,
    chatCredentials: !screen && !spectator && admitted ? access : null,
    invitation,
    link,
    setLink,
    ready: (bio) =>
      enter({
        ticket: invitation.ticket,
        ready: true,
        bio: bio === invitation.bio ? undefined : bio,
      }),
    authenticate,
    send,
    command,
    notice,
    pointer,
    confetti,
  }
}
