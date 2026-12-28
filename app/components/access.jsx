import { YouTube } from './youtube'
import { TourButton } from './tour'
import { useState } from 'react'
import { bioLimit, participantNameLimit } from '../../src/state'
import { maxInvites, parseList, validateRecipients } from '../../src/recipients'
import { Avatar } from './avatar'
import { Icon } from './shared'
import { Sponsors } from './sponsors'
import { RaffleStatus, usePublicRaffle } from './raffle'

function LobbyRaffle({ raffle, registration }) {
  return (
    <a href="/sorteos" className="lobbyRaffle">
      <span className="raffleSummary">
        <strong>{raffle?.title || 'Sorteos del encuentro'}</strong>
        <span aria-live="polite">
          {raffle ? (
            <RaffleStatus raffle={raffle} />
          ) : registration?.open ? (
            'Inscripción abierta'
          ) : registration ? (
            'Inscripción cerrada'
          ) : (
            'Consulta la inscripción'
          )}
        </span>
      </span>
      <span className="raffleAction">
        {raffle ? 'Ver sorteo' : registration?.open ? 'Participar' : 'Ver sorteos'}{' '}
        <Icon name="right" />
      </span>
    </a>
  )
}

export function BioField({ initial = '' }) {
  const [text, setText] = useState(initial)
  return (
    <div className="bioField">
      <div className="spread">
        <label htmlFor="bio">
          Tu biografía <small>(opcional)</small>
        </label>
        <small className="mono">
          {text.length}/{bioLimit}
        </small>
      </div>
      <textarea
        id="bio"
        name="bio"
        rows={3}
        maxLength={bioLimit}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-describedby="bioHint"
        placeholder="Soy dev de La Habana. Me gusta Rust y estoy aprendiendo a crear videojuegos."
      />
      <small id="bioHint">La verán los participantes y los invitados de la sala.</small>
    </div>
  )
}

export function Lobby({ room, screen, open, publicRaffle }) {
  const { invitation, status, ready } = room
  const publicLobby = !screen && !room.spectator
  const publicInfo = usePublicRaffle(publicRaffle, publicLobby)
  const [checked, setChecked] = useState(false)
  return (
    <div className={publicLobby ? 'lobby publicLobby' : 'lobby'}>
      <header>
        <div className="brand">ElFrontend</div>
        {!screen && (
          <div className="flex">
            <TourButton open={open} />
            <YouTube />
            {!room.spectator && (
              <button
                className="ghost"
                id="login"
                aria-label="Moderar"
                title="Moderar"
                onClick={() => open('auth')}
              >
                <Icon name="mic" />
                <span>Moderar</span>
              </button>
            )}
          </div>
        )}
      </header>
      <main>
        <div className="lobbyText">
          <div className="lobbyDate">
            <span>29 de diciembre de 2026</span>
            {!screen && !room.spectator && (
              <a className="officialScheduleLink" href="/horario/oficial">Horario oficial</a>
            )}
          </div>
          <h1>
            Encuentro de
            <br />
            desarrolladores
            <br />
            <b>cubanos</b>
          </h1>
          {status || invitation?.loading ? (
            <p role="status">{status || 'Comprobando tu invitación…'}</p>
          ) : invitation?.error ? (
            <p role="alert">{invitation.error}</p>
          ) : room.spectator ? (
            <p>
              Abre el enlace de visitante para seguir la presentación y votar.
            </p>
          ) : screen ? (
            <p>
              Para abrir la captura, usa el enlace privado de «Pantalla limpia» de la sala de
              control.
            </p>
          ) : invitation ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (checked) ready(new FormData(e.currentTarget).get('bio'))
              }}
            >
              <div className="flex">
                <Avatar code={invitation.avatar} />
                <p>
                  ¡Hola, <b>{invitation.name}</b>!<br />
                  Así te verán en la sala.
                </p>
              </div>
              <BioField initial={invitation.bio} />
              <label>
                <input
                  id="ready"
                  type="checkbox"
                  required
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />
                Estoy listo
              </label>
              <button id="join" className="primary" disabled={!checked}>
                Entrar a la sala <Icon name="right" />
              </button>
            </form>
          ) : (
            <>
              <div className="lobbyGiveaways">
                <LobbyRaffle {...publicInfo} />
                <a className="prizesLink" href="/premios">
                  Ver premios
                </a>
              </div>
              <h2>Acceso por invitación</h2>
              <p>Abre el enlace personal que te enviamos por correo para unirte a la sala.</p>
            </>
          )}
        </div>
      </main>
      <Sponsors brands={publicInfo.brands} />
    </div>
  )
}

function LinkRow({ item, id, screen, spectator }) {
  const [copied, setCopied] = useState(false)
  const url =
    location.origin +
    (screen ? '/screen#pantalla=' : spectator ? '/invitado#invitado=' : '/#invitacion=') +
    item.ticket
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      document.getElementById(id).select()
    }
  }
  return (
    <div className="linkRow">
      <label htmlFor={id}>
        {screen
          ? 'Pantalla limpia'
          : spectator
            ? 'Enlace de visitante'
            : item.email + (item.sent ? ' · Enviada' : ' · Pendiente')}
      </label>
      <div className="flex">
        <input id={id} value={url} readOnly onFocus={(e) => e.target.select()} />
        <button onClick={copy}>{copied ? 'Copiado' : 'Copiar'}</button>
      </div>
      {(screen || spectator) && (
        <a className="primary openScreen" href={url} target="_blank" rel="noreferrer">
          {spectator ? 'Abrir como visitante' : 'Abrir pantalla limpia'}{' '}
          <Icon name="window" />
        </a>
      )}
    </div>
  )
}

export function CreateLink({ room, screen, close }) {
  const { link, send, setLink, status } = room
  const [tab, setTab] = useState(0)
  const bulk = tab === 1
  const spectator = tab === 2
  const readOnly = screen || spectator
  const [text, setText] = useState('')
  const [batch, setBatch] = useState(null)
  const list = bulk && parseList(text)
  const disabled = !!status || !!link?.pending

  function dispatch(people, id) {
    setLink({ ...link, pending: true, error: null })
    send(screen ? 'screenLink' : spectator ? 'spectatorLink' : 'invite', { people, batch: id })
  }
  function submit(event) {
    event.preventDefault()
    if (readOnly) return dispatch()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const { people, errors } = list || validateRecipients([fields])
    if (errors.length) return setLink({ error: errors[0] })
    const id = crypto.randomUUID()
    setBatch({ id, people })
    dispatch(people, id)
  }
  async function upload(e) {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 65536) {
      setText('')
      return setLink({ error: 'El archivo debe pesar menos de 64 KB.' })
    }
    setText(await file.text())
    setLink(null)
  }
  if (link?.ticket || link?.items) {
    const pending = batch?.people.filter(
      (person) => !link.items.some((item) => item.email === person.email && item.sent),
    )
    return (
      <div className="linkResult">
        <div role="status">
          {spectator ? (
            <p>Comparte el enlace con quienes quieran seguir la presentación y votar.</p>
          ) : screen ? (
            <p>Usa este enlace privado de solo lectura en OBS o Flive.</p>
          ) : (
            <p>
              {link.items.length - pending.length} de {link.items.length} invitaciones
              enviadas.
            </p>
          )}
          {link.error && <p role="alert">{link.error}</p>}
          <small>
            {spectator
              ? 'Válido durante 30 días.'
              : 'Los enlaces son personales y válidos durante 30 días.'}
          </small>
        </div>
        <div className="linkRows">
          {(readOnly ? [link] : link.items).map((item, i) => (
            <LinkRow
              item={item}
              screen={screen}
              spectator={spectator}
              key={item.ticket}
              id={i ? 'personalLink' + i : 'personalLink'}
            />
          ))}
        </div>
        {!!pending?.length && (
          <button disabled={disabled} onClick={() => dispatch(pending, batch.id)}>
            {link.pending ? 'Enviando…' : 'Reintentar pendientes (' + pending.length + ')'}
          </button>
        )}
        {!readOnly && (
          <div className="flex">
            <button disabled={disabled} className="fill" onClick={close}>
              Cerrar
            </button>
            <button
              disabled={disabled}
              className="primary fill"
              onClick={() => {
                setLink(null)
                setBatch(null)
                setText('')
              }}
            >
              Invitar a más personas
            </button>
          </div>
        )}
      </div>
    )
  }
  return (
    <>
      {!screen && (
        <div className="inviteTabs">
          {['Una persona', 'En lote', 'Visitantes'].map((label, i) => (
            <button
              key={label}
              disabled={disabled}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i)
                setLink(null)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <form id={screen ? 'screenLink' : 'invite'} onSubmit={submit}>
        {spectator ? (
          <p>
            Quien tenga el enlace podrá seguir la presentación y votar en la Tier List y las
            preguntas rápidas. Sus votos se cuentan aparte.
          </p>
        ) : screen ? (
          <p>
            Genera un enlace privado para la captura sin controles. No lo compartas con el
            público.
          </p>
        ) : bulk ? (
          <>
            <label htmlFor="peopleList">Nombre y correo · hasta {maxInvites} personas</label>
            <textarea
              id="peopleList"
              value={text}
              maxLength={48000}
              rows="5"
              required
              placeholder={'Ana Pérez, ana@ejemplo.com\nLuis Díaz, luis@ejemplo.com'}
              onChange={(e) => {
                setText(e.target.value)
                setLink(null)
              }}
            />
            <label className="csv">
              Cargar CSV o TSV{' '}
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                disabled={disabled}
                onChange={upload}
              />
            </label>
            {text && (
              <div className="reviewList">
                {list.errors.map((error) => (
                  <div key={error} role="alert">
                    {error}
                  </div>
                ))}
                {list.people.map(({ name, email }) => (
                  <div key={email}>
                    <b>{name}</b> · {email}
                  </div>
                ))}
              </div>
            )}
            <small>Cada persona recibirá un correo individual con su propio enlace.</small>
          </>
        ) : (
          <>
            <label htmlFor="inviteName">Nombre en la sala</label>
            <input
              id="inviteName"
              name="name"
              maxLength={participantNameLimit}
              required
              autoComplete="off"
            />
            <label htmlFor="inviteEmail">Correo electrónico</label>
            <input
              id="inviteEmail"
              type="email"
              name="email"
              maxLength={254}
              required
              autoComplete="off"
            />
            <small>Este nombre identificará a la persona durante el encuentro.</small>
          </>
        )}
        {link?.error && <div role="alert">{link.error}</div>}
        <button className="primary" disabled={disabled || (bulk && list.errors.length > 0)}>
          {link?.pending
            ? 'Creando enlaces…'
            : spectator
              ? 'Crear enlace de visitante'
              : screen
                ? 'Crear enlace de captura'
                : bulk
                  ? 'Enviar invitaciones (' + list.people.length + ')'
                  : 'Enviar invitación'}
        </button>
      </form>
    </>
  )
}

export function ResendLinks({ room, speakers, close }) {
  const { link, send, setLink, status } = room
  const [emails, setEmails] = useState(() =>
    Object.fromEntries(speakers.map(({ id, email }) => [id, email ?? ''])),
  )
  const [batch, setBatch] = useState(null)
  const disabled = !!status || !!link?.pending
  const people = speakers.map(({ id }) => ({ id, email: emails[id].trim().toLowerCase() }))

  function dispatch(recipients, id) {
    setLink({ ...link, pending: true, error: null })
    send('resend', { people: recipients, batch: id })
  }
  function submit(event) {
    event.preventDefault()
    // Repeating the same request after a lost connection must not send it twice.
    const signature = JSON.stringify(people)
    const id = batch?.signature === signature ? batch.id : crypto.randomUUID()
    setBatch({ id, signature })
    dispatch(people, id)
  }

  if (link?.items) {
    const pending = people.filter(
      ({ email }) => !link.items.some((item) => item.email === email && item.sent),
    )
    return (
      <div className="linkResult">
        <div role="status">
          <p>{people.length - pending.length} de {people.length} correos aceptados por Resend.</p>
          {link.error && <p role="alert">{link.error}</p>}
          <small>Si a alguien no le llega, copia su enlace y envíaselo por otra vía.</small>
        </div>
        <div className="linkRows">
          {link.items.map((item, i) => (
            <LinkRow item={item} key={item.ticket} id={'resentLink' + i} />
          ))}
        </div>
        {pending.length > 0 && (
          <button disabled={disabled} onClick={() => dispatch(pending, batch.id)}>
            {link.pending ? 'Enviando…' : `Reintentar pendientes (${pending.length})`}
          </button>
        )}
        <button className="primary" disabled={disabled} onClick={close}>Cerrar</button>
      </div>
    )
  }
  return (
    <form id="resend" className="linkResult" onSubmit={submit}>
      <p>Cada persona recibirá un enlace nuevo. Si cambias su correo, los enlaces anteriores dejarán de funcionar.</p>
      <div className="linkRows">
        {speakers.map(({ id, name }) => (
          <div className="linkRow" key={id}>
            <label htmlFor={'resend-' + id}>{name}</label>
            <input
              id={'resend-' + id}
              type="email"
              required
              maxLength={254}
              autoComplete="off"
              placeholder="Escribe su correo"
              disabled={disabled}
              value={emails[id]}
              onChange={(event) => setEmails({ ...emails, [id]: event.target.value })}
            />
          </div>
        ))}
      </div>
      {link?.error && <p role="alert">{link.error}</p>}
      <button className="primary" disabled={disabled}>
        {link?.pending ? 'Enviando…' : `Reenviar enlace (${speakers.length})`}
      </button>
    </form>
  )
}
