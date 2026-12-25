import { useCallback, useEffect, useRef, useState } from 'react'
import { spinMs, stopMs } from '../../src/raffles'
import { pad } from './shared'

function phase(draw, elapsed) {
  if (!draw) return null
  const step = spinMs + stopMs
  const index = Math.min(draw.winners.length - 1, Math.floor(elapsed / step))
  const progress = elapsed - step * index
  const scrolling = progress < spinMs
  const spinning = scrolling || index + 1 < draw.winners.length
  const remaining = (scrolling ? spinMs : step) - progress
  return { ...draw, index, progress, scrolling, spinning, remaining }
}

export function useRaffle(initialRaffle) {
  const [data, setData] = useState(() => {
    const { raffle, registration = null, now } = initialRaffle || {}
    const elapsed = raffle ? Math.max(0, now - raffle.spunAt) : 0
    return { raffle: phase(raffle, elapsed), catalog: [], registration, start: Date.now() - elapsed }
  })
  const receiveRaffle = useCallback(
    ({ raffle, registration, catalog, now, mailReady, usage }) => {
      const elapsed = raffle ? Math.max(0, now - raffle.spunAt) : 0
      const start = Date.now() - elapsed
      setData((prev) => {
        // New sign-ups or catalog edits must not restart the moving strip.
        const same =
          raffle &&
          prev.live &&
          prev.raffle?.id === raffle.id &&
          prev.raffle.spunAt === raffle.spunAt
        return {
          catalog: catalog || [],
          mailReady,
          usage,
          registration,
          live: true,
          start: same ? prev.start : start,
          raffle: same ? prev.raffle : phase(raffle, elapsed),
        }
      })
    },
    [],
  )
  const { raffle, start } = data
  useEffect(() => {
    if (!raffle?.spinning) return
    const timer = setTimeout(() => {
      const next = phase(raffle, Math.max(0, Date.now() - start))
      setData((prev) => (prev.raffle === raffle ? { ...prev, raffle: next } : prev))
    }, raffle.remaining)
    return () => clearTimeout(timer)
  }, [raffle, start])
  return { ...data, receiveRaffle }
}

export function usePublicRaffle(initialRaffle, enabled = true) {
  const [brands, setBrands] = useState(initialRaffle?.brands ?? null)
  const { raffle, registration, receiveRaffle } = useRaffle(initialRaffle)
  const [status, setStatus] = useState(initialRaffle ? '' : 'Conectando al sorteo…')
  useEffect(() => {
    if (!enabled) return
    let socket,
      lastSeen,
      retry,
      delay = 500
    function connect() {
      socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/sorteos/live')
      lastSeen = Date.now()
      socket.onmessage = (event) => {
        lastSeen = Date.now()
        if (event.data === 'pong') return
        const packet = JSON.parse(event.data)
        if (packet.type === 'sponsors') return setBrands(packet.brands)
        receiveRaffle(packet)
        setStatus('')
        delay = 500
      }
      socket.onclose = () => {
        setStatus('Reconectando al sorteo…')
        retry = setTimeout(connect, delay)
        delay = Math.min(12000, delay * 2)
      }
    }
    connect()
    const heartbeat = setInterval(() => {
      if (Date.now() - lastSeen > 55000) socket.close()
      else if (socket.readyState === WebSocket.OPEN) socket.send('ping')
    }, 20000)
    return () => {
      clearTimeout(retry)
      clearInterval(heartbeat)
      socket.onclose = socket.onmessage = null
      socket.close()
    }
  }, [enabled, receiveRaffle])
  return { raffle, registration, status, brands }
}

export function RaffleStatus({ raffle }) {
  if (raffle.scrolling)
    return 'Eligiendo ganador ' + (raffle.index + 1) + ' de ' + raffle.winnerCount
  if (raffle.spinning) return 'Ganador ' + (raffle.index + 1) + ' de ' + raffle.winnerCount
  return raffle.winnerCount === 1
    ? '¡Tenemos ganador!'
    : '¡Tenemos ' + raffle.winnerCount + ' ganadores!'
}

export function RaffleCount({ count }) {
  return (
    <span className="raffleCount">
      {count} {count === 1 ? 'participante' : 'participantes'}
    </span>
  )
}

export function Winners({ raffle }) {
  const shown = raffle.winners.slice(0, raffle.index + (raffle.scrolling ? 0 : 1))
  const list = useRef(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [shown.length])
  if (!shown.length) return null
  return (
    <ol ref={list} className="winList" aria-label="Ganadores" aria-live="polite">
      {shown.map(({ number }) => (
        <li key={number}>
          <b>N.º {pad(number)}</b>
        </li>
      ))}
    </ol>
  )
}

// The server has already saved the result. The moving strip cycles through
// registered numbers and ends with the selected one in the centre window.
export function Reel({ raffle, confetti }) {
  const { tickets, winners, index, scrolling, progress, spunAt } = raffle
  const winner = winners[index]
  const previous = index ? winners[index - 1].number : 1
  const travel = 39
  const row = (i) => {
    const offset = i - 2
    const number = offset < travel / 2 ? previous + offset : winner.number + offset - travel
    return tickets[(((number - 1) % tickets.length) + tickets.length) % tickets.length]
  }
  useEffect(() => {
    // Fire on the actual stop, including intermediate winners.
    if (!scrolling && progress < spinMs + 500) confetti?.current?.(spunAt + index)
  }, [scrolling, index, progress, spunAt, confetti])
  return (
    <div className="reel" aria-hidden="true">
      <div className={'reelWindow' + (scrolling ? ' rolling' : ' stopped')}>
        <div
          key={spunAt + '-' + index}
          className="reelStrip"
          style={{
            '--travel': travel,
            '--duration': spinMs + 'ms',
            '--elapsed': -Math.min(progress, spinMs) + 'ms',
          }}
        >
          {Array.from({ length: travel + 5 }, (_, i) => {
            const ticket = row(i)
            return (
              <div key={i} className="reelTicket">
                <span>N.º {pad(ticket.number)}</span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="reelMarker" />
    </div>
  )
}

export function RaffleStage({ room: { raffle, confetti } }) {
  return (
    <div id="slide" className="raffleSlide">
      <div className="slideHead">
        <div className="logo">ElFrontend</div>
        <span>{!!raffle.preview && <b className="previewMark">Ensayo</b>} Sorteo en vivo</span>
      </div>
      <div className="raffleCopy" aria-live="polite">
        <div>
          <RaffleStatus raffle={raffle} />
        </div>
        <h1 className={raffle.title.length > 36 ? 'longPrize' : undefined}>{raffle.title}</h1>
        <RaffleCount count={raffle.count} />
        <Winners raffle={raffle} />
      </div>
      <Reel raffle={raffle} confetti={confetti} />
      <div className="slideFoot">encuentro.elfrontend.com/sorteos</div>
    </div>
  )
}
