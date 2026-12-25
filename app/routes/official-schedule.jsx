import { YouTube } from '../components/youtube'
import { eventDate, havana, localTime, officialMinute, officialStart, zoneOffset } from '../../src/schedule'
import './official-schedule.css'

const groups = [
  {
    title: 'Norte y Centroamérica',
    countries: [
      {
        code: 'mx', name: 'México',
        cities: [['Ciudad de México', 'America/Mexico_City'], ['Cancún', 'America/Cancun']],
      },
      {
        code: 'us', name: 'Estados Unidos',
        cities: [
          ['Miami', 'America/New_York'], ['Chicago', 'America/Chicago'],
          ['Denver', 'America/Denver'], ['Los Ángeles', 'America/Los_Angeles'],
        ],
      },
      { code: 'pa', name: 'Panamá', cities: [['Ciudad de Panamá', 'America/Panama']] },
    ],
  },
  {
    title: 'Sudamérica',
    countries: [
      {
        code: 'br', name: 'Brasil',
        cities: [
          ['Brasilia y São Paulo', 'America/Sao_Paulo'],
          ['Manaos', 'America/Manaus'],
          ['Rio Branco', 'America/Rio_Branco'],
        ],
      },
      { code: 'ar', name: 'Argentina', cities: [['Buenos Aires', 'America/Argentina/Buenos_Aires']] },
      { code: 'cl', name: 'Chile', cities: [['Santiago', 'America/Santiago']] },
      { code: 'ec', name: 'Ecuador', cities: [['Quito', 'America/Guayaquil']] },
      { code: 'gy', name: 'Guyana', cities: [['Georgetown', 'America/Guyana']] },
      { code: 'sr', name: 'Surinam', cities: [['Paramaribo', 'America/Paramaribo']] },
      { code: 'uy', name: 'Uruguay', cities: [['Montevideo', 'America/Montevideo']] },
    ],
  },
  {
    title: 'Europa y Asia',
    countries: [
      {
        code: 'es', name: 'España',
        cities: [['Madrid', 'Europe/Madrid'], ['Islas Canarias', 'Atlantic/Canary']],
      },
      { code: 'fr', name: 'Francia', cities: [['París', 'Europe/Paris']] },
      { code: 'it', name: 'Italia', cities: [['Roma', 'Europe/Rome']] },
      { code: 'cy', name: 'Chipre', cities: [['Nicosia', 'Asia/Nicosia']] },
      { code: 'ae', name: 'Emiratos Árabes Unidos', cities: [['Dubái', 'Asia/Dubai']] },
    ],
  },
]

export function meta() {
  return [
    { title: 'Horario oficial del encuentro · ElFrontend' },
    { name: 'description', content: 'Martes 29 de diciembre de 2026, 11:00 a. m. en Cuba. Consulta la hora del directo en otros países.' },
  ]
}

function Flag({ code }) {
  return <img className="officialFlag" src={`/flags/${code}.png`} alt="" width="36" height="24" />
}

function CountryTimes({ code, name, cities }) {
  return (
    <li className="countryTime">
      <h4><Flag code={code} /> {name}</h4>
      <dl>
        {cities.map(([city, zone]) => (
          <div key={zone}>
            <dt>{city}</dt>
            <dd><time dateTime={officialStart}>{localTime(officialMinute, zoneOffset(zone)).label}</time></dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

export default function OfficialSchedule() {
  return (
    <div className="officialPage">
      <header>
        <a href="/" className="brand">ElFrontend</a>
        <YouTube />
      </header>
      <main className="officialMain">
        <section className="officialHero" aria-labelledby="officialTitle">
          <div>
            <p>Encuentro de desarrolladores cubanos</p>
            <h1 id="officialTitle">Horario oficial</h1>
            <time dateTime={eventDate}>Martes 29 de diciembre de 2026</time>
          </div>
          <div className="officialStart">
            <span><Flag code="cu" /> Hora de Cuba</span>
            <time dateTime={officialStart}>{localTime(officialMinute, zoneOffset(havana)).label}</time>
          </div>
        </section>
        <section className="worldTimes" aria-labelledby="worldTimesTitle">
          <h2 id="worldTimesTitle">Horarios por país</h2>
          <div className="worldTimeGroups">
            {groups.map(({ title, countries }) => (
              <section className="worldTimeGroup" key={title}>
                <h3>{title}</h3>
                <ul role="list">
                  {countries.map((country) => <CountryTimes key={country.code} {...country} />)}
                </ul>
              </section>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
