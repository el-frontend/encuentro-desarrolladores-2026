import { useNavigate } from 'react-router'
import { ContentEditor } from '../components/content-editor'
import { useRoom } from '../use-room'

export function meta() {
  return [{ title: 'Gestionar contenido · ElFrontend' }]
}

export function loader({ context }) {
  if (!context.adminAllowed) throw new Response(null, { status: 403 })
  return null
}

export default function ContentAdmin() {
  const room = useRoom(false, false, true)
  const navigate = useNavigate()
  if (room.admitted && room.host)
    return <ContentEditor room={room} back={() => navigate('/')} />
  return (
    <>
      <header className="contentHeader">
        <a className="brand" href="/">ElFrontend</a>
      </header>
      <main className="contentLogin">
        <form onSubmit={(event) => {
          event.preventDefault()
          room.authenticate(new FormData(event.currentTarget).get('key'))
        }}>
          <h1>Gestionar contenido</h1>
          <label htmlFor="key">Clave de moderación</label>
          <input id="key" name="key" type="password" autoComplete="current-password" required />
          <button className="primary" disabled={!!room.status}>Entrar</button>
        </form>
        {room.status && <p role="status">{room.status}</p>}
        {room.message && <p role="alert">{room.message}</p>}
      </main>
    </>
  )
}
