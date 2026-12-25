import { EmailCodes, invalid, sendCode } from './email-codes.js'
import { validMinute } from './schedule.js'

export const pollPath = '/horario/voto'
export function pollRequest(request, env) {
  const url = new URL(request.url)
  const size = Number(request.headers.get('content-length'))
  if (
    request.method !== 'POST' ||
    request.headers.get('origin') !== url.origin ||
    request.headers.get('content-type') !== 'application/json' ||
    !(size > 0 && size <= 1600)
  )
    return new Response(null, { status: 403 })
  return env.EVENT.getByName('horario-2026').fetch(request)
}

export class SchedulePoll {
  constructor(sql) {
    this.sql = sql
    this.codes = new EmailCodes(
      sql,
      'schedule',
      () =>
        this.paused() && {
          error: 'El envío de códigos está en pausa. Vuelve a intentarlo más tarde.',
          paused: true,
        },
    )
    sql.exec(
      'CREATE TABLE IF NOT EXISTS schedule_delivery (id INTEGER PRIMARY KEY CHECK (id=1), paused INTEGER NOT NULL)',
    )
    sql.exec(`CREATE TABLE IF NOT EXISTS schedule_votes (
      participant TEXT PRIMARY KEY, minute INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 1439)
    )`)
  }

  paused() {
    return !!this.sql.exec('SELECT paused FROM schedule_delivery WHERE id=1').toArray()[0]
      ?.paused
  }

  delivery() {
    return { ...this.codes.usage(), paused: this.paused() }
  }

  async submit(body, source, key, send) {
    const { action, minute } = body
    if (!validMinute(minute)) return { error: 'Elige un horario válido.' }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (action === 'code') return this.codes.issue(email, minute, source, key, send)
    if (action !== 'vote') return invalid
    const verified = await this.codes.consume(body, email, minute, key)
    if (!verified) return invalid
    // Even two different verified challenges cannot overwrite the first ballot.
    const { participant } = verified
    const inserted = this.sql.exec(
      'INSERT OR IGNORE INTO schedule_votes (participant,minute) VALUES (?,?)',
      participant,
      minute,
    )
    if (inserted.rowsWritten) return { minute }
    const [original] = this.sql
      .exec('SELECT minute FROM schedule_votes WHERE participant=?', participant)
      .toArray()
    return { minute: original.minute, duplicate: true }
  }

  results() {
    return this.sql
      .exec(
        'SELECT minute, COUNT(*) AS votes FROM schedule_votes GROUP BY minute ORDER BY minute',
      )
      .toArray()
  }

  async handle(request, env, checkHost) {
    const reply = (data, status = data.error ? 400 : 200) =>
      Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
    const body = await request.json().catch(() => null)
    if (!body || !(env.HOST_KEY?.length >= 24))
      return reply({ error: 'Encuesta no disponible.' })
    if (body.action === 'results' || body.action === 'delivery') {
      if (typeof body.key !== 'string' || body.key.length > 512)
        return reply({ error: 'Clave de moderación incorrecta.' }, 403)
      const { ok, retryAfter } = await checkHost(body.key)
      if (retryAfter)
        return Response.json({ error: 'Demasiados intentos. Vuelve a intentarlo más tarde.' }, {
          status: 429,
          headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfter) },
        })
      if (!ok) return reply({ error: 'Clave de moderación incorrecta.' }, 403)
      if (body.action === 'delivery') {
        if (typeof body.paused !== 'boolean') return reply({ error: 'Estado inválido.' })
        this.sql.exec(
          'INSERT OR REPLACE INTO schedule_delivery (id, paused) VALUES (1, ?)',
          Number(body.paused),
        )
      }
      return reply({ rows: this.results(), delivery: this.delivery() })
    }
    const url = new URL(request.url)
    const local = url.protocol === 'http:' && env.POLL_LOCAL_CODES === '1'
    if (body.action === 'code' && !local && !env.RESEND_API_KEY)
      return reply({ error: 'El envío de códigos aún no está disponible.' }, 503)
    const result = await this.submit(
      body,
      request.headers.get('CF-Connecting-IP') || 'local',
      env.HOST_KEY,
      (email, code) =>
        sendCode(
          env,
          email,
          code,
          local,
          'Tu código para votar el horario del encuentro de ElFrontend',
          'encuesta',
        ),
    )
    if (result.retryAfter)
      return Response.json(result, {
        status: 429,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': String(result.retryAfter) },
      })
    if (result.paused) return reply(result, 503)
    return reply(result)
  }
}
