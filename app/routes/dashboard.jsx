import { useEffect, useId, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { rafflePlan } from '../../src/raffle-plan'
import { slides } from '../../src/agenda'
import { useRoom } from '../use-room'
import { useModeration } from '../moderation'
import { ContentEditor } from '../components/content-editor'
import { Dialog } from '../components/dialogs'
import { RaffleManager } from '../components/raffle-controls'
import { RaffleReminder } from '../components/raffle-reminder'
import { LiveChat } from '../components/chat'
import { VisitorResults } from '../components/visitor-results'
import { Avatar } from '../components/avatar'
import { Icon, pad } from '../components/shared'
import { ScheduleResultsForm } from './schedule-results'
import './raffle-admin.css'
import './dashboard.css'

const tabs = {
  resumen: 'Resumen',
  sorteos: 'Sorteos',
  inscritos: 'Inscritos',
  ponentes: 'Ponentes',
  contenido: 'Preguntas y Tier Lists',
  directo: 'Directo',
  votos: 'Votos de visitantes',
  horario: 'Encuesta de horario',
}
const when = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })
const statuses = { draft: 'Pendiente', active: 'En curso', finished: 'Realizado' }
const tabPath = (tab) => tab === 'resumen' ? '/dashboard' : '/dashboard?seccion=' + tab

export const meta = () => [{ title: 'Panel de moderación · ElFrontend' }]

export function loader({ context }) {
  if (!context.adminAllowed) throw new Response(null, { status: 403 })
  return null
}

function DrawPlan({ room }) {
  const plan = rafflePlan(room.state, room.catalog)
  return (
    <section className="dashboardCard drawPlan">
      <div className="spread">
        <h2>Plan de sorteos</h2>
        <Link to={tabPath('sorteos')}>Gestionar sorteos</Link>
      </div>
      {plan.length ? (
        <ol>
          {plan.map(({ id, title, minute, status }) => (
            <li key={id}>
              <span className="planMinute">Min {pad(minute)}</span>
              <b>{title}</b>
              <span>{statuses[status]}</span>
            </li>
          ))}
        </ol>
      ) : <p className="note">Crea un sorteo para ver su horario sugerido.</p>}
    </section>
  )
}

function Summary({ room }) {
  const { registration, speakerStats, roster, catalog } = room
  const joined = speakerStats?.joined ?? 0
  return (
    <>
      <div className="dashboardStats">
        <section className="dashboardCard">
          <h2>Inscritos al sorteo</h2>
          <strong>{registration?.count ?? '…'}</strong>
          <span>{registration?.open ? 'Inscripción abierta' : 'Inscripción cerrada'}</span>
          <Link to={tabPath('inscritos')} aria-label="Más detalles de inscripciones">Más detalles</Link>
        </section>
        <section className="dashboardCard">
          <h2>Ponentes invitados</h2>
          <strong>{speakerStats?.invited ?? '…'}</strong>
          <span>{joined} {joined === 1 ? 'ha entrado' : 'han entrado'} · {roster.filter((person) => !person.host).length} en sala</span>
          <Link to={tabPath('ponentes')} aria-label="Más detalles de ponentes">Más detalles</Link>
        </section>
        <section className="dashboardCard">
          <h2>Sorteos pendientes</h2>
          <strong>{catalog.filter((draw) => draw.status === 'draft').length}</strong>
          <span>{catalog.filter((draw) => draw.status === 'finished' && !draw.preview).length} realizados en directo</span>
          <Link to={tabPath('sorteos')}>Gestionar premios</Link>
        </section>
      </div>
      <DrawPlan room={room} />
    </>
  )
}

function SpeakerRow({ row, selected, toggle, disabled, resend }) {
  const [expanded, setExpanded] = useState(false)
  const details = useId()
  return (
    <li className={selected ? 'speakerRow selected' : 'speakerRow'}>
      <button className="speakerPick" aria-pressed={selected} aria-label={'Seleccionar a ' + row.name}
        aria-describedby={details} onClick={toggle}>
        <span className="speakerAvatar">
          {row.avatar == null ? <Icon name="people" /> : <Avatar code={row.avatar} />}
          {selected && <span className="speakerCheck"><Icon name="check" /></span>}
        </span>
        <span>
          <b>{row.name}</b>
          <span id={details}>
            {row.email && <small className="speakerEmail">{row.email}</small>}{' '}
            <small>{row.joined ? 'Entró a la sala' : 'Invitado'}</small>{' '}
            {(!row.email || row.mailError) && (
              <small className="mailProblem">{row.email ? 'Falló el último envío' : 'Falta el correo'}</small>
            )}
          </span>
        </span>
      </button>
      <div className="speakerActions">
        <button className="ghost" disabled={disabled} aria-label={'Reenviar enlace a ' + row.name}
          onClick={() => resend([row])}>
          Reenviar
        </button>
        <button className="ghost square" aria-expanded={expanded} aria-label={'Detalles de ' + row.name}
          onClick={() => setExpanded(!expanded)}>
          <Icon name="down" />
        </button>
      </div>
      {expanded && (
        <dl>
          <dt>Último envío</dt>
          <dd>{!row.attempted ? 'Sin registro' : row.mailError
            ? when.format(row.attempted) + ' · ' + row.mailError
            : when.format(row.attempted) + ' · Aceptado por Resend'}</dd>
          <dt>Último acceso</dt><dd>{row.joined ? when.format(row.joined) : 'Pendiente'}</dd>
          <dt>Invitación válida hasta</dt><dd>{when.format(row.expires)}</dd>
          {row.bio && <><dt>Biografía</dt><dd>{row.bio}</dd></>}
        </dl>
      )}
    </li>
  )
}

function Details({ room: { send, status, dashboardDetails, registration, speakerStats }, section, resend }) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(() => new Set())
  const registrations = section === 'registrations'
  const data = dashboardDetails?.section === section && dashboardDetails.page === page
    ? dashboardDetails : null
  const chosen = registrations ? [] : data?.rows.filter((row) => selected.has(row.id)) ?? []
  const select = (rows) => setSelected(new Set(rows.map((row) => row.id)))
  // The server replaces this summary whenever someone registers, is invited or joins.
  const summary = registrations ? registration : speakerStats
  useEffect(() => {
    if (status) return
    const timer = setTimeout(() => send('dashboardDetails', { section, page }), 150)
    return () => clearTimeout(timer)
  }, [page, section, send, status, summary])

  return (
    <section className="dashboardCard dashboardDetails">
      <div className="spread">
        <h2>{registrations ? 'Inscripciones verificadas' : 'Ponentes invitados'}</h2>
        <button className="ghost" disabled={!!status} onClick={() => send('dashboardDetails', { section, page })}>
          Actualizar
        </button>
      </div>
      {!registrations && data?.rows.length > 0 && (
        <div className="speakerSelection">
          <button className="ghost" onClick={() => select(chosen.length === data.rows.length ? [] : data.rows)}>
            {chosen.length === data.rows.length ? 'Quitar selección' : 'Seleccionar todos'}
          </button>
          <button className="ghost" onClick={() => select(data.rows.filter((row) => !row.joined))}>
            Los que no han entrado
          </button>
          <button className="primary" id="resendButton" disabled={!!status || !chosen.length}
            onClick={() => resend(chosen)}>
            Reenviar enlace ({chosen.length})
          </button>
        </div>
      )}
      {!data ? <p role="status">Consultando la lista…</p> : data.rows.length === 0 ? (
        <p className="note">{registrations ? 'Aún no hay personas inscritas.' : 'Aún no hay invitaciones vigentes.'}</p>
      ) : (
        <ul className="dashboardPeople">
          {data.rows.map((row) => registrations ? (
            <li key={row.number} className="dashboardRegistration">
              <b>N.º {pad(row.number)}</b>
              <span>{row.contact}</span>
            </li>
          ) : (
            <SpeakerRow key={row.id} row={row} disabled={!!status} resend={resend}
              selected={selected.has(row.id)}
              toggle={() => select(selected.has(row.id)
                ? chosen.filter(({ id }) => id !== row.id) : [...chosen, row])} />
          ))}
        </ul>
      )}
      {(page > 1 || data?.more) && (
        <div className="spread dashboardPagination">
          <button className="ghost" disabled={page === 1 || !!status} onClick={() => setPage(page - 1)}>Anterior</button>
          <span>Página {page}</span>
          <button className="ghost" disabled={!data?.more || !!status} onClick={() => setPage(page + 1)}>Siguiente</button>
        </div>
      )}
    </section>
  )
}

function LiveSettings({ room, open }) {
  return (
    <section className="dashboardCard">
      <h2>{slides[room.state.index][1]}</h2>
      <div className="dashboardActions">
        {room.state.preview && <button className="primary" disabled={!!room.status} onClick={() => open('goLive')}>Empezar encuentro</button>}
        <button disabled={!!room.status} onClick={() => room.command('timer')}>
          {room.state.running ? 'Pausar reloj' : 'Arrancar reloj'}
        </button>
        <button disabled={!!room.status} onClick={() => open('youtube')}>Editar enlace de YouTube</button>
        <button disabled={!!room.status} onClick={() => open('screenLink')}>Pantalla limpia para OBS</button>
        <button className="ghost" disabled={!!room.status} onClick={() => open('reset')}>Reiniciar encuentro</button>
      </div>
    </section>
  )
}

export default function Dashboard() {
  const room = useRoom(false, false, true)
  const navigate = useNavigate()
  const { key } = useModeration()
  const [params] = useSearchParams()
  const selected = params.get('seccion')
  const tab = Object.hasOwn(tabs, selected) ? selected : 'resumen'
  const [dialog, setDialog] = useState(null)
  const [speakers, setSpeakers] = useState([])
  const open = (kind) => {
    room.setLink(null)
    setDialog(kind)
  }
  const authorized = room.admitted && room.host

  if (authorized && tab === 'contenido') {
    return (
      <>
        <ContentEditor room={room} initialSection={0} backLabel="Volver al panel"
          back={() => navigate('/dashboard')} />
        {room.chatCredentials && <LiveChat credentials={room.chatCredentials} online={room.count} />}
        <RaffleReminder room={room} />
      </>
    )
  }

  return (
    <div className="dashboard">
      <header className="dashboardHeader">
        <Link to="/" className="brand">ElFrontend</Link>
        {authorized && (
          <div className="flex">
            <Link to="/" className="dashboardRoomLink">Abrir sala</Link>
            <button className="ghost" onClick={() => {
              setDialog(null)
              room.authenticate('')
            }}>Salir</button>
          </div>
        )}
      </header>
      {!authorized ? (
        <main className="dashboardLogin">
          <form className="dashboardCard" onSubmit={(event) => {
            event.preventDefault()
            room.authenticate(new FormData(event.currentTarget).get('key'))
          }}>
            <h1>Panel de moderación</h1>
            <label htmlFor="key">Clave de moderación</label>
            <input id="key" name="key" type="password" autoComplete="current-password" required />
            <button className="primary" disabled={!!room.status}>Entrar</button>
            {room.status && <p role="status">{room.status}</p>}
            {room.message && <p role="alert">{room.message}</p>}
          </form>
        </main>
      ) : (
        <main className="dashboardLayout">
          <nav className="dashboardNav" aria-label="Gestión del encuentro">
            {Object.entries(tabs).map(([id, label]) => (
              <Link key={id} to={tabPath(id)} aria-current={tab === id ? 'page' : undefined}>{label}</Link>
            ))}
          </nav>
          <div className="dashboardBoard">
            <div className="dashboardTitle spread">
              <h1>{tab === 'resumen' ? 'Panel de moderación' : tabs[tab]}</h1>
              <span>{room.state.preview ? 'Modo ensayo' : 'En directo'}</span>
            </div>
            {room.status && <p role="status">{room.status}</p>}
            {room.message && <p role="status">{room.message}</p>}
            {tab === 'resumen' && <Summary room={room} />}
            {tab === 'sorteos' && <div className="drawAdmin"><RaffleManager room={room} suggested={params.get('premio')} /></div>}
            {tab === 'inscritos' && <Details key={tab} section="registrations" room={room} />}
            {tab === 'ponentes' && (
              <>
                <button className="primary dashboardInvite" id="inviteButton" onClick={() => open('invite')}>
                  <Icon name="people" /> Invitar
                </button>
                <Details key={tab} section="speakers" room={room} resend={(rows) => {
                  setSpeakers(rows)
                  open('resend')
                }} />
              </>
            )}
            {tab === 'directo' && <LiveSettings room={room} open={open} />}
            {tab === 'votos' && <section className="dashboardCard"><VisitorResults room={room} /></section>}
            {tab === 'horario' && <section className="dashboardCard"><ScheduleResultsForm moderationKey={key} /></section>}
          </div>
        </main>
      )}
      {authorized && dialog && <Dialog kind={dialog} room={room} speakers={speakers} close={() => setDialog(null)} />}
      {authorized && room.chatCredentials && <LiveChat credentials={room.chatCredentials} online={room.count} />}
      {authorized && <RaffleReminder room={room} />}
    </div>
  )
}
