import { Icon } from './shared'
import '../routes/schedule.css'

export async function pollRequest(body) {
  try {
    const response = await fetch('/horario/voto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
    return await response.json()
  } catch {
    return { error: 'No se pudo conectar. Vuelve a intentarlo.' }
  }
}

export function SchedulePage({ results = false, children }) {
  return (
    <div className="schedulePage">
      <meta
        name="description"
        content="Elige la hora del Encuentro de desarrolladores cubanos del 29 de diciembre de 2026 en tu zona horaria."
      />
      <meta property="og:title" content="¿A qué hora te viene mejor el encuentro?" />
      <meta
        property="og:image"
        content="https://encuentro.elfrontend.com/art/invitacion.jpg"
      />
      <header>
        <a href="/" className="brand">
          ElFrontend
        </a>
        <span>Encuentro de desarrolladores cubanos</span>
        {results ? (
          <a href="/horario">
            <Icon name="left" /> Encuesta
          </a>
        ) : (
          <a href="/tour">
            <Icon name="play" /> Ver el tour
          </a>
        )}
      </header>
      <main>
        <div className="schedulePoster">
          <div className="scheduleDate">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M7 3v4m10-4v4M3 11h18M7 15h3m4 0h3" />
            </svg>
            Martes 29 de diciembre de 2026
          </div>
          <h1>
            {results ? (
              <>
                Resultados de
                <br /> la encuesta
              </>
            ) : (
              <>
                ¿A qué hora
                <br />
                te viene mejor?
              </>
            )}
          </h1>
        </div>
        <section className="schedulePanel">{children}</section>
      </main>
    </div>
  )
}

export function Clock({ minute }) {
  return (
    <svg
      className="scheduleClock"
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="17.5" />
      {minute == null ? (
        <path d="M20 13v14M13 20h14" />
      ) : (
        <>
          <path opacity=".5" d="M20 6v1M34 20h-1M20 34v-1M6 20h1" />
          <path d="M20 20V12.5" transform={'rotate(' + minute / 2 + ' 20 20)'} />
          <path d="M20 20V9" transform={'rotate(' + minute * 6 + ' 20 20)'} />
          <circle cx="20" cy="20" r="1" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
