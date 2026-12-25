import { Icon } from '../components/shared'
import './prizes.css'

const title = 'Premios del encuentro · ElFrontend'
const description =
  'Conoce los premios de los sorteos del Encuentro de desarrolladores cubanos del 29 de diciembre de 2026.'

export function meta() {
  return [{ title }, { name: 'description', content: description }]
}

const prizes = [
  {
    title: 'ChatGPT Pro',
    description: 'Cuentas o su equivalente en dólares.',
  },
  {
    title: 'API de OpenAI',
    description: 'Dos claves de API con US$100 de crédito cada una.',
  },
  {
    title: 'Asesorías de seguridad',
    description: 'Dos sesiones gratuitas.',
  },
  {
    title: 'Claude Buddies',
    description: 'Figuras impresas en 3D.',
  },
]

export default function Prizes() {
  return (
    <div className="prizesPage">
      <header>
        <a className="brand" href="/">
          ElFrontend
        </a>
        <a className="prizesLink" href="/">
          Volver al encuentro
        </a>
      </header>
      <main className="prizesContent">
        <div className="prizesHero">
          <div>
            <time dateTime="2026-12-29">29 de diciembre de 2026</time>
            <h1>
              Premios del
              <br />
              encuentro
            </h1>
            <a className="prizesCta primary" href="/sorteos">
              Ir a los sorteos <Icon name="right" />
            </a>
          </div>
          <img src="/art/premios.webp" alt="" width="1080" height="604" />
        </div>
        <ul className="prizesList" role="list" aria-label="Premios de los sorteos">
          {prizes.map(({ title, description }) => (
            <li className="prizeTicket" key={title}>
              <div>
                <h2>{title}</h2>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
