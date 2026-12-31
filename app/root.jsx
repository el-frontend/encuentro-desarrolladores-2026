import { useContext } from 'react'
import { Link, Links, Meta, Outlet, Scripts } from 'react-router'
import { Nonce } from './nonce'
import { ModerationProvider } from './moderation'
import './styles.css'

export function meta() {
  return [{ title: 'ElFrontend · Encuentro de desarrolladores cubanos' }]
}

export function Layout({ children }) {
  const nonce = useContext(Nonce)
  return (
    <html lang="es">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <Meta />
        <link rel="icon" href="/art/logo.svg" />
        <meta name="theme-color" content="#101012" />
        <link rel="preload" href="/fonts/BarlowCondensed_700Bold.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/SpaceGrotesk_400Regular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <Links />
      </head>
      <body>
        {children}
        <Scripts nonce={nonce} />
        {import.meta.env.PROD && (
          <script
            type="module"
            nonce={nonce}
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon='{"token": "2c231a3e381e435b8b63d2a18f1954bd"}'
          />
        )}
      </body>
    </html>
  )
}
export default function App() {
  return <ModerationProvider><Outlet /></ModerationProvider>
}
export function ErrorBoundary() {
  return (
    <main>
      <section className="panel">
        <h1>Esta página no está disponible</h1>
        <Link to="/" reloadDocument>
          Volver al encuentro
        </Link>
      </section>
    </main>
  )
}
