import { useEffect, useState } from 'react'
import {
  choices,
  clock,
  fromLocal,
  havana,
  localTime,
  validMinute,
  zoneOffset,
} from '../../src/schedule'
import { Clock, pollRequest, SchedulePage } from '../components/schedule'
import { Icon } from '../components/shared'

const receipt = 'horario-29-dic-2026'

function zoneLabel(zone) {
  return zone === havana ? 'La Habana' : zone.split('/').at(-1).replaceAll('_', ' ')
}

function ZonePicker({ zone, onChange, offset, busy }) {
  const [editing, setEditing] = useState(false)
  const minutes = offset - 240
  const utc =
    'UTC' +
    (minutes < 0 ? '−' : '+') +
    Math.floor(Math.abs(minutes) / 60) +
    (minutes % 60 ? ':' + Math.abs(minutes % 60) : '')
  const zones = editing
    ? Array.from(
        new Set([zone, havana, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])]),
      ).sort()
    : []
  return (
    <div className="pollZone">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9.5" />
        <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
        <path d="M2 12h20" />
      </svg>
      {editing ? (
        <select
          aria-label="Zona horaria"
          disabled={busy}
          autoFocus
          value={zone}
          onChange={(e) => {
            onChange(e.target.value)
            setEditing(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false)
          }}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z === havana ? 'América / La Habana' : z.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      ) : (
        <span>
          Tu hora en <strong>{zoneLabel(zone)}</strong> ({utc})
        </span>
      )}
      <button type="button" disabled={busy} onClick={() => setEditing(!editing)}>
        {editing ? 'Listo' : 'Cambiar'}
      </button>
    </div>
  )
}

function TimeLabel({ minute, offset }) {
  const { time, label } = localTime(minute, offset)
  return (
    <>
      <Clock minute={time} />
      <strong>{label}</strong>
      {offset !== 0 && <span className="cubaTime">{clock(minute)} en Cuba</span>}
    </>
  )
}

function Ballot({ zone, setZone, offset, onDone }) {
  const [option, setOption] = useState(null)
  const [other, setOther] = useState('')
  const [email, setEmail] = useState('')
  const [challenge, setChallenge] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const minute = option === 'other' ? fromLocal(other, offset) : option

  async function submit(e) {
    e.preventDefault()
    if (busy || !validMinute(minute)) return
    const code = new FormData(e.currentTarget).get('code')
    setBusy(true)
    setError('')
    const result = await pollRequest({
      action: challenge ? 'vote' : 'code',
      minute,
      email,
      challenge,
      code,
    })
    setBusy(false)
    if (result.error) return setError(result.error)
    if (result.challenge) return setChallenge(result.challenge)
    if (validMinute(result.minute)) {
      try {
        localStorage.setItem(receipt, JSON.stringify({ minute: result.minute, zone }))
      } catch {
        /* Private browsing */
      }
      onDone(result)
    }
  }

  return (
    <form onSubmit={submit} aria-busy={busy}>
      {challenge ? (
        <>
          <h2>Confirma tu voto</h2>
          <p>Tu elección en {zoneLabel(zone)}</p>
          <div className="chosenTime">
            <TimeLabel minute={minute} offset={offset} />
          </div>
          <p>
            Enviamos un código a <strong>{email}</strong>. Caduca en 10 minutos. Si no lo ves,
            revisa el correo no deseado.
          </p>
          <label htmlFor="pollCode">Código de 6 dígitos</label>
          <input
            id="pollCode"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
          />
          <button disabled={busy} className="primary">
            {busy ? 'Confirmando…' : 'Confirmar voto'}
          </button>
          <button
            disabled={busy}
            className="ghost"
            type="button"
            onClick={() => {
              setChallenge('')
              setError('')
            }}
          >
            Volver o pedir otro código
          </button>
        </>
      ) : (
        <>
          <ZonePicker
            busy={busy}
            zone={zone}
            offset={offset}
            onChange={(value) => {
              setZone(value)
              setOther('')
              setOption(null)
              setError('')
            }}
          />
          <fieldset disabled={busy}>
            <legend>Elige un horario</legend>
            {[...choices, 'other'].map((value) => (
              <label key={value} className="pollOption">
                <input
                  type="radio"
                  name="slot"
                  value={value}
                  checked={option === value}
                  onChange={() => {
                    setOption(value)
                    setError('')
                  }}
                  required
                />
                {value === 'other' ? (
                  <>
                    <Clock />
                    <strong>Otro horario</strong>
                  </>
                ) : (
                  <TimeLabel minute={value} offset={offset} />
                )}
              </label>
            ))}
            {option === 'other' && (
              <div className="otherTime">
                <label htmlFor="pollTime">¿A qué hora en {zoneLabel(zone)}?</label>
                <input
                  type="time"
                  id="pollTime"
                  required
                  autoFocus
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                />
                <small aria-live="polite">
                  {validMinute(minute)
                    ? localTime(minute, offset).day +
                      ' dic en ' +
                      zoneLabel(zone) +
                      ' · ' +
                      clock(minute) +
                      ' del 29 en Cuba'
                    : 'Elige tu hora local para el 29 de diciembre en Cuba.'}
                </small>
              </div>
            )}
          </fieldset>
          <label htmlFor="pollEmail">Tu correo electrónico</label>
          <input
            id="pollEmail"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            disabled={busy}
            required
          />
          <button className="primary" disabled={busy || !validMinute(minute)}>
            {busy ? 'Enviando…' : 'Recibir código'} <Icon name="right" />
          </button>
          <small>
            Un voto por correo verificado. Puedes pedir hasta dos códigos en 24 horas. Al
            confirmar, tu elección será definitiva.
          </small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

export default function Schedule() {
  const [zone, setZone] = useState('')
  const [result, setResult] = useState(null)
  useEffect(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    setZone(detected === 'Cuba' || !detected ? havana : detected)
    try {
      const saved = JSON.parse(localStorage.getItem(receipt))
      if (validMinute(saved?.minute)) {
        setResult({ minute: saved.minute, duplicate: true })
        if (typeof saved.zone === 'string' && Number.isFinite(zoneOffset(saved.zone)))
          setZone(saved.zone)
      }
    } catch {
      /* The database enforces uniqueness even without local storage. */
    }
  }, [])
  const offset = zone ? zoneOffset(zone) : 0
  return (
    <SchedulePage>
      <p><a className="prizesLink" href="/horario/oficial">Consultar el horario oficial</a></p>
      {!zone ? (
        <p role="status">Calculando tu hora local…</p>
      ) : result ? (
        <div className="pollReceipt" role="status">
          <h2>{result.duplicate ? 'Ya registramos tu voto' : '¡Gracias por votar!'}</h2>
          <p>Tu elección en {zoneLabel(zone)}</p>
          <div className="chosenTime">
            <TimeLabel minute={result.minute} offset={offset} />
          </div>
          <p>
            Este es el horario que elegiste en la encuesta.
          </p>
          <button
            className="ghost"
            onClick={() => {
              try {
                localStorage.removeItem(receipt)
              } catch {}
              setResult(null)
            }}
          >
            Usar otro correo
          </button>
        </div>
      ) : (
        <Ballot zone={zone} setZone={setZone} offset={offset} onDone={setResult} />
      )}
    </SchedulePage>
  )
}
