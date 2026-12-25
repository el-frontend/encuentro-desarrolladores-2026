import { RafflePanel } from './raffle-controls'
import { moderator, questionsFor } from '../../src/state'
import { Avatar } from './avatar'
import { LiveChat } from './chat'
import { useEffect, useState } from 'react'
import { slides, grades, colors, quickSlide, durationFor } from '../../src/agenda'
import { QuickPanel } from './quick'
import { fmt, Icon, initials, pad } from './shared'

const minutes = slides.reduce((sum, slide) => sum + slide[2], 0)

function speaking(person, state) {
  return person.name === state.speaker && person.avatar === state.speakerAvatar
}

function Participants({ room, open }) {
  const { roster, state, spectator, count } = room
  return (
    <section className="panel" id="participants" aria-labelledby="participantsTitle">
      <div className="spread">
        <h2 id="participantsTitle">Participantes</h2>
        <span className="tag">{count}</span>
      </div>
      <div className="roster">
        {roster.map((person) => {
          const current = speaking(person, state)
          const { name, avatar, bio, host } = person
          const summary = (
            <>
              <Avatar code={avatar} />
              <span className="fill">
                <b>{name}</b>
                <small>
                  {current
                    ? 'Tiene la palabra'
                    : host
                      ? 'Moderador'
                      : bio
                        ? 'Ver biografía'
                        : 'Participante'}
                </small>
              </span>
              {current && <Icon name="mic" />}
              {!!bio && <Icon name="arrow" />}
            </>
          )
          const key = JSON.stringify([name, avatar])
          const row = 'profileRow' + (current ? ' speaking' : '')
          return bio ? (
            <details key={key}>
              <summary className={row} aria-label={'Biografía de ' + name}>
                {summary}
              </summary>
              <p>{bio}</p>
            </details>
          ) : (
            <div key={key} className={row}>
              {summary}
            </div>
          )
        })}
        {!count && <p>Esperando a los participantes…</p>}
      </div>
      {!spectator && (
        <button className="ghost editBio" onClick={() => open('profile')}>
          <Icon name="edit" /> Mi biografía
        </button>
      )}
    </section>
  )
}

function Timers({ room, open }) {
  const { state, host, offset, command, roster, notice } = room
  const speaker = roster.find((person) => speaking(person, state))
  const isModerator = speaker?.host ?? speaking(moderator, state)
  const Speaker = host ? 'button' : 'div'
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!state.running) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 400)
    return () => clearInterval(timer)
  }, [state.running, state.start])
  const delta = state.running ? Math.max(0, now + offset - state.start) : 0
  const elapsed = state.blocks[state.index] + delta
  const [name] = slides[state.index]
  const duration = durationFor(state, state.index)
  const budget = duration * 60000
  const total = state.blocks.reduce((sum, time) => sum + time, delta)
  function random() {
    const guests = roster.filter((p) => !p.host && !speaking(p, state))
    const queue = guests.filter((p) => p.hand)
    const pool = queue.length ? queue : guests
    if (!pool.length) return notice('Todavía no hay otros participantes.')
    const { name, tag } = pool[Math.floor(Math.random() * pool.length)]
    command('speaker', { name, tag })
  }
  return (
    <>
      <section className="panel speakerCard">
        <div className="spread">
          <h2>
            <Icon name="mic" /> Tiene la palabra
          </h2>
          <span id="turn">{fmt(state.turn + delta)}</span>
        </div>
        <Speaker
          id="currentSpeaker"
          aria-live="polite"
          aria-atomic="true"
          onClick={host ? () => open('speaker') : undefined}
        >
          {state.speakerAvatar != null ? (
            <Avatar code={state.speakerAvatar} />
          ) : (
            <span className="avatar">{initials(state.speaker)}</span>
          )}
          <span className="fill">
            <b>{state.speaker}</b>
            <small>{isModerator ? 'Moderador' : 'Participante'}</small>
          </span>
          {host && <Icon name="arrow" />}
        </Speaker>
        {speaker?.bio && <p className="speakerBio">{speaker.bio}</p>}
        {host && (
          <div className="flex">
            <button id="choose" className="fill" onClick={() => open('speaker')}>
              <Icon name="people" />
              Elegir
            </button>
            <button className="ghost fill" id="random" onClick={random}>
              <Icon name="shuffle" />
              Al azar
            </button>
          </div>
        )}
      </section>
      {!room.spectator && (
        <section className="panel">
          <div className="spread">
            <span className="eyebrow">Tiempo del encuentro</span>
            {host && (
              <button
                className="square ghost"
                id="reset"
                title="Reiniciar encuentro"
                aria-label="Reiniciar encuentro"
                onClick={() => open('reset')}
              >
                <Icon name="reset" />
              </button>
            )}
          </div>
          <div id="clock" className="spread">
            <span id="total">{fmt(total, true)}</span>
            {host && (
              <button className="primary" id="play" onClick={() => command('timer')}>
                <Icon name={state.running ? 'pause' : 'play'} />
                {state.running
                  ? 'Pausar'
                  : state.blocks.some(Boolean)
                    ? 'Seguir'
                    : state.preview
                      ? 'Probar reloj'
                      : 'Iniciar'}
              </button>
            )}
          </div>
          <div className="bar">
            <div
              id="progress"
              style={{ width: Math.min(100, (elapsed / budget) * 100) + '%' }}
            />
          </div>
          <div className="spread">
            <small id="block">
              {name} · {Math.floor(total / 60000)}/{minutes} min
            </small>
            <span className={'mono' + (elapsed > budget ? ' over' : '')} id="blockTime">
              {fmt(elapsed)} / {fmt(budget)}
            </span>
          </div>
          {host && (
            <button className="ghost visitorResultsButton" onClick={() => open('visitorResults')}>
              <Icon name="chart" />
              Resultados de visitantes
            </button>
          )}
        </section>
      )}
    </>
  )
}

function Votes({ room: { state, tally, mine, host, command, spectator, status, canVote } }) {
  const index = state.selected
  const count = tally[index].reduce((a, b) => a + b, 0)
  function vote(rank) {
    command('vote', { index, rank })
  }
  return (
    <div id="votes">
      <p>
        <b>{state.models[index]}</b> · {count} {count === 1 ? 'voto' : 'votos'}
        {spectator && ' de visitantes'}
      </p>
      <div className="options">
        {tally[index].map((value, rank) => (
          <button
            key={rank}
            data-vote={rank}
            style={{ '--rank': colors[rank] }}
            aria-pressed={mine[index] === rank}
            disabled={!!status || canVote === false}
            onClick={() => vote(rank)}
          >
            {grades[rank]}
            <span>{value}</span>
          </button>
        ))}
      </div>
      <small className="note">
        {canVote === false
          ? 'Habilita las cookies y recarga para votar.'
          : host
          ? 'Elige el nivel definitivo en el tablero según la votación.'
          : 'Puedes cambiar tu voto mientras el modelo esté activo.'}
      </small>
    </div>
  )
}

function Questions({ room, open }) {
  const { host, state, command } = room
  const { index, models, ranks, selected } = state
  if (slides[index][6] && !room.spectator)
    return (
      <section className="panel">
        <h2>{slides[index][1]}</h2>
        <a href="/sorteos" target="_blank" rel="noopener" className="sponsorLink">
          Ver sorteos <Icon name="right" />
        </a>
      </section>
    )
  if (index === quickSlide) return <QuickPanel room={room} open={open} />
  const tier = index === 5
  if (!host && !tier) return null
  const questions = questionsFor(state, index),
    q = state.questions[index]
  return (
    <section className="panel" id="questionPanel">
      <div className="spread">
        <h2 id="qTitle">
          {tier
            ? host
              ? 'Clasificar modelos'
              : 'Vota el modelo activo'
            : index
              ? 'Preguntas'
              : 'Apertura'}
        </h2>
        {(tier || questions.length > 0) && (
          <span className="tag" id="qCount">
            {tier
              ? ranks.filter((r) => r < 5).length + ' / ' + models.length
              : pad(q + 1) + ' / ' + pad(questions.length)}
          </span>
        )}
      </div>
      {host && (
        <div id="questions">
          {tier ? (
            <>
              <div className="note">
                Selecciona un modelo y luego su nivel en el tablero. También puedes
                arrastrarlo.
              </div>
              {state.tierLists.length > 1 && (
                <>
                  <label htmlFor="activeTierList">Tier List activa</label>
                  <select id="activeTierList" value={state.activeTierId}
                    onChange={(event) => command('tierList', { listId: event.target.value })}>
                    {state.tierLists.map(({ id, title }) => (
                      <option key={id} value={id}>{title}</option>
                    ))}
                  </select>
                </>
              )}
              <select
                aria-label="Modelo activo"
                id="model"
                value={selected}
                onChange={(e) => command('model', { index: Number(e.target.value) })}
              >
                {models.map((model, i) => (
                  <option key={model} value={i}>
                    {model}
                  </option>
                ))}
              </select>
              <button id="editModels" onClick={() => open('models')}>
                Editar Tier Lists
              </button>
            </>
          ) : (
            questions.map((text, i) => (
              <button
                key={i}
                data-q={i}
                className={'choice' + (i === q ? ' on' : '')}
                onClick={() => command('question', { index: i })}
              >
                <span>{pad(i + 1)}</span>
                {!index && !i ? 'Portada del encuentro' : text}
              </button>
            ))
          )}
          {!tier && (
            <button className="ghost" onClick={() => open('content')}>
              Editar preguntas
            </button>
          )}
        </div>
      )}
      {tier && <Votes room={room} />}
    </section>
  )
}

export function Panels({ room, open }) {
  const { host, count, hand, alias, send, spectator } = room
  return (
    <aside>
      {room.raffle && <RafflePanel key={room.raffle.id} room={room} />}
      <Timers room={room} open={open} />
      {!host && !spectator && (
        <section className="panel" id="community">
          <div className="spread">
            <h2>Participa</h2>
            <a href="#participants" id="online" className="tag">
              {count} en la sala
            </a>
          </div>
          <div className="flex" id="visitorNote">
            <Avatar code={room.avatar} />
            <b className="fill">{alias}</b>
            <button
              className="ghost square"
              aria-label="Editar mi biografía"
              title="Editar mi biografía"
              onClick={() => open('profile')}
            >
              <Icon name="edit" />
            </button>
          </div>
          {alias && (
            <button
              id="raise"
              className={hand ? 'primary' : ''}
              onClick={() => send('hand', { raised: !hand })}
            >
              {hand ? 'Bajar la mano' : 'Levantar la mano'}
            </button>
          )}
        </section>
      )}
      {!room.raffle && <Questions room={room} open={open} />}
      {room.chatCredentials && <LiveChat credentials={room.chatCredentials} />}
      <Participants room={room} open={open} />
    </aside>
  )
}
