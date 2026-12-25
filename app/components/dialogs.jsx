import { RaffleManager } from './raffle-controls'
import { participantNameLimit } from '../../src/state'
import { youtubeLink } from '../../src/youtube'
import { Avatar } from './avatar'
import { useEffect, useRef, useState } from 'react'
import { Icon, initials } from './shared'
import { BioField, CreateLink } from './access'
import { TourPlayer } from './tour'
import { VisitorResults } from './visitor-results'

const titles = {
  raffles: 'Sorteos',
  visitorResults: 'Resultados de visitantes',
  tour: '¿Cómo funciona la sala?',
  profile: 'Mi biografía',
  auth: 'Acceso de moderación',
  youtube: 'Directo en YouTube',
  speaker: 'Dar la palabra',
  reset: 'Reiniciar encuentro',
  replay: 'Repetir ronda',
  invite: 'Invitar al encuentro',
  screenLink: 'Pantalla limpia',
  goLive: 'Empezar encuentro',
}

function People({ roster, speak }) {
  const [query, setQuery] = useState('')
  const options = roster
    .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.hand) - Number(a.hand))
  return (
    <>
      <p>Elige a alguien de la sala o escribe el nombre de un invitado externo.</p>
      <form
        id="add"
        onSubmit={(e) => {
          e.preventDefault()
          if (query.trim()) speak(query.trim())
        }}
      >
        <div className="flex">
          <input
            id="search"
            placeholder="Buscar o escribir un nombre"
            aria-label="Nombre"
            maxLength={participantNameLimit}
            autoComplete="off"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button>Dar turno</button>
        </div>
      </form>
      <div id="people">
        {options.map(({ name, host, hand, avatar, tag }, index) => (
          <button
            key={name + index}
            className={hand ? 'requested' : ''}
            data-name={name}
            onClick={() => speak(name, tag)}
          >
            {avatar != null ? (
              <Avatar code={avatar} />
            ) : (
              <span className="avatar">{initials(name)}</span>
            )}
            {name}
            <span className="note">{hand ? 'Pide turno' : host ? 'Moderador' : ''}</span>
          </button>
        ))}
        {!options.length && <p>Sin coincidencias</p>}
      </div>
    </>
  )
}

export function Dialog({ kind, close, room }) {
  const ref = useRef(null)
  useEffect(() => {
    const modal = ref.current
    modal.showModal()
    modal.querySelector('input, textarea')?.focus()
    return () => modal.close()
  }, [])
  function speak(name, tag) {
    room.command('speaker', { name, tag })
    close()
  }
  function submit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    switch (kind) {
      case 'profile':
        room.send('bio', { bio: values.get('bio') })
        break
      case 'youtube': {
        const url = youtubeLink(values.get('url'))
        if (!url) {
          const input = event.currentTarget.elements.url
          input.setCustomValidity('Usa el enlace HTTPS de un directo o vídeo de YouTube.')
          input.reportValidity()
          return
        }
        room.command('youtube', { url })
        break
      }
      case 'auth':
        room.authenticate(values.get('key'))
        break
      case 'reset':
        room.command('reset')
        break
      case 'replay':
        room.command('startRound')
        break
      case 'goLive':
        room.command('goLive')
        break
    }
    close()
  }
  return (
    <dialog
      id="modal"
      className={kind === 'tour' ? 'tourDialog' : kind === 'visitorResults' ? 'visitorResultsDialog' : undefined}
      aria-labelledby="modalTitle"
      ref={ref}
      onCancel={(e) => (room.link?.pending ? e.preventDefault() : close())}
    >
      <div className="spread">
        <h3 id="modalTitle">{titles[kind]}</h3>
        <button
          className="ghost square"
          id="close"
          aria-label="Cerrar"
          onClick={close}
          disabled={!!room.link?.pending}
        >
          <Icon name="close" />
        </button>
      </div>
      <div id="dialogBody">
        {kind === 'raffles' ? (
          <RaffleManager room={room} close={close} />
        ) : kind === 'visitorResults' && room.host ? (
          <VisitorResults room={room} />
        ) : kind === 'tour' ? (
          <TourPlayer autoPlay />
        ) : kind === 'invite' || kind === 'screenLink' ? (
          <CreateLink room={room} screen={kind === 'screenLink'} close={close} />
        ) : kind === 'speaker' ? (
          <People roster={room.roster} speak={speak} />
        ) : (
          <form
            id={
              kind === 'reset'
                ? 'resetForm'
                : kind === 'goLive'
                  ? 'liveForm'
                  : kind
            }
            onSubmit={submit}
          >
            {kind === 'profile' && (
              <>
                <BioField initial={room.bio} />
                <button className="primary" disabled={!!room.status}>
                  Guardar biografía
                </button>
              </>
            )}
            {kind === 'youtube' && (
              <>
                <label htmlFor="streamUrl">Enlace del directo</label>
                <input
                  id="streamUrl"
                  type="url"
                  name="url"
                  maxLength={500}
                  required
                  defaultValue={room.state.youtube}
                  onInput={(e) => e.currentTarget.setCustomValidity('')}
                />
                <small>
                  Se mostrará en la portada y en la sala para todos los asistentes.
                </small>
                <button className="primary">Guardar enlace</button>
              </>
            )}
            {kind === 'auth' && (
              <>
                <label htmlFor="key">Clave privada del encuentro</label>
                <input
                  id="key"
                  name="key"
                  type="password"
                  autoComplete="current-password"
                  required
                />
                <button className="primary">Abrir sala de control</button>
              </>
            )}
            {kind === 'goLive' && (
              <>
                <p>
                  Terminará el ensayo para todos. Se borrarán los tiempos, votos y turnos de
                  prueba. Los sorteos de ensayo volverán a borradores sin ganadores. Se
                  conservarán las inscripciones a los sorteos, las invitaciones, las personas
                  conectadas y el contenido editado.
                </p>
                <button className="primary">Empezar en directo</button>
              </>
            )}
            {kind === 'replay' && (
              <>
                <p>Se borrarán los votos de esta ronda y empezará otra para toda la sala.</p>
                <button className="primary">Empezar otra ronda</button>
              </>
            )}
            {kind === 'reset' && (
              <>
                <p>
                  Esto reiniciará los tiempos, los turnos, los votos y la clasificación de
                  toda la sala. Los modelos y las preguntas del editor se conservarán.
                </p>
                <button id="confirm" className="primary">
                  Reiniciar para todos
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </dialog>
  )
}
