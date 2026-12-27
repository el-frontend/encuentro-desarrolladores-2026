import { SponsorControls } from './sponsors'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Icon, pad } from './shared'
import { RaffleCount, RaffleStatus, Reel, Winners } from './raffle'

function Share({ room }) {
  const url = location.origin + '/sorteos'
  const [copied, setCopied] = useState(false)
  return (
    <div className="shareRaffle">
      <a href="/sorteos" target="_blank" rel="noopener">
        {url}
      </a>
      <button
        className="ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
          } catch {
            room.notice('Selecciona y copia el enlace del sorteo.')
          }
        }}
      >
        {copied ? 'Copiado' : 'Copiar enlace'}
      </button>
    </div>
  )
}

const places = (n) => (n === 1 ? '1 ganador' : n + ' ganadores')

function Contacts({ item }) {
  if (!item?.winners.length) return null
  return (
    <details>
      <summary>Ver correos de ganadores</summary>
      {item.winners.map(({ number, contact }) => (
        <div key={number}>
          N.º {pad(number)} · {contact}
        </div>
      ))}
    </details>
  )
}

export function RaffleManager({ room, suggested }) {
  const { raffle, catalog, registration, round, status, manage, raffleError, state, usage } =
    room
  const [pending, setPending] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const drafts = catalog.filter((item) => item.status === 'draft')
  const history = catalog.filter((item) => item.status === 'finished')
  const preview = !!state.preview
  useEffect(() => {
    if (!pending) return
    if (raffleError || status) return setPending(false)
    if (room.raffleAck !== pending.requestId) return
    setPending(false)
    if (pending.action === 'launch') setConfirming(null)
    if (pending.action === 'create' || pending.action === 'edit') setEditing(null)
  }, [pending, room.raffleAck, raffleError, status])
  useEffect(() => {
    setConfirming(null)
  }, [preview])
  const busy = !!(pending || status || !registration)
  const loaded = !!registration
  useEffect(() => {
    if (loaded && suggested) document.getElementById('draw-' + suggested)?.scrollIntoView({ block: 'nearest' })
  }, [loaded, suggested])
  function send(action, fields) {
    const requestId = crypto.randomUUID()
    setPending({ action, requestId })
    manage(action, { ...fields, requestId })
  }
  function save(event) {
    event.preventDefault()
    const { title, description, winnerCount } = Object.fromEntries(
      new FormData(event.currentTarget),
    )
    send(editing?.id ? 'edit' : 'create', {
      id: editing?.id,
      version: editing?.version,
      title: title.trim(),
      description: description.trim().replace(/\s+/g, ' '),
      winnerCount: Number(winnerCount),
    })
  }
  if (!registration) return <p>Consultando los sorteos…</p>
  return (
    <div className="raffleManager">
      <section className="poolControls">
        <Link to="/dashboard?seccion=inscritos">Ver lista de inscritos</Link>
        <div className="spread">
          <div>
            <b>{registration.open ? 'Inscripción abierta' : 'Inscripción cerrada'}</b>
            <div>
              <RaffleCount count={registration.count} />
            </div>
          </div>
          <button
            className="ghost"
            disabled={busy || (!registration.open && !room.mailReady)}
            onClick={() => send('registration', { open: !registration.open })}
          >
            {registration.open ? 'Cerrar inscripción' : 'Abrir inscripción'}
          </button>
        </div>
        <small>
          Una sola lista para todos los premios. {usage?.used} de {usage?.limit} envíos
          solicitados en las últimas 24 horas.
        </small>
        {room.mailReady === false && <p role="alert">Falta configurar el envío de códigos.</p>}
        <Share room={room} />
        {preview && (
          <p className="practiceNote">
            La inscripción es real y se conserva al salir del ensayo. Para lanzar premios
            definitivos, pulsa «Empezar encuentro» en la sala de control.
          </p>
        )}
        <SponsorControls room={room} />
      </section>
      <section className="drawList">
        {raffle && (
          <div className="activeDraw">
            <Reel raffle={raffle} />
            <RafflePanel room={room} showContacts />
          </div>
        )}
        {round && <p>Podrás lanzar el sorteo cuando termine la ronda de preguntas.</p>}
        <div className="spread">
          <h3>Pendientes ({drafts.length})</h3>
          {!editing && (
            <button
              className="primary"
              onClick={() => {
                setEditing({})
                setConfirming(null)
              }}
            >
              Nuevo sorteo
            </button>
          )}
        </div>
        {editing && (
          <form onSubmit={save} key={editing.id || 'new'}>
            <label htmlFor="raffleTitle">Título</label>
            <input
              id="raffleTitle"
              name="title"
              maxLength={64}
              required
              defaultValue={editing.title}
              autoFocus
            />
            <label htmlFor="raffleDescription">Descripción</label>
            <textarea
              id="raffleDescription"
              name="description"
              maxLength={240}
              required
              rows={3}
              placeholder="Qué sorteas y cómo se entrega"
              defaultValue={editing.description}
            />
            <label htmlFor="winnerCount">Cantidad de ganadores</label>
            <input
              id="winnerCount"
              name="winnerCount"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={editing.winnerCount || 1}
            />
            <div className="flex">
              <button className="primary" disabled={busy}>
                {editing.id ? 'Guardar cambios' : 'Crear sorteo'}
              </button>
              <button
                type="button"
                className="ghost"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
        {!drafts.length && !editing && (
          <p>Crea un sorteo con el premio y la cantidad de ganadores.</p>
        )}
        {drafts.map((item) => {
          const missing = item.winnerCount - registration.count
          const confirm = confirming?.id === item.id && confirming.version === item.version
          return (
            <div className={'draft' + (item.id === suggested ? ' suggestedDraw' : '')} id={'draw-' + item.id} key={item.id}>
              <b>{item.title}</b>
              <small>{item.description}</small>
              <small>
                {places(item.winnerCount)}{' '}
                {missing > 0 &&
                  (missing === 1
                    ? ' · Falta una inscripción'
                    : ' · Faltan ' + missing + ' inscripciones')}
              </small>
              {confirm && (
                <p>
                  {preview
                    ? 'Ensayo con la lista actual.'
                    : 'El resultado se guardará y no podrás repetir este sorteo.'}{' '}
                  {places(item.winnerCount)} entre {registration.count}{' '}
                  {registration.count === 1 ? 'participante' : 'participantes'}.
                </p>
              )}
              <div className="flex">
                <button
                  className="primary"
                  disabled={!!(busy || raffle || round || editing || missing > 0)}
                  onClick={() =>
                    confirm
                      ? send('launch', { id: item.id, version: item.version, preview })
                      : setConfirming(item)
                  }
                >
                  {confirm
                    ? preview
                      ? 'Confirmar ensayo'
                      : 'Confirmar lanzamiento'
                    : preview
                      ? 'Ensayar'
                      : 'Lanzar'}
                </button>
                <button
                  className="ghost"
                  disabled={!!(editing || busy)}
                  onClick={() => {
                    setConfirming(null)
                    if (!confirm) setEditing(item)
                  }}
                >
                  {confirm ? 'Cancelar' : 'Editar'}
                </button>
              </div>
            </div>
          )
        })}
        {raffleError && <p role="alert">{raffleError}</p>}
        {history.length > 0 && <h3>Resultados</h3>}
        {history.map((item) => (
          <div className="draft" key={item.id}>
            <b>
              {item.title}
              {item.preview ? ' · Ensayo' : ''}
            </b>
            <small>{item.description}</small>
            <small>
              {places(item.winnerCount)} entre {item.entrants} participantes ·{' '}
              {new Date(item.spunAt).toLocaleString('es')}
            </small>
            <Contacts item={item} />
          </div>
        ))}
      </section>
    </div>
  )
}

export function RafflePanel({ room, showContacts = false }) {
  const { raffle, host, status, catalog, manage, raffleError } = room
  return (
    <section className="panel rafflePanel">
      <h2>{raffle.title}</h2>
      <p>{raffle.description}</p>
      <RaffleCount count={raffle.count} />
      <b aria-live="polite">
        <RaffleStatus raffle={raffle} />
      </b>
      <Winners raffle={raffle} />
      {!host ? (
        <a href="/sorteos" target="_blank" rel="noopener">
          Ir a sorteos <Icon name="right" />
        </a>
      ) : (
        !raffle.spinning && (
          <>
            {showContacts && <Contacts item={catalog.find((item) => item.id === raffle.id)} />}
            <button
              className="primary"
              disabled={!!status}
              onClick={() => manage('finish', { id: raffle.id })}
            >
              Volver a la charla
            </button>
            {raffleError && <p role="alert">{raffleError}</p>}
          </>
        )
      )}
    </section>
  )
}
