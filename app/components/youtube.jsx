import { useEffect, useState } from 'react'
import { channelLive, youtubeLink } from '../../src/youtube'
import { Icon } from './shared'

export function YouTube({ url, edit }) {
  const [lobbyUrl, setLobbyUrl] = useState(channelLive)
  useEffect(() => {
    if (url) return
    const controller = new AbortController()
    fetch('/directo', { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => setLobbyUrl(youtubeLink(data.url) || channelLive))
      .catch(() => {})
    return () => controller.abort()
  }, [url])
  return (
    <div className="youtube">
      <a
        href={url || lobbyUrl}
        rel="noopener noreferrer"
        target="_blank"
        title="Ver el directo en YouTube"
        aria-label="Ver el directo en YouTube"
      >
        <svg viewBox="0 0 28 20" aria-hidden="true">
          <rect width="28" height="20" rx="6" fill="#ff1937" />
          <path d="M11 5.5 19 10 11 14.5Z" fill="#fff" />
        </svg>
        <span>Ver en YouTube</span>
      </a>
      {edit && (
        <button
          aria-label="Editar enlace de YouTube"
          title="Editar enlace de YouTube"
          onClick={edit}
        >
          <Icon name="edit" />
        </button>
      )}
    </div>
  )
}
