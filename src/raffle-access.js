import { digest } from './invitations.js'
import { EmailCodes, invalid, sendCode } from './email-codes.js'
import { Raffles } from './raffles.js'

export { mailbox } from './email-codes.js'

const sessionSeconds = 12 * 3600
const emailOf = (body) =>
  typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
const closed = { error: 'La inscripción está cerrada.' }

export class RaffleAccess {
  constructor(sql, raffles = new Raffles(sql)) {
    this.sql = sql
    this.raffles = raffles
    this.codes = new EmailCodes(
      sql,
      'raffle',
      (context) => context === 'pool' && !raffles.registration().open && closed,
    )
    sql.exec(`CREATE TABLE IF NOT EXISTS raffle_logins (
      token TEXT PRIMARY KEY, participant TEXT NOT NULL, expires INTEGER NOT NULL
    )`)
  }

  async session(cookieHeader) {
    const token = cookieHeader?.match(/(?:^|;\s*)raffle=([a-f0-9-]{36})(?:;|$)/)?.[1]
    if (!token) return
    return this.sql.exec(
      'SELECT participant, expires FROM raffle_logins WHERE token=? AND expires>?',
      await digest(token),
      Date.now(),
    ).toArray()[0]
  }

  async requestCode(body, source, key, send, context = 'pool') {
    return this.codes.issue(emailOf(body), context, source, key, send)
  }

  async verify(body, key, storage, context = 'pool') {
    const contact = emailOf(body)
    const token = crypto.randomUUID()
    const hash = await digest(token)
    const row = await this.codes.consume(body, contact, context, key)
    if (!row) return invalid
    return storage.transactionSync(() => {
      const result = context === 'chat'
        ? { entry: this.raffles.entry(row.participant), added: false }
        : this.raffles.enter({ participant: row.participant, contact })
      if (result.error) return result
      if (!result.entry) return { error: 'Ese correo no está inscrito en el sorteo.' }
      this.sql.exec(
        'INSERT INTO raffle_logins VALUES (?,?,?)',
        hash,
        row.participant,
        Date.now() + sessionSeconds * 1000,
      )
      return { token, ...result }
    })
  }

  async handle(request, env, storage, broadcast) {
    const body = await request.json().catch(() => null)
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    function reply(data, status = data.error ? 400 : 200) {
      if (data.retryAfter) {
        headers.set('Retry-After', String(data.retryAfter))
        status = 429
      }
      return Response.json(data, { headers, status })
    }
    if (!body || !(env.HOST_KEY?.length >= 24))
      return reply({ error: 'Acceso no disponible.' })
    const local = new URL(request.url).protocol === 'http:' && env.RAFFLE_LOCAL_CODES === '1'
    if (body.action === 'me') {
      const user = await this.session(request.headers.get('Cookie'))
      return reply(user ? { entry: this.raffles.entry(user.participant) } : {})
    }
    const chat = body.action === 'chat-code' || body.action === 'chat-verify'
    const context = chat ? 'chat' : 'pool'
    if (!chat && !this.raffles.registration().open) return reply(closed, 403)
    if (body.action === 'code' || body.action === 'chat-code') {
      if (!local && !env.RESEND_API_KEY)
        return reply(
          { error: 'El envío de códigos aún no está disponible. Avisa al moderador.' },
          503,
        )
      return reply(
        await this.requestCode(
          body,
          request.headers.get('CF-Connecting-IP') || 'local',
          env.HOST_KEY,
          (email, code) => {
            broadcast(true)
            return sendCode(
              env,
              email,
              code,
              local,
              chat ? 'Tu código para el chat de ElFrontend' : 'Tu código para los sorteos de ElFrontend',
              'sorteo',
            )
          },
          context,
        ),
      )
    }
    if (body.action !== 'verify' && body.action !== 'chat-verify') return reply(invalid)
    const result = await this.verify(body, env.HOST_KEY, storage, context)
    if (result.error) return reply(result)
    this.sql.exec('DELETE FROM raffle_logins WHERE expires<=?', Date.now())
    headers.set(
      'Set-Cookie',
      `raffle=${result.token}; Max-Age=${sessionSeconds}; Path=/sorteos; HttpOnly; SameSite=Strict${local ? '' : '; Secure'}`,
    )
    if (result.added) broadcast()
    return reply({ entry: result.entry })
  }
}
