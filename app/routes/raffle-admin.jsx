import { useRoom } from '../use-room'
import { RaffleManager } from '../components/raffle-controls'
import './raffle-admin.css'

export function loader({ context }) {
  if (!context.adminAllowed) throw new Response(null, { status: 403 })
  return null
}

export default function RaffleAdmin() {
  const room = useRoom(false, false, true)
  const authorized = room.admitted && room.host
  return (
    <div className="drawAdmin">
      <header>
        <a className="brand" href="/">
          ElFrontend
        </a>
        {authorized && (
          <button className="ghost" onClick={() => room.authenticate('')}>
            Salir
          </button>
        )}
      </header>
      <main>
        {authorized ? (
          <>
            <div className="spread">
              <h1>Sorteos</h1>
              <b>{room.state.preview ? 'Modo ensayo' : 'En directo'}</b>
            </div>
            <RaffleManager room={room} />
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              room.authenticate(new FormData(event.currentTarget).get('key'))
            }}
          >
            <h1>Gestionar sorteos</h1>
            <label htmlFor="key">Clave de moderación</label>
            <input
              type="password"
              id="key"
              name="key"
              autoComplete="current-password"
              required
            />
            <button className="primary" disabled={!!room.status}>
              Entrar
            </button>
          </form>
        )}
        {room.status && <p role="status">{room.status}</p>}
        {room.message && <p role="alert">{room.message}</p>}
      </main>
    </div>
  )
}
