import { startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'
import { Nonce } from './nonce'

// Resolve old capture links before establishing a new WebSocket session.
if (location.pathname === '/' && location.hash === '#screen') {
  location.replace('/screen')
} else {
  const nonce = document.querySelector('script[nonce]')?.nonce
  startTransition(() =>
    hydrateRoot(
      document,
      <Nonce.Provider value={nonce}>
        <HydratedRouter />
      </Nonce.Provider>,
    ),
  )
}
