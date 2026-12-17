import { useContext } from 'react'
import { Links, Outlet, Scripts, Link } from 'react-router'
import { Nonce } from './nonce'
import './styles.css'

export function Layout({ children }) {
  const nonce = useContext(Nonce)
  return (
    <html lang="es">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>ElFrontend · Encuentro de desarrolladores cubanos</title>
        <link rel="icon" href="/art/logo.svg" />
        <meta name="theme-color" content="#101012" />
        <Links />
      </head>
      <body>
        {children}
        <Scripts nonce={nonce} />
      </body>
    </html>
  )
}
export default function App() {
  return <Outlet />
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
