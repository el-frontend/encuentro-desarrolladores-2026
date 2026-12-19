import { useRef, useState } from 'react'
import { Icon } from './shared'

export function TourButton({ open }) {
  return (
    <button
      type="button"
      className="tourButton"
      aria-haspopup="dialog"
      aria-label="¿Cómo funciona? Ver el tour"
      title="¿Cómo funciona? Ver el tour (1:44)"
      onClick={() => open('tour')}
    >
      <Icon name="play" />
      <span>¿Cómo funciona?</span>
      <span className="tourShort">Ver tour</span>
    </button>
  )
}

export function TourPlayer({ autoPlay = false }) {
  const video = useRef(null)
  const [started, setStarted] = useState(false)
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL('/tour', location.origin).href)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="tourPlayer">
      <div className="tourFrame">
        <video
          ref={video}
          controls
          playsInline
          autoPlay={autoPlay}
          preload={autoPlay ? 'auto' : 'none'}
          poster="/tour.jpg"
          aria-label="Cómo participar en el Encuentro de desarrolladores cubanos 2026"
          onPlay={() => setStarted(true)}
        >
          <source src="/tour-movil.mp4" type="video/mp4" media="(max-width: 800px)" />
          <source src="/tour.mp4" type="video/mp4" />
          <source src="/tour.webm" type="video/webm" onError={() => setFailed(true)} />
          <track kind="captions" src="/tour.es.vtt" srcLang="es" label="Español" />
        </video>
        {!started && !failed && (
          <button
            className="primary tourPlay"
            aria-label="Reproducir el tour"
            onClick={() => video.current.play().catch(() => setFailed(true))}
          >
            <Icon name="play" />
          </button>
        )}
      </div>
      {failed && <p role="alert">No se pudo reproducir el video. Prueba a descargar el MP4.</p>}
      <div className="tourActions">
        <a href="/tour.mp4" download="ElFrontend-Encuentro-2026.mp4">
          Descargar MP4
        </a>
        <button type="button" onClick={copyLink} aria-live="polite">
          <Icon name="link" />
          {status === 'copied' ? 'Enlace copiado' : 'Copiar enlace'}
        </button>
      </div>
      {status === 'manual' && (
        <input
          aria-label="Enlace público del tour"
          value={new URL('/tour', location.origin).href}
          readOnly
          autoFocus
          onFocus={(event) => event.target.select()}
        />
      )}
    </div>
  )
}
