import { YouTube } from './components/youtube'
import { TourButton } from './components/tour'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { slides, orderFor, durationFor } from '../src/agenda'
import { activeTier, questionsFor } from '../src/state'
import { useRoom } from './use-room'
import { Icon, pad } from './components/shared'
import { Stage, artwork } from './components/stage'
import { Panels } from './components/panels'
import { Dialog } from './components/dialogs'
import { Lobby } from './components/access'
import { LiveChat } from './components/chat'
import { RaffleReminder } from './components/raffle-reminder'

function Header({
  room: { host, state, authenticate, spectator },
  open,
  present,
  cursors,
  toggle,
}) {
  return (
    <header>
      <div className="flex">
        <div className="brand">ElFrontend</div>
        <div className="divider hideSmall" />
        <b className="hideSmall" id="mode">
          {host ? 'Sala de control' : spectator ? 'Visitante' : 'Encuentro 2026'}
        </b>
        <span id="status" className={'status' + (state.running ? ' running' : '')}>
          {state.running ? 'En curso' : state.blocks.some(Boolean) ? 'En pausa' : 'En espera'}
        </span>
      </div>
      <div className="flex">
        <TourButton open={open} />
        <YouTube url={state.youtube} />
        {host && (
          <Link className="roomDashboard" to="/dashboard" aria-label="Panel de moderación">
            <Icon name="dashboard" />
            <span className="btnLabel">Panel de moderación</span>
          </Link>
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
          </>
        )}
        <button
          id="present"
          className="primary"
          title={spectator ? 'Pantalla completa (F)' : 'Presentar en esta pantalla (F)'}
          aria-label={spectator ? 'Pantalla completa' : 'Presentar'}
          onClick={present}
        >
          <Icon name="screen" />
          <span className="btnLabel">{spectator ? 'Pantalla completa' : 'Presentar'}</span>
        </button>
      </div>
    </header>
  )
}

function Navigation({
  room: { host, state, command, roster, count, round, send, status, raffle },
}) {
  const { index } = state
  const slideOrder = orderFor(state)
  const position = slideOrder.indexOf(index)
  const hands = roster.filter((p) => p.hand).length
  const go = (index) => command('slide', { index })
  return (
    <>
      <nav>
        <div className="caption" id="caption">
          <span>
            <b>{pad(position + 1)}</b> / {pad(slideOrder.length)}
          </span>
          {index === 5 ? activeTier(state).title : slides[index][1]}
        </div>
        {host && (
          <div className="flex">
            <button
              id="confetti"
              aria-label="Lanzar confeti"
              title="Lanzar confeti a toda la sala"
              disabled={!!status}
              onClick={() => send('confetti')}
            >
              <Icon name="confetti" />
              <span className="btnLabel">Confeti</span>
            </button>
            <button
              className="ghost"
              id="prev"
              aria-label="Anterior"
              disabled={!position || !!round || !!raffle}
              onClick={() => go(slideOrder[position - 1])}
            >
              <Icon name="left" />
              <span className="btnLabel">Anterior</span>
            </button>
            <button
              id="next"
              aria-label="Siguiente"
              disabled={position === slideOrder.length - 1 || !!round || !!raffle}
              onClick={() => go(slideOrder[position + 1])}
            >
              <span className="btnLabel">Siguiente</span>
              <Icon name="right" />
            </button>
          </div>
        )}
      </nav>
      {host && (
        <>
          <div id="strip" style={{ '--slides': slideOrder.length }}>
            {slideOrder.map((i, pos) => (
              <button
                key={i}
                data-slide={i}
                disabled={!!round || !!raffle}
                title={slides[i][1] + ' · ' + durationFor(state, i) + ' min'}
                className={'thumbnail' + (index === i ? ' current' : '')}
                onClick={() => go(i)}
              >
                <div className="frame" style={artwork(slides[i])}>
                  {pad(pos + 1)}
                </div>
                <span className="thumbTitle">{slides[i][0]}</span>
              </button>
            ))}
          </div>
          <div className="help">
            <small>
              <kbd>←</kbd> <kbd>→</kbd> Diapositiva　 <kbd>↑</kbd> <kbd>↓</kbd> Pregunta　{' '}
              <kbd>F</kbd> Presentar
            </small>
            <a id="presence" href="#participants">
              {count} en la sala · {hands} {hands === 1 ? 'pide turno' : 'piden turno'}
            </a>
          </div>
        </>
      )}
    </>
  )
}

export default function Room({ screen = false, spectator = false, publicRaffle }) {
  const room = useRoom(screen, spectator)
  const { state, host, command, status, round, admitted, raffle } = room
  const [cursors, setCursors] = useState(true)
  const [dialog, setDialog] = useState(null)
  const [presenting, setPresenting] = useState(false)
  const present = useCallback(() => {
    setPresenting(!presenting)
    if (!presenting) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen()
  }, [presenting])
  const slideOrder = orderFor(state)
  const index = state.index,
    q = state.questions[index]
  const open = setDialog
  useEffect(() => {
    if (screen || !admitted) return
    function fullscreen() {
      if (!document.fullscreenElement) setPresenting(false)
    }
    function onKey(e) {
      if (
        dialog ||
        document.querySelector('.liveChat:modal') ||
        e.target.closest('.liveChat') ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
      )
        return
      if (e.key.toLowerCase() === 'f' || (e.key === 'Escape' && presenting)) return present()
      if (!host || round || raffle || !e.key.startsWith('Arrow')) return
      e.preventDefault()
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const next = slideOrder[slideOrder.indexOf(index) + (e.key === 'ArrowLeft' ? -1 : 1)]
        if (slides[next]) command('slide', { index: next })
      } else {
        const next = q + (e.key === 'ArrowUp' ? -1 : 1)
        if (questionsFor(state, index)[next]) command('question', { index: next })
      }
    }
    document.addEventListener('fullscreenchange', fullscreen)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      document.removeEventListener('keydown', onKey)
    }
  }, [
    screen,
    present,
    presenting,
    dialog,
    host,
    index,
    q,
    command,
    round,
    admitted,
    raffle,
    slideOrder,
    state,
  ])
  if (!admitted)
    return (
      <>
        <Lobby room={room} screen={screen} open={open} publicRaffle={publicRaffle} />
        {(dialog === 'auth' || dialog === 'tour') && (
          <Dialog kind={dialog} close={() => open(null)} room={room} />
        )}
        {room.message && (
          <div id="message" role="alert">
            {room.message}
          </div>
        )}
      </>
    )
  const classes = [
    'room',
    !host && 'guest',
    spectator && 'spectator',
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
      {state.preview && !screen && !spectator && (
        <div className="previewNotice">
          <span>
            <b>Modo ensayo</b> · Prueba la sala. Los votos y tiempos se borrarán al empezar.
          </span>
          {host && (
            <button id="goLive" className="primary" onClick={() => open('goLive')}>
              Empezar encuentro
            </button>
          )}
        </div>
      )}
      <main>
        <div id="deck">
          {(!screen || room.now > 0) && (
            <Stage room={room} screen={screen || spectator} cursors={cursors} />
          )}
          {!screen && !spectator && <Navigation room={room} />}
        </div>
        {!screen && <Panels room={room} open={open} />}
      </main>
      {room.chatCredentials && <LiveChat credentials={room.chatCredentials} online={room.count} />}
      {host && <RaffleReminder room={room} />}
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
