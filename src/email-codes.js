import { signer } from './invitations.js'
import { randomIndex } from './random.js'

const minute = 60_000
const dayMs = 24 * 60 * minute
const dailyLimit = 50
const codeAttempts = 5
const uuidV4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

function nextSend(rows, limit, duration) {
  return rows.length >= limit ? rows[limit - 1].issued + duration : 0
}

export const invalid = {
  error: 'Código incorrecto o vencido. Revisa el correo o pide otro código.',
}

export function mailbox(email) {
  const [local, domain] = email.trim().toLowerCase().split('@')
  if (domain === 'gmail.com' || domain === 'googlemail.com')
    return local.split('+')[0].replaceAll('.', '') + '@gmail.com'
  return local.split('+')[0] + '@' + domain
}

export async function sendCode(env, email, code, local, subject, kind) {
  if (!env.RESEND_API_KEY) {
    if (!local) return false
    console.info('Código local de ' + kind + ':', code)
    return true
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'ElFrontend <encuentro@elfrontend.com>',
        to: [email],
        subject,
        text: `Tu código de verificación es ${code}. Caduca en 10 minutos. No lo compartas. Si no has pedido este código, ignora este correo.`,
      }),
      signal: AbortSignal.timeout(15000),
    })
    return res.ok
  } catch {
    return false
  }
}

export class EmailCodes {
  constructor(sql, scope, blockedReason) {
    this.sql = sql
    this.scope = scope
    this.blockedReason = blockedReason
    // The scope is a server constant, never a request field.
    if (!/^[a-z]+$/.test(scope)) throw new Error('Invalid code namespace')
    this.table = scope + '_codes'
    sql.exec(`CREATE TABLE IF NOT EXISTS ${this.table} (
      challenge TEXT PRIMARY KEY, participant TEXT NOT NULL, source TEXT NOT NULL,
      proof TEXT NOT NULL, issued INTEGER NOT NULL, remaining INTEGER NOT NULL
    )`)
  }

  async issue(email, context, source, key, send) {
    if (
      email.length > 254 ||
      !/^[^\s@+<>,;]+[^\s@<>,;]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) ||
      mailbox(email).startsWith('@')
    )
      return { error: 'Revisa el correo.' }
    const sign = await signer(key)
    const participant = await sign([this.scope, mailbox(email)])
    const ip = await sign(['source', source])
    const challenge = crypto.randomUUID()
    const code = String(randomIndex(1_000_000)).padStart(6, '0')
    const proof = await sign([challenge, context, email, code])
    const now = Date.now()
    const { sql, table } = this
    // The limit check and reservation run together in the same Durable Object turn.
    // Never await delivery before recording the attempt, even for failed sends.
    const blocked = this.blockedReason?.(context) || this.checkLimit(now, ip, participant)
    if (blocked) return blocked
    sql.exec(
      `INSERT INTO ${table} VALUES (?,?,?,?,?,?)`,
      challenge,
      participant,
      ip,
      proof,
      now,
      codeAttempts,
    )
    if (!(await send(email, code))) {
      sql.exec(`UPDATE ${table} SET remaining=0 WHERE challenge=?`, challenge)
      return { error: 'No pudimos enviar el correo. Inténtalo en un minuto.' }
    }
    return { challenge }
  }

  usage() {
    const [{ used }] = this.sql
      .exec(`SELECT COUNT(*) AS used FROM ${this.table} WHERE issued>?`, Date.now() - dayMs)
      .toArray()
    return { used, limit: dailyLimit }
  }

  checkLimit(now, ip, participant) {
    this.sql.exec(`DELETE FROM ${this.table} WHERE issued<=?`, now - dayMs)

    // The table is bounded by the daily budget. Newest first also handles attempts
    // from before this policy was deployed, when higher limits were in effect.
    const attempts = this.sql
      .exec(`SELECT issued, source, participant FROM ${this.table} ORDER BY issued DESC`)
      .toArray()
    const network = attempts.filter((row) => row.source === ip)
    const mailbox = attempts.filter((row) => row.participant === participant)
    const retryAt = Math.max(
      nextSend(attempts, dailyLimit, dayMs),
      nextSend(attempts, 10, minute),
      nextSend(network, 2, 10 * minute),
      nextSend(mailbox, 2, dayMs),
      nextSend(mailbox, 1, minute),
    )
    if (retryAt <= now) return
    const retryAfter = Math.ceil((retryAt - now) / 1000)
    const minutes = Math.ceil(retryAfter / 60)
    const wait =
      minutes >= 120
        ? Math.ceil(minutes / 60) + ' horas'
        : minutes === 1
          ? 'un minuto'
          : minutes + ' minutos'
    return {
      error: `Se alcanzó el límite de envíos. Inténtalo de nuevo en ${wait}.`,
      retryAfter,
    }
  }

  async consume({ challenge, code }, email, context, key) {
    if (
      typeof challenge !== 'string' || !uuidV4.test(challenge) ||
      typeof code !== 'string' || !/^\d{6}$/.test(code)
    )
      return
    const sign = await signer(key)
    const proof = await sign([challenge, context, email, code])
    const { sql, table } = this
    const [row] = sql
      .exec(
        `UPDATE ${table} SET remaining=remaining-1
       WHERE challenge=? AND remaining>0 AND issued>? RETURNING participant, proof`,
        challenge,
        Date.now() - 10 * minute,
      )
      .toArray()
    if (!row || row.proof !== proof) return
    sql.exec(`UPDATE ${table} SET remaining=0 WHERE participant=?`, row.participant)
    return row
  }
}
