import { quickSlide, questionMs } from '../../src/agenda'
import { roundContent } from '../../src/state'
import { Icon, pad } from './shared'

const total = (counts) => counts.reduce((sum, count) => sum + count, 0)
const letter = (index) => String.fromCharCode(65 + index)
const countLabel = (n) => n + (n === 1 ? ' voto' : ' votos')

export function Breakdown({ options, counts }) {
  const sum = total(counts)
  const high = Math.max(...counts)
  return (
    <div className="breakdown">
      {options.map((option, i) => (
        <div className={'score' + (high && counts[i] === high ? ' best' : '')} key={option}>
          <span>{option}</span>
          <span className="track">
            <i style={{ width: (sum ? (counts[i] / sum) * 100 : 0) + '%' }} />
          </span>
          <b>{counts[i]}</b>
        </div>
      ))}
    </div>
  )
}

export function QuickStage({ room: { state, round, results } }) {
  const questions = roundContent(state)
  if (!round && !results)
    return (
      <>
        <div className="art" />
        <div className="titleBlock">
          <h1>
            Preguntas
            <br />
            <b>rápidas</b>
          </h1>
          <p>
            {questions.length} {questions.length === 1 ? 'pregunta' : 'preguntas'} · {questionMs / 1000} s por pregunta
          </p>
        </div>
      </>
    )
  const index = round ? round.index : state.questions[quickSlide]
  if (index === -1)
    return (
      <div className="quickBoard">
        <h1>Contando votos…</h1>
      </div>
    )
  const question = questions[index]
  return (
    <div className={'quickBoard' + (results ? ' final' : '')}>
      <div className="kicker">
        {results ? 'Resultados' : 'Pregunta'} {pad(index + 1)} / {pad(questions.length)}
        {results && <span>· {countLabel(total(results[index]))}</span>}
      </div>
      <h1 className={question.title.length > 48 ? 'longQuestion' : undefined}>
        {question.title}
      </h1>
      {results ? (
        <Breakdown counts={results[index]} options={question.options} />
      ) : (
        <>
          <div className="quickLabels">
            {question.options.map((text, i) => (
              <div key={text}>
                <b>{letter(i)}</b>
                {text}
              </div>
            ))}
          </div>
          <div className="countdown" role="timer" aria-live="off">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" />
              <circle
                cx="50"
                cy="50"
                r="46"
                pathLength="10"
                strokeDasharray={round.seconds + ' 10'}
              />
            </svg>
            {round.seconds}
            <small>s</small>
          </div>
        </>
      )}
    </div>
  )
}

export function QuickPanel({ room, open }) {
  const { host, state, send, command, status, results, round, picks, spectator, canVote } = room
  const questions = roundContent(state)
  if (results)
    return (
      <section className="panel quickPanel">
        <h2>{spectator ? 'Resultados de visitantes' : 'Resultados de la ronda'}</h2>
        <p className="note">
          {host
            ? 'Elige qué pregunta mostrar en pantalla.'
            : 'Abre cada pregunta para ver los votos.'}
        </p>
        {questions.map(({ title, options }, i) => {
          const label = (
            <>
              <span>{title}</span>
              <b>{total(results[i])}</b>
            </>
          )
          return host ? (
            <button
              className="review"
              key={i}
              aria-pressed={state.questions[quickSlide] === i}
              onClick={() => command('question', { index: i })}
            >
              {label}
            </button>
          ) : (
            <details key={i}>
              <summary className="review">{label}</summary>
              <Breakdown options={options} counts={results[i]} />
            </details>
          )
        })}
        {host && (
          <button className="ghost replay" onClick={() => open('replay')}>
            <Icon name="reset" />
            Repetir ronda
          </button>
        )}
      </section>
    )
  if (!round)
    return (
      <section className="panel quickPanel">
        <h2>Preguntas rápidas</h2>
        <p className="note">
          Elige una respuesta por pregunta. Cada {questionMs / 1000} segundos pasamos a la
            siguiente. Al final verás los votos {spectator ? 'de visitantes' : 'de la sala'}.
        </p>
        {host ? (
          <>
            <button className="primary" id="startRound" onClick={() => command('startRound')}>
              <Icon name="play" />
              Iniciar ronda
            </button>
            <button className="ghost replay" onClick={() => open('content')}>
              Editar preguntas
            </button>
          </>
        ) : (
          <b>La ronda empezará en breve.</b>
        )}
      </section>
    )
  const { index, seconds } = round
  if (index === -1)
    return (
      <section className="panel quickPanel" role="status">
        Contando votos…
      </section>
    )
  const { title, options } = questions[index]
  const selected = picks[index]
  return (
    <section className="panel quickPanel" data-round={index}>
      <div className="spread">
        <span>
          Pregunta {index + 1} de {questions.length}
        </span>
        <b className="active mono" role="timer">
          {seconds} s
        </b>
      </div>
      <h2 aria-live="polite">{title}</h2>
      <div className="quickChoices" key={index}>
        {options.map((text, choice) => (
          <button
            key={text}
            data-answer={choice}
            aria-pressed={selected === choice}
            disabled={!!status || canVote === false}
            onClick={() => send('answer', { index, choice, start: state.roundStart })}
          >
            <span>{letter(choice)}</span>
            {text}
          </button>
        ))}
      </div>
      <div className="note" role="status">
        {canVote === false
          ? 'Habilita las cookies y recarga para votar.'
          : selected == null
          ? 'Elige una opción para votar.'
          : 'Voto guardado. Puedes cambiarlo mientras quede tiempo.'}
      </div>
    </section>
  )
}
