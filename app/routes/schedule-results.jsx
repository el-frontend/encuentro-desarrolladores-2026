import { useState } from 'react'
import { SchedulePage, pollRequest } from '../components/schedule'
import { choices, clock } from '../../src/schedule'

export default function ScheduleResults() {
  return <SchedulePage results><ScheduleResultsForm /></SchedulePage>
}

export function ScheduleResultsForm({ moderationKey }) {
  const [key, setKey] = useState('')
  const [data, setData] = useState(null)
  const { rows, delivery } = data || {}
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load(e, paused) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const credential = moderationKey ?? key
    const result = await pollRequest(
      paused === undefined
        ? { action: 'results', key: credential }
        : { action: 'delivery', key: credential, paused },
    )
    if (result.rows) setData(result)
    setError(result.error || '')
    setBusy(false)
  }
  const total = rows?.reduce((n, row) => n + row.votes, 0)
  const other = rows?.filter((row) => !choices.includes(row.minute))
  return (
      <form onSubmit={load}>
        {!rows ? (
          <>
            {!moderationKey && (
              <>
                <h2>Acceso de moderación</h2>
                <label htmlFor="scheduleKey">Clave de moderación</label>
                <input
                  type="password"
                  id="scheduleKey"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </>
            )}
            <button disabled={busy} className="primary">
              Ver resultados
            </button>
          </>
        ) : (
          <>
            <h2 aria-live="polite">
              {total} {total === 1 ? 'voto' : 'votos'}
            </h2>
            <p>Horarios del 29 de diciembre en Cuba (UTC−4)</p>
            {[...choices, 'other'].map((minute) => {
              const count =
                minute === 'other'
                  ? other.reduce((n, row) => n + row.votes, 0)
                  : rows.find((r) => r.minute === minute)?.votes || 0
              return (
                <div key={minute} className="pollBar">
                  <div className="spread">
                    <strong>{minute === 'other' ? 'Otro horario' : clock(minute)}</strong>
                    <span>
                      {count} · {total ? Math.round((count / total) * 100) : 0}%
                    </span>
                  </div>
                  <progress
                    aria-label={minute === 'other' ? 'Otro horario' : clock(minute)}
                    value={count}
                    max={total || 1}
                  />
                </div>
              )
            })}
            {other.length > 0 && (
              <details open>
                <summary>Otros horarios propuestos</summary>
                {other.map((row) => (
                  <p key={row.minute} className="spread">
                    {clock(row.minute)}{' '}
                    <span>
                      {row.votes} {row.votes === 1 ? 'voto' : 'votos'}
                    </span>
                  </p>
                ))}
              </details>
            )}
            <button disabled={busy} className="primary">
              {busy ? 'Actualizando…' : 'Actualizar resultados'}
            </button>
            {delivery && (
              <>
                <small role="status">
                  <strong>
                    {delivery.paused ? 'Envíos en pausa' : 'Códigos de verificación'}
                  </strong>
                  {' · '}
                  {delivery.used} de {delivery.limit} intentos de envío en las últimas 24
                  horas. Los códigos ya enviados siguen siendo válidos hasta que caduquen.
                </small>
                <button
                  type="button"
                  className="ghost"
                  disabled={busy}
                  onClick={(event) => load(event, !delivery.paused)}
                >
                  {delivery.paused ? 'Reanudar envío de códigos' : 'Pausar envío de códigos'}
                </button>
              </>
            )}
            {!moderationKey && <button
              type="button"
              disabled={busy}
              className="ghost"
              onClick={() => {
                setKey('')
                setData(null)
                setError('')
              }}
            >
              Salir
            </button>}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
  )
}
