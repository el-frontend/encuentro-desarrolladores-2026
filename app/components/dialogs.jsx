import { useEffect, useRef, useState } from 'react'
import { Icon, initials } from './shared'

const titles = {
  auth: 'Acceso de moderación',
  nickname: 'Participar en la charla',
  speaker: 'Dar la palabra',
  models: 'Modelos de IA',
  reset: 'Reiniciar encuentro',
}

function People({ roster, speak }) {
  const [query, setQuery] = useState('')
  const options = roster
    .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.hand) - Number(a.hand))
  return (
    <>
      <p>Elige a alguien de la sala o escribe el alias de un invitado externo.</p>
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
            placeholder="Buscar o escribir un alias"
            aria-label="Nombre"
            maxLength={24}
            autoComplete="off"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button>Dar turno</button>
        </div>
      </form>
      <div id="people">
        {options.map(({ name, host, hand }, index) => (
          <button
            key={name + index}
            className={hand ? 'requested' : ''}
            data-name={name}
            onClick={() => speak(name)}
          >
            <span className="avatar">{initials(name)}</span>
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
    modal.querySelector('input')?.focus()
    return () => modal.close()
  }, [])
  function speak(name) {
    room.command('speaker', { name })
    close()
  }
  function submit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    switch (kind) {
      case 'auth':
        room.authenticate(values.get('key'))
        break
      case 'nickname': {
        const name = values.get('name').trim()
        if (!name) return
        room.send('profile', { name })
        break
      }
      case 'models': {
        const names = [
          ...new Set(
            values
              .getAll('model')
              .map((value) => value.trim())
              .filter(Boolean),
          ),
        ]
        if (!names.length) return
        room.command('models', { names })
        break
      }
      case 'reset':
        room.command('reset')
        break
    }
    close()
  }
  return (
    <dialog id="modal" aria-labelledby="modalTitle" ref={ref} onCancel={close}>
      <div className="spread">
        <h3 id="modalTitle">{titles[kind]}</h3>
        <button className="ghost square" id="close" aria-label="Cerrar" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <div id="dialogBody">
        {kind === 'speaker' ? (
          <People roster={room.roster} speak={speak} />
        ) : (
          <form
            id={kind === 'models' ? 'edit' : kind === 'reset' ? 'resetForm' : kind}
            onSubmit={submit}
          >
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
            {kind === 'nickname' && (
              <>
                <p>
                  Tu alias se verá en el cursor y cuando tengas la palabra. Evita poner datos de
                  contacto.
                </p>
                <input
                  id="name"
                  name="name"
                  aria-label="Alias"
                  maxLength={24}
                  required
                  placeholder="Tu alias"
                  defaultValue={room.alias}
                />
                <button className="primary">Entrar</button>
              </>
            )}
            {kind === 'models' && (
              <>
                <p>Hasta seis modelos. Mantén los nombres para conservar sus niveles y votos.</p>
                {Array.from({ length: 6 }, (_, i) => (
                  <input
                    key={i}
                    name="model"
                    placeholder={'Modelo ' + (i + 1)}
                    aria-label={'Modelo ' + (i + 1)}
                    maxLength={22}
                    defaultValue={room.state.models[i] || ''}
                  />
                ))}
                <button className="primary">Guardar modelos</button>
              </>
            )}
            {kind === 'reset' && (
              <>
                <p>
                  Esto pondrá a cero los tiempos, turnos, preguntas, votos y clasificación de toda
                  la sala. Se conservarán los nombres de los modelos.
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
