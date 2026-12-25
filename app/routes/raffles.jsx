import { useCallback, useEffect, useRef, useState } from 'react'
import { Confetti } from '../components/confetti'
import { LiveChat } from '../components/chat'
import {
  Reel,
  Winners,
  RaffleCount,
  RaffleStatus,
  usePublicRaffle,
} from '../components/raffle'
import { Sponsors } from '../components/sponsors'
import { YouTube } from '../components/youtube'
import { Icon, pad } from '../components/shared'
import './raffles.css'

const participationPath = '/sorteos/participar'

async function request(action, data, retry = true) {
  try {
    const signal = AbortSignal.timeout(20000)
    const session = await fetch(participationPath, { signal })
    if (!session.ok) throw new Error('Token request failed')
    const { token } = await session.json()
    const res = await fetch(participationPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Raffle-CSRF': token },
      body: JSON.stringify({ ...data, action }),
      signal,
    })
    const result = await res.json()
    if (result.refreshToken) {
      if (retry) return request(action, data, false)
      throw new Error('Token rejected')
    }
    return result
  } catch {
    return { error: 'No se pudo conectar. Vuelve a intentarlo.' }
  }
}

function Ticket({ entry }) {
  return (
    <div className="ticketArt" aria-hidden="true">
      <div className="ticketFace">
        <div className="ticketIllustration">
          <div className="logo">ElFrontend</div>
          <strong>
            Encuentro de
            <br />
            desarrolladores
            <br />
            cubanos
          </strong>
          <span>La Habana · 29 dic 2026</span>
        </div>
        <div className="stub">
          <span>{entry ? 'N.º ' + pad(entry.number) : 'Sorteos'}</span>
          <div className="barcode" />
        </div>
      </div>
    </div>
  )
}

function Registration({ registration, raffle, entry, onEntry, status }) {
  const [challenge, setChallenge] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [chatOnly, setChatOnly] = useState(false)
  useEffect(() => {
    let active = true
    request('me').then((data) => {
      if (active && data.entry) onEntry(data.entry)
    })
    return () => {
      active = false
    }
  }, [onEntry])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const action = challenge ? 'verify' : 'code'
    const data = await request(chatOnly ? 'chat-' + action : action, { ...challenge, ...fields })
    setBusy(false)
    if (data.error) return setError(data.error)
    if (data.challenge) return setChallenge({ ...fields, challenge: data.challenge })
    setChallenge(null)
    setChatOnly(false)
    onEntry(data.entry)
  }
  if (entry) {
    const won = raffle?.winners
      .slice(0, raffle.index + (raffle.scrolling ? 0 : 1))
      .some((winner) => winner.number === entry.number)
    return (
      <div className="myTicket" role="status">
        <div>
          <b>
            {won
              ? '¡Ganaste!'
              : raffle && entry.number > raffle.count
                ? 'Participas desde el próximo sorteo'
                : '¡Ya estás en los sorteos!'}
          </b>
          <span>{entry.email}</span>
        </div>
        <strong>N.º {pad(entry.number)}</strong>
      </div>
    )
  }
  if (status || !registration) return null
  if (!registration.open && !chatOnly)
    return (
      <button
        className="ghost chatAccess"
        onClick={() => {
          setChallenge(null)
          setError('')
          setChatOnly(true)
        }}
      >
        Ya estoy inscrito. Entrar al chat
      </button>
    )
  return (
    <form key={challenge?.challenge || 'email'} onSubmit={submit}>
      {challenge ? (
        <>
          <label htmlFor="code">Código de 6 dígitos</label>
          <small>Lo enviamos a {challenge.email}. Caduca en 10 minutos.</small>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
          />
          <button className="primary" disabled={busy}>
            {busy ? 'Verificando…' : chatOnly ? 'Verificar y entrar al chat' : 'Verificar y apuntarme'}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => {
              setChallenge(null)
              setError('')
            }}
          >
            Cambiar correo o pedir otro código
          </button>
        </>
      ) : (
        <>
          <label htmlFor="email">Correo electrónico</label>
          <input
            id="email"
            name="email"
            required
            autoComplete="email"
            type="email"
            maxLength={254}
            placeholder="tu@correo.com"
          />
          <button className="primary" disabled={busy}>
            {busy ? 'Enviando…' : 'Recibir código'} <Icon name="right" />
          </button>
          {chatOnly ? (
            <small>Usa el mismo correo con el que te inscribiste al sorteo.</small>
          ) : (
            <small>
              Una inscripción por correo. En pantalla solo se verá tu número.
              Usaremos el correo para verificar tu inscripción y contactarte si ganas.
            </small>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

export function loader({ context }) {
  return context.publicRaffle()
}

export default function Raffles({ loaderData }) {
  const { raffle, registration, status, brands } = usePublicRaffle(loaderData)
  const [entry, setEntry] = useState(null)
  const expireChat = useCallback(() => setEntry(null), [])
  const confetti = useRef(null)
  return (
    <div className="giveaway">
      <header>
        <a href="/" className="brand">
          ElFrontend
        </a>
        <div className="flex">
          <a className="prizesLink" href="/premios">
            Ver premios
          </a>
          <YouTube />
        </div>
      </header>
      <main>
        <div className="prize" aria-live="polite">
          <div className="raffleLabel">
            {raffle ? <RaffleStatus raffle={raffle} /> : '29 de diciembre de 2026'}
          </div>
          <h1>{raffle?.title || 'Sorteos del encuentro'}</h1>
          {raffle ? (
            <>
              <p>{raffle.description}</p>
              <RaffleCount count={raffle.count} />
              <Winners raffle={raffle} />
            </>
          ) : (
            <p>
              Verifica tu correo una sola vez y participa en todos los sorteos del encuentro.
              Puedes ganar en más de uno. También podrás entrar al chat de espectadores.
            </p>
          )}
        </div>
        {raffle ? <Reel raffle={raffle} confetti={confetti} /> : <Ticket entry={entry} />}
        <div className="registration">
          {status ? (
            <p role="status">{status}</p>
          ) : (
            !entry &&
            registration && (
              <div className="registrationState" data-open={registration.open}>
                {registration.open
                  ? raffle
                    ? 'Inscripción para los próximos sorteos'
                    : 'Inscripción abierta'
                  : 'Inscripción cerrada'}
              </div>
            )
          )}
          <Registration {...{ registration, raffle, status, entry }} onEntry={setEntry} />
        </div>
      </main>
      {entry && <LiveChat spectators onExpired={expireChat} />}
      <Sponsors brands={brands} />
      <Confetti receiver={confetti} />
    </div>
  )
}
