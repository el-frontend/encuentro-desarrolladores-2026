import { useEffect, useId, useRef, useState } from 'react'
import { chatHistoryLimit, chatMessageLimit, participantChatPath, spectatorChatPath } from '../../src/chat'
import { discard, watchConnection } from '../live-connection'
import { Avatar } from './avatar'
import { Icon, initials } from './shared'
import './chat.css'

const messageTime = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })
const messageDay = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' })
const relativeDay = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
const groupWindow = 5 * 60000
// Matches the full-screen layout in chat.css.
const fullScreen = '(max-width: 630px)'

function dayLabel(at) {
  const day = new Date(at).setHours(0, 0, 0, 0)
  const days = Math.round((day - new Date().setHours(0, 0, 0, 0)) / 86400000)
  return days === 0 || days === -1 ? relativeDay.format(days, 'day') : messageDay.format(at)
}

function hue(name) {
  let hash = 0
  for (const letter of name) hash = (hash * 31 + letter.codePointAt(0)) % 360
  return hash
}

function together(a, b) {
  return (
    !!a && !!b &&
    a.name === b.name && a.avatar === b.avatar && a.mine === b.mine &&
    b.at - a.at < groupWindow &&
    new Date(a.at).toDateString() === new Date(b.at).toDateString()
  )
}

function Message({ message, previous, next }) {
  const { name, avatar, text, at, mine } = message
  const first = !together(previous, message)
  const last = !together(message, next)
  const newDay = !previous || new Date(previous.at).toDateString() !== new Date(at).toDateString()
  return (
    <>
      {newDay && <p className="chatDay">{dayLabel(at)}</p>}
      <article
        className={'chatMessage' + (mine ? ' mine' : '') + (first ? ' first' : '') + (last ? ' last' : '')}
        style={{ '--author': hue(name) }}
        aria-label={(mine ? 'Tú' : name) + ', ' + messageTime.format(at)}
      >
        {!mine && last && (
          <span className="chatAvatar" aria-hidden="true">
            {avatar != null ? <Avatar code={avatar} /> : name.match(/\d+$/)?.[0] ?? initials(name)}
          </span>
        )}
        <div className="chatText">
          {!mine && first && <b>{name}</b>}
          <p>{text}</p>
          <time dateTime={new Date(at).toISOString()}>{messageTime.format(at)}</time>
        </div>
      </article>
    </>
  )
}

export function LiveChat({ credentials, spectators = false, online, onExpired }) {
  const heading = useId()
  const panel = useId()
  const { key, ticket } = credentials || {}
  const socket = useRef(null)
  const box = useRef(null)
  const log = useRef(null)
  const follow = useRef(true)
  const launcher = useRef(null)
  const input = useRef(null)
  const expanded = useRef(false)
  const [open, setOpen] = useState(false)
  const [away, setAway] = useState(false)
  const [unread, setUnread] = useState(0)
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('Conectando al chat…')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let client, retryTimer, connection
    let active = true
    let attempt = 0
    const path = spectators ? spectatorChatPath : participantChatPath
    function connect() {
      client = new WebSocket(location.origin.replace(/^http/, 'ws') + path)
      socket.current = client
      client.onopen = () => {
        if (!spectators) client.send(JSON.stringify({ type: 'join', key, ticket }))
      }
      client.onmessage = (event) => {
        connection.alive()
        if (event.data === 'pong') return
        const packet = JSON.parse(event.data)
        if (packet.type === 'history') {
          follow.current = true
          setMessages(packet.messages)
          setStatus('')
          attempt = 0
        } else if (packet.type === 'message') {
          if (packet.own) {
            follow.current = true
            setDraft('')
            setPending(false)
          } else if (!expanded.current || !follow.current) setUnread((count) => count + 1)
          setMessages((history) => [...history, packet.message].slice(-chatHistoryLimit))
        } else if (packet.type === 'error') {
          setError(packet.text)
          setPending(false)
        }
      }
      client.onclose = disconnected
      connection = watchConnection(client, () => {
        discard(client)
        disconnected({ code: 1006 })
      })
    }
    function disconnected({ code }) {
      connection.stop()
      if (!active) return
      socket.current = null
      setPending(false)
      if (code === 4029) {
        setMessages([])
        setStatus('Demasiados intentos. Vuelve a conectar al chat más tarde.')
        return
      }
      if (code === 4001) {
        setMessages([])
        setStatus('La sesión del chat venció. Vuelve a verificar tu acceso.')
        onExpired?.()
        return
      }
      setStatus('Reconectando al chat…')
      const wait = Math.min(12000, 500 * 2 ** attempt++)
      retryTimer = setTimeout(connect, wait + Math.random() * 250)
    }
    connect()
    return () => {
      active = false
      clearTimeout(retryTimer)
      connection.stop()
      discard(client)
      socket.current = null
    }
  }, [key, ticket, spectators, onExpired])

  useEffect(() => {
    if (!open) return
    const dialog = box.current
    const covering = window.matchMedia(fullScreen)
    function show() {
      const { activeElement } = document
      const { scrollTop } = log.current
      dialog.close()
      if (covering.matches) dialog.showModal()
      else dialog.show()
      log.current.scrollTop = scrollTop
      if (dialog.contains(activeElement)) activeElement.focus()
      else input.current.focus()
    }
    show()
    covering.addEventListener('change', show)
    return () => {
      covering.removeEventListener('change', show)
      dialog.close()
      launcher.current?.focus()
    }
  }, [open])

  useEffect(() => {
    if (open && follow.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, open, draft, error])

  function toggle(next) {
    expanded.current = next
    setOpen(next)
    if (next) {
      follow.current = true
      setAway(false)
      setUnread(0)
    }
  }

  function scrolled({ currentTarget: list }) {
    follow.current = list.scrollHeight - list.clientHeight - list.scrollTop < 40
    setAway(!follow.current)
    if (follow.current) setUnread(0)
  }

  function submit(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || pending || status || socket.current?.readyState !== WebSocket.OPEN) return
    setError('')
    setPending(true)
    socket.current.send(JSON.stringify({ type: 'message', text }))
  }

  const name = 'chat de ' + (spectators ? 'espectadores' : 'participantes')
  return (
    <div
      className={'chatBubble' + (open ? ' open' : '')}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.stopPropagation()
          toggle(false)
        }
      }}
    >
      <dialog
        className="liveChat"
        id={panel}
        ref={box}
        aria-labelledby={heading}
        onCancel={(event) => {
          event.preventDefault()
          toggle(false)
        }}
      >
        <div className="chatHeading">
          <span className="chatBadge"><Icon name="chat" /></span>
          <div className="fill">
            <h2 id={heading}>Chat de {spectators ? 'espectadores' : 'participantes'}</h2>
            <p className={'chatStatus' + (status ? ' offline' : '')} role="status">
              {status || (online ? online + ' en la sala' : 'En línea')}
            </p>
          </div>
          <button type="button" className="ghost square" aria-label="Cerrar chat" onClick={() => toggle(false)}>
            <Icon name="close" />
          </button>
        </div>
        <div className="chatBody">
          <div
            className="chatLog"
            ref={log}
            role="log"
            aria-label="Mensajes del chat"
            tabIndex={0}
            onScroll={scrolled}
          >
            {messages.map((message, i) => (
              <Message
                key={message.id}
                message={message}
                previous={messages[i - 1]}
                next={messages[i + 1]}
              />
            ))}
            {!status && !messages.length && (
              <div className="chatEmpty">
                <Icon name="chat" />
                <b>Aún no hay mensajes</b>
                <span>Saluda y empieza la conversación.</span>
              </div>
            )}
          </div>
          {away && (
            <button
              type="button"
              className="chatLatest"
              aria-label={'Ir a los últimos mensajes' + (unread ? `, ${unread} sin leer` : '')}
              onClick={() => log.current.scrollTo({ top: log.current.scrollHeight })}
            >
              <Icon name="down" />
              {!!unread && <span className="chatUnread">{unread > 99 ? '99+' : unread}</span>}
            </button>
          )}
        </div>
        {error && <p className="chatError" role="alert">{error}</p>}
        <form className="chatComposer" onSubmit={submit}>
          <textarea
            ref={input}
            rows={1}
            aria-label="Mensaje"
            placeholder="Escribe un mensaje"
            enterKeyHint="send"
            maxLength={chatMessageLimit}
            autoComplete="off"
            value={draft}
            onChange={(event) => setDraft(event.target.value.replace(/\s*[\r\n]+\s*/g, ' '))}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              submit(event)
            }}
            readOnly={pending}
            required
          />
          <button className="primary" aria-label="Enviar" disabled={!!status || pending || !draft.trim()}>
            <Icon name="send" />
          </button>
        </form>
      </dialog>
      <button
        type="button"
        ref={launcher}
        className="primary chatLauncher"
        aria-expanded={open}
        aria-controls={panel}
        aria-label={(open ? 'Cerrar ' : 'Abrir ') + name + (!open && unread ? `, ${unread} sin leer` : '')}
        onClick={() => toggle(!open)}
      >
        <Icon name={open ? 'close' : 'chat'} />
        {!!unread && !open && <span className="chatUnread">{unread > 99 ? '99+' : unread}</span>}
      </button>
    </div>
  )
}
