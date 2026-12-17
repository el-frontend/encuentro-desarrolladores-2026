import { useCallback, useEffect, useState } from 'react'
import { slides } from '../src/agenda'
import { useRoom } from './use-room'
import { Icon, pad } from './components/shared'
import { Stage, artwork } from './components/stage'
import { Panels } from './components/panels'
import { Dialog } from './components/dialogs'

function Header({ room: { host, state, authenticate }, open, present, cursors, toggle }) {
  return (
    <header>
      <div className="flex">
        <div className="brand">ElFrontend</div>
        <div className="divider hideSmall" />
        <b className="hideSmall" id="mode">
          {host ? 'Sala de control' : 'Encuentro 2026'}
        </b>
        <span id="status" className={'status' + (state.running ? ' running' : '')}>
          {state.running ? 'En curso' : state.blocks.some(Boolean) ? 'En pausa' : 'En espera'}
        </span>
      </div>
      <div className="flex">
        {!host && (
          <button
            className="ghost"
            id="login"
            aria-label="Moderar"
            title="Acceso de moderación"
            onClick={() => open('auth')}
          >
            <Icon name="mic" />
            <span className="btnLabel">Moderar</span>
          </button>
        )}
        <button
          id="cursorToggle"
          className={'ghost' + (cursors ? '' : ' off')}
          title="Mostrar u ocultar cursores"
          aria-label="Cursores"
          aria-pressed={cursors}
          onClick={toggle}
        >
          <Icon name="cursor" />
          <span className="btnLabel">Cursores</span>
        </button>
        {host && (
          <>
            <button
              id="logout"
              className="ghost"
              title="Salir de moderación"
              aria-label="Salir de moderación"
              onClick={() => authenticate('')}
            >
              <Icon name="close" />
            </button>
            <button
              id="window"
              className="ghost"
              aria-label="Abrir pantalla limpia"
              onClick={() => window.open('/screen', '_blank', 'noopener')}
            >
              <Icon name="window" />
              <span className="btnLabel">Pantalla limpia</span>
            </button>
          </>
        )}
        <button
          id="present"
          className="primary"
          title="Presentar en esta pantalla (F)"
          aria-label="Presentar"
          onClick={present}
        >
          <Icon name="screen" />
          <span className="btnLabel">Presentar</span>
        </button>
      </div>
    </header>
  )
}

function Navigation({ room: { host, state, command, roster, count } }) {
  const { index } = state
  const hands = roster.filter((p) => p.hand).length
  const go = (index) => command('slide', { index })
  return (
    <>
      <nav>
        <div className="caption" id="caption">
          <span>
            <b>{pad(index + 1)}</b> / {pad(slides.length)}
          </span>
          {slides[index][1]}
        </div>
        {host && (
          <div className="flex">
            <button
              className="ghost"
              id="prev"
              aria-label="Anterior"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              <Icon name="left" />
              <span className="btnLabel">Anterior</span>
            </button>
            <button
              id="next"
              aria-label="Siguiente"
              disabled={index === slides.length - 1}
              onClick={() => go(index + 1)}
            >
              <span className="btnLabel">Siguiente</span>
              <Icon name="right" />
            </button>
          </div>
        )}
      </nav>
      {host && (
        <>
          <div id="strip">
            {slides.map((slide, i) => (
              <button
                key={i}
                data-slide={i}
                title={slide[1] + ' · ' + slide[2] + ' min'}
                className={'thumbnail' + (index === i ? ' current' : '')}
                onClick={() => go(i)}
              >
                <div className="frame" style={artwork(slide)}>
                  {pad(i + 1)}
                </div>
                <span className="thumbTitle">{slide[0]}</span>
              </button>
            ))}
          </div>
          <div className="help">
            <small>
              <kbd>←</kbd> <kbd>→</kbd> Diapositiva　 <kbd>↑</kbd> <kbd>↓</kbd> Pregunta　{' '}
              <kbd>F</kbd> Presentar
            </small>
            <small id="presence">
              {count} en la sala · {hands} {hands === 1 ? 'pide turno' : 'piden turno'}
            </small>
          </div>
        </>
      )}
    </>
  )
}

export default function Room({ screen = false }) {
  const room = useRoom(screen)
  const { state, host, command, status } = room
  const [cursors, setCursors] = useState(true)
  const [dialog, open] = useState(null)
  const [presenting, setPresenting] = useState(false)
  const present = useCallback(() => {
    setPresenting(!presenting)
    if (!presenting) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen()
  }, [presenting])
  const index = state.index,
    q = state.questions[index]
  useEffect(() => {
    if (screen) return
    function fullscreen() {
      if (!document.fullscreenElement) setPresenting(false)
    }
    function onKey(e) {
      if (
        dialog ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
      )
        return
      if (e.key.toLowerCase() === 'f' || (e.key === 'Escape' && presenting)) return present()
      if (!host || !e.key.startsWith('Arrow')) return
      e.preventDefault()
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const next = index + (e.key === 'ArrowLeft' ? -1 : 1)
        if (slides[next]) command('slide', { index: next })
      } else {
        const next = q + (e.key === 'ArrowUp' ? -1 : 1)
        if (slides[index][4][next]) command('question', { index: next })
      }
    }
    document.addEventListener('fullscreenchange', fullscreen)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      document.removeEventListener('keydown', onKey)
    }
  }, [screen, present, presenting, dialog, host, index, q, command])
  const classes = [
    'room',
    !host && 'guest',
    (screen || presenting) && 'audience',
    screen && 'screen',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={classes}>
      {!screen && (
        <Header
          room={room}
          open={open}
          present={present}
          cursors={cursors}
          toggle={() => setCursors((c) => !c)}
        />
      )}
      <main>
        <div id="deck">
          {(!screen || room.now > 0) && <Stage room={room} screen={screen} cursors={cursors} />}
          {!screen && <Navigation room={room} />}
        </div>
        {!screen && <Panels room={room} open={open} />}
      </main>
      {presenting && (
        <button id="back" aria-label="Salir de presentación" onClick={present}>
          <Icon name="close" />
        </button>
      )}
      {dialog && <Dialog kind={dialog} close={() => open(null)} room={room} />}
      {!screen && (
        <div id="network" role="status" hidden={!status}>
          {status}
        </div>
      )}
      {room.message && (
        <div id="message" role="status">
          {room.message}
        </div>
      )}
    </div>
  )
}
