import { SponsorSlide } from './sponsors'
import { RaffleStage } from './raffle'
import { Confetti } from './confetti'
import { Avatar } from './avatar'
import { useEffect, useRef, useState } from 'react'
import { colors, grades, slides, orderFor, quickSlide } from '../../src/agenda'
import { activeTier, questionsFor } from '../../src/state'
import { QuickStage } from './quick'
import { Icon, pad } from './shared'

const pointerColors = ['#84e5c3', '#c1acff', '#ffd38c', '#ff8ea5', '#a1d8ff']
function Pointers({ receiver }) {
  const [items, setItems] = useState({})
  useEffect(() => {
    const timers = new Map()
    receiver.current = (packet) => {
      const { tag } = packet
      setItems((prev) => ({ ...prev, [tag]: packet }))
      clearTimeout(timers.get(tag))
      timers.set(
        tag,
        setTimeout(() => {
          timers.delete(tag)
          setItems((prev) => {
            const next = { ...prev }
            delete next[tag]
            return next
          })
        }, 3000),
      )
    }
    return () => {
      receiver.current = null
      timers.forEach(clearTimeout)
    }
  }, [receiver])
  return (
    <div id="pointers" aria-hidden="true">
      {Object.values(items).map(({ tag, x, y, name, avatar }) => {
        const color = pointerColors[parseInt(tag.slice(0, 2), 16) % pointerColors.length]
        return (
          <div
            key={tag}
            className="cursor"
            style={{ left: x * 100 + '%', top: y * 100 + '%', color, '--ink': color }}
          >
            <svg viewBox="0 0 24 24">
              <path
                d="M2 2L21 11L12 13L8 22Z"
                stroke="#151515"
                strokeWidth="1.4"
                fill="currentColor"
              />
            </svg>
            <span>
              <Avatar code={avatar} />
              {name}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function Board({ room: { host, state, command } }) {
  const drag = useRef(null)
  const { title, description } = activeTier(state)
  function assign(rank, index = state.selected) {
    if (host) command('rank', { rank, index })
  }
  return (
    <div className="board">
      <h1 className={'tierTitle' + (title.length > 36 ? ' longTierTitle' : '')}>{title}</h1>
      {description && <p className="tierDescription">{description}</p>}
      {grades.map((grade, rank) => (
        <div
          key={grade}
          className="rank"
          data-level={rank}
          onDragOver={(e) => {
            if (drag.current !== null) e.preventDefault()
          }}
          onDrop={(e) => {
            e.preventDefault()
            if (drag.current !== null) assign(rank, drag.current)
            drag.current = null
          }}
        >
          <button
            className="grade"
            disabled={!host}
            aria-label={rank === 5 ? 'Sin clasificar' : 'Nivel ' + grade}
            style={{ '--rank': colors[rank] }}
            onClick={() => assign(rank)}
          >
            {grade}
          </button>
          <div
            className="slots"
            onClick={(e) => {
              if (e.target === e.currentTarget) assign(rank)
            }}
          >
            {state.models.map(
              (model, index) =>
                state.ranks[index] === rank && (
                  <button
                    key={model}
                    data-id={index}
                    className={index === state.selected ? 'chosen' : ''}
                    disabled={!host}
                    draggable={host}
                    onClick={() => command('model', { index })}
                    onDragStart={(e) => {
                      drag.current = index
                      e.dataTransfer.setData('text/plain', String(index))
                    }}
                    onDragEnd={() => {
                      drag.current = null
                    }}
                  >
                    {model}
                  </button>
                ),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function artwork([, , , art, , position]) {
  return { '--image': 'var(--' + art + ')', '--pos': position }
}

export function Stage({ room, screen, cursors }) {
  const { state, host, alias, send, pointer } = room
  const { index, speaker } = state
  const slideOrder = orderFor(state)
  const [, topic, , , , , sponsor] = slides[index]
  const questions = questionsFor(state, index)
  const q = state.questions[index],
    cover = index === 0 && q === 0,
    tier = index === 5,
    quick = index === quickSlide
  const lastMove = useRef(0)
  function move(e) {
    if (!cursors || screen || (!host && !alias) || Date.now() - lastMove.current < 115) return
    lastMove.current = Date.now()
    const rect = e.currentTarget.getBoundingClientRect()
    send('cursor', {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    })
  }
  if (room.raffle)
    return (
      <div id="stage">
        <RaffleStage room={room} />
        <Confetti receiver={room.confetti} />
      </div>
    )
  return (
    <div id="stage" onPointerMove={move}>
      <div
        id="slide"
        aria-live="polite"
        className={
          sponsor
            ? 'sponsorSlide'
            : cover
              ? 'cover'
              : tier
                ? 'tier'
                : quick
                  ? 'quick'
                  : 'topic'
        }
        style={artwork(slides[index])}
      >
        <div className="slideHead">
          <div className="logo">ElFrontend</div>
          <span>
            {state.preview && <b className="previewMark">Ensayo</b>}
            {cover
              ? '29 DIC 2026'
              : pad(slideOrder.indexOf(index) + 1) + ' / ' + pad(slideOrder.length)}
          </span>
        </div>
        {sponsor ? (
          <SponsorSlide kind={sponsor} brands={state.sponsorsVisible ? room.brands : null} />
        ) : quick ? (
          <QuickStage room={room} />
        ) : tier ? (
          <Board room={room} />
        ) : (
          <>
            <div className="art" />
            <div className="titleBlock">
              {cover ? (
                <h1>
                  Encuentro de
                  <br />
                  desarrolladores
                  <br />
                  <b>cubanos</b>
                </h1>
              ) : (
                <>
                  {questions.length > 0 && (
                    <div className="kicker">
                      {topic}　{pad(q + 1)} / {pad(questions.length)}
                    </div>
                  )}
                  <h1 className={questions[q]?.length > 85 ? 'longQuestion' : undefined}>
                    {questions[q] || topic}
                  </h1>
                </>
              )}
            </div>
          </>
        )}
        <div className="slideFoot">
          <span className="person">
            {state.speakerAvatar != null ? (
              <Avatar code={state.speakerAvatar} />
            ) : (
              <Icon name="mic" />
            )}
            {speaker}
          </span>
          <span>
            {cover
              ? 'Cubanos por el mundo'
              : quick
                ? room.results
                  ? 'Resultados de la sala'
                  : room.spectator
                    ? 'Preguntas rápidas'
                    : 'Vota desde tu sala'
                : tier
                  ? 'Votación en vivo'
                  : 'Encuentro de desarrolladores cubanos'}
          </span>
        </div>
      </div>
      {cursors && <Pointers receiver={pointer} />}
      <Confetti receiver={room.confetti} />
    </div>
  )
}
