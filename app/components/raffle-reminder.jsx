import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { eventElapsed, rafflePlan } from '../../src/raffle-plan'
import { useModeration } from '../moderation'
import { Icon } from './shared'
import './raffle-reminder.css'

export function RaffleReminder({ room }) {
  const { state, catalog, offset, registration, status, round, raffle } = room
  const { remindersPausedUntil, postpone } = useModeration()
  const [now, setNow] = useState(Date.now)
  const enabled = !state.preview && state.running && !status && !round && !raffle
  useEffect(() => {
    if (!enabled) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [enabled])
  if (!enabled || now < remindersPausedUntil) return null

  const minute = eventElapsed(state, now + offset) / 60_000
  const draw = rafflePlan(state, catalog).find((item) =>
    item.status === 'draft' && item.minute <= minute &&
    item.winnerCount <= (registration?.count ?? 0),
  )
  if (!draw) return null
  return (
    <div className="raffleReminder">
      <div className="raffleReminderMessage" role="status">
        <Icon name="wheel" />
        <div>
          <strong>Es buen momento para un sorteo</strong>
          <p>{draw.title} · Previsto para el minuto {draw.minute}</p>
        </div>
      </div>
      <div className="raffleReminderActions">
        <button type="button" className="ghost" onClick={postpone}>
          En 5 minutos
        </button>
        <Link className="primary" to={'/dashboard?seccion=sorteos&premio=' + encodeURIComponent(draw.id)}
          onClick={postpone}>
          Ver sorteo
        </Link>
      </div>
    </div>
  )
}
