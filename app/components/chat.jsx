import { useEffect, useId, useRef, useState } from 'react'
import { chatHistoryLimit, chatMessageLimit, participantChatPath, spectatorChatPath } from '../../src/chat'
import './chat.css'

const messageTime = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' })

export function LiveChat({ credentials, spectators = false, onExpired }) {
  const heading = useId()
  const { key, ticket } = credentials || {}
  const socket = useRef(null)
  const log = useRef(null)
  const follow = useRef(true)
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('Conectando al chat…')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let client, retryTimer, lastSeen
    let active = true
    let attempt = 0
    const path = spectators ? spectatorChatPath : participantChatPath
    function connect() {
      client = new WebSocket(location.origin.replace(/^http/, 'ws') + path)
      socket.current = client
      lastSeen = Date.now()
      client.onopen = () => {
        if (!spectators) client.send(JSON.stringify({ type: 'join', key, ticket }))
      }
      client.onmessage = (event) => {
        lastSeen = Date.now()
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
          }
          setMessages((history) => [...history, packet.message].slice(-chatHistoryLimit))
        } else if (packet.type === 'error') {
          setError(packet.text)
          setPending(false)
        }
      }
      client.onclose = ({ code }) => {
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
    }
    connect()
    const heartbeat = setInterval(() => {
      if (Date.now() - lastSeen > 55000) client.close()
      else if (client.readyState === WebSocket.OPEN) client.send('ping')
    }, 20000)
    return () => {
      active = false
      clearTimeout(retryTimer)
      clearInterval(heartbeat)
      client.onopen = client.onmessage = client.onclose = null
      client.close()
      socket.current = null
    }
  }, [key, ticket, spectators, onExpired])

  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages])

  function submit(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || pending || status || socket.current?.readyState !== WebSocket.OPEN) return
    setError('')
    setPending(true)
    socket.current.send(JSON.stringify({ type: 'message', text }))
  }

  return (
    <section className="panel liveChat" aria-labelledby={heading}>
      <h2 id={heading}>Chat de {spectators ? 'espectadores' : 'participantes'}</h2>
      <div
        className="chatLog"
        ref={log}
        role="log"
        aria-label="Mensajes del chat"
        tabIndex={0}
        onScroll={({ currentTarget: list }) => {
          follow.current = list.scrollHeight - list.clientHeight - list.scrollTop < 40
        }}
      >
        {messages.map(({ id, name, text, at }) => (
          <article className="chatMessage" key={id}>
            <div>
              <b>{name}</b>
              <time dateTime={new Date(at).toISOString()}>{messageTime.format(at)}</time>
            </div>
            <p>{text}</p>
          </article>
        ))}
        {!status && !messages.length && <p className="chatEmpty">Aún no hay mensajes.</p>}
      </div>
      {status && <p className="chatStatus" role="status">{status}</p>}
      {error && <p className="chatStatus" role="alert">{error}</p>}
      <form className="chatComposer" onSubmit={submit}>
        <input
          aria-label="Mensaje"
          placeholder="Escribe un mensaje"
          maxLength={chatMessageLimit}
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          readOnly={pending}
          required
        />
        <button className="primary" disabled={!!status || pending || !draft.trim()}>
          Enviar
        </button>
      </form>
    </section>
  )
}
