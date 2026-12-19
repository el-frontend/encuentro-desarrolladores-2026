import { Icon } from '../components/shared'
import { TourPlayer } from '../components/tour'

const url = 'https://encuentro.elfrontend.com/tour'
const title = 'Cómo participar en el Encuentro de desarrolladores cubanos 2026'
const description =
  'Descubre cómo entrar con tu invitación, pedir la palabra y votar en vivo con la comunidad de ElFrontend.'

export default function Tour() {
  return (
    <div className="tourPage">
      <link rel="canonical" href={url} />
      <meta name="description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="video.other" />
      <meta property="og:image" content={url + '.jpg'} />
      <meta name="twitter:card" content="summary_large_image" />
      <header>
        <a href="/" className="brand">
          ElFrontend
        </a>
        <a href="/" className="flex">
          Ir al encuentro <Icon name="right" />
        </a>
      </header>
      <main>
        <div className="spread">
          <h1>
            ¿Cómo funciona <span>la sala?</span>
          </h1>
          <span className="mono">1:44</span>
        </div>
        <TourPlayer />
        <p>Para participar, abre el enlace personal que recibiste por correo.</p>
      </main>
    </div>
  )
}
