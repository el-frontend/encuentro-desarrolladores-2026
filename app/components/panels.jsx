import { useEffect, useState } from 'react'
import { slides, grades, colors } from '../../src/agenda'
import { fmt, Icon, initials, pad } from './shared'

const minutes = slides.reduce((sum, slide) => sum + slide[2], 0)

function Timers({ room, open }) {
  const { state, host, offset, command, roster, notice } = room
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!state.running) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 400)
    return () => clearInterval(timer)
  }, [state.running, state.start])
  const delta = state.running ? Math.max(0, now + offset - state.start) : 0
  const elapsed = state.blocks[state.index] + delta
  const [name, , duration] = slides[state.index]
  const budget = duration * 60000
  const total = state.blocks.reduce((sum, time) => sum + time, delta)
  function random() {
    const guests = roster.filter((p) => !p.host && p.name !== state.speaker)
    const queue = guests.filter((p) => p.hand)
    const pool = queue.length ? queue : guests
    if (!pool.length) return notice('Todavía no hay otros participantes con alias.')
    command('speaker', { name: pool[Math.floor(Math.random() * pool.length)].name })
  }
  return (
    <>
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
              {state.running ? 'Pausar' : state.blocks.some(Boolean) ? 'Seguir' : 'Iniciar'}
            </button>
          )}
        </div>
        <div className="bar">
          <div id="progress" style={{ width: Math.min(100, (elapsed / budget) * 100) + '%' }} />
        </div>
        <div className="spread">
          <small id="block">
            {name} · {Math.floor(total / 60000)}/{minutes} min
          </small>
          <span className={'mono' + (elapsed > budget ? ' over' : '')} id="blockTime">
            {fmt(elapsed)} / {fmt(budget)}
          </span>
        </div>
      </section>
      <section className="panel">
        <div className="spread">
          <h2>Tiene la palabra</h2>
          <span id="turn">{fmt(state.turn + delta)}</span>
        </div>
        <button id="currentSpeaker" disabled={!host} onClick={() => open('speaker')}>
          <span className="avatar">{initials(state.speaker)}</span>
          <span className="fill">
            <b>{state.speaker}</b>
            <small>{state.speaker === 'Carlos Chao' ? 'Moderador' : 'Participante'}</small>
          </span>
          {host && <Icon name="arrow" />}
        </button>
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
    </>
  )
}

function Votes({ room: { state, tally, mine, host, alias, command }, open }) {
  const index = state.selected
  const count = tally[index].reduce((a, b) => a + b, 0)
  function vote(rank) {
    if (!host && !alias) return open('nickname')
    command('vote', { index, rank })
  }
  return (
    <div id="votes">
      <p>
        <b>{state.models[index]}</b> · {count} {count === 1 ? 'voto' : 'votos'}
      </p>
      <div className="options">
        {tally[index].map((value, rank) => (
          <button
            key={rank}
            data-vote={rank}
            style={{ '--rank': colors[rank] }}
            aria-pressed={mine[index] === rank}
            onClick={() => vote(rank)}
          >
            {grades[rank]}
            <span>{value}</span>
          </button>
        ))}
      </div>
      <small className="note">
        {host
          ? 'Elige el nivel definitivo en el tablero según la votación.'
          : 'Puedes cambiar tu voto mientras el modelo esté activo.'}
      </small>
    </div>
  )
}

function Questions({ room, open }) {
  const { host, state, command } = room
  const { index, models, ranks, selected } = state
  const tier = index === 5
  if (!host && !tier) return null
  const questions = slides[index][4],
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
        <span className="tag" id="qCount">
          {tier
            ? ranks.filter((r) => r < 5).length + ' / ' + models.length
            : pad(q + 1) + ' / ' + pad(questions.length)}
        </span>
      </div>
      {host && (
        <div id="questions">
          {tier ? (
            <>
              <div className="note">
                Selecciona un modelo y luego su nivel en el tablero. También puedes arrastrarlo.
              </div>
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
                Editar modelos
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
        </div>
      )}
      {tier && <Votes room={room} open={open} />}
    </section>
  )
}

export function Panels({ room, open }) {
  const { host, count, hand, alias, send } = room
  return (
    <aside>
      <Timers room={room} open={open} />
      {!host && (
        <section className="panel" id="community">
          <div className="spread">
            <h2>Participa</h2>
            <span id="online" className="tag">
              {count} en la sala
            </span>
          </div>
          <p id="visitorNote" className="note">
            {alias
              ? 'Estás participando como ' + alias + '.'
              : 'Elige un alias para mostrar tu cursor, pedir la palabra y votar. También puedes seguir la charla sin identificarte.'}
          </p>
          <button id="profile" className={alias ? '' : 'primary'} onClick={() => open('nickname')}>
            {alias ? 'Cambiar alias' : 'Elegir alias'}
          </button>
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
      <Questions room={room} open={open} />
    </aside>
  )
}
