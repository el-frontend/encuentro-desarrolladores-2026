import { randomIndex } from './random.js'
import { label } from './state.js'

// One stop per winner, including a short hold before the next scroll.
export const spinMs = 4500
export const stopMs = 1500
export const drawMs = (count) => count * (spinMs + stopMs) - stopMs

export function publicTicket({ number, contact }) {
  const [local, domain] = contact.split('@')
  const characters = Array.from(local.replace(/[\p{Cc}\p{Bidi_Control}]/gu, '*'))
  const visible = Math.min(6, characters.length - 1)
  const prefix = characters.slice(0, Math.ceil(visible / 2)).join('')
  const suffix = characters.slice(characters.length - Math.floor(visible / 2)).join('')
  return { number, email: prefix + '*****' + suffix + '@' + domain }
}

export class Raffles {
  constructor(sql) {
    this.sql = sql
    sql.exec(`CREATE TABLE IF NOT EXISTS raffle_pool (
      number INTEGER PRIMARY KEY, participant TEXT NOT NULL UNIQUE, contact TEXT NOT NULL
    )`)
    sql.exec(`CREATE TABLE IF NOT EXISTS raffle_draws (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1, winnerCount INTEGER NOT NULL CHECK(winnerCount>0), status TEXT NOT NULL DEFAULT 'draft',
      preview INTEGER NOT NULL DEFAULT 0, spunAt INTEGER, entrants INTEGER, winners TEXT
    )`)
    sql.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS one_live_draw ON raffle_draws(status) WHERE status='active'",
    )
    sql.exec(
      'CREATE TABLE IF NOT EXISTS raffle_signup (id INTEGER PRIMARY KEY CHECK (id=1), enabled INTEGER NOT NULL)',
    )
  }

  registration() {
    const [row] = this.sql
      .exec(
        `SELECT COUNT(*) AS count,
      (SELECT enabled FROM raffle_signup WHERE id=1) AS enabled FROM raffle_pool`,
      )
      .toArray()
    return { count: row.count, open: !!row.enabled }
  }

  registrationsPage(page, size) {
    return this.sql.exec(
      'SELECT number, contact FROM raffle_pool ORDER BY number LIMIT ? OFFSET ?',
      size + 1, (page - 1) * size,
    ).toArray()
  }

  entry(participant) {
    const [row] = this.sql
      .exec('SELECT number, contact FROM raffle_pool WHERE participant=?', participant)
      .toArray()
    if (row) return publicTicket(row)
  }

  enter({ participant, contact }) {
    if (!this.registration().open) return { error: 'La inscripción está cerrada.' }
    const added = !!this.sql.exec(
      'INSERT OR IGNORE INTO raffle_pool (participant, contact) VALUES (?,?)',
      participant,
      contact,
    ).rowsWritten
    return { entry: this.entry(participant), added }
  }

  // Only the moderator gets the catalog, including contact details for delivery.
  catalog() {
    return this.sql
      .exec('SELECT * FROM raffle_draws ORDER BY rowid DESC')
      .toArray()
      .map(({ winners, ...draw }) => ({ ...draw, winners: JSON.parse(winners || '[]') }))
  }

  active() {
    const [row] = this.sql
      .exec(
        "SELECT id,title,description,winnerCount,preview,spunAt,entrants,winners FROM raffle_draws WHERE status='active'",
      )
      .toArray()
    if (!row) return null
    const { winners, entrants, ...draw } = row
    // Tickets are append-only. Late arrivals are eligible starting with the next prize.
    const tickets = this.sql
      .exec('SELECT number FROM raffle_pool WHERE number<=? ORDER BY number', entrants)
      .toArray()
    return {
      ...draw,
      count: entrants,
      tickets,
      winners: JSON.parse(winners).map(({ number }) => ({ number })),
    }
  }

  // Called synchronously inside the room's storage transaction.
  manage(event, preview, now = Date.now()) {
    const { action, id } = event
    if (action === 'registration') {
      if (typeof event.open !== 'boolean') return 'Estado de inscripción inválido.'
      this.sql.exec(
        'INSERT OR REPLACE INTO raffle_signup (id,enabled) VALUES (1,?)',
        Number(event.open),
      )
      return
    }
    if (action === 'create' || action === 'edit') {
      const title = label(event.title, 64)
      const description = label(
        typeof event.description === 'string' ? event.description.replace(/\s+/g, ' ') : '',
        240,
      )
      const { winnerCount } = event
      if (!title || !description) return 'Revisa el título y la descripción.'
      if (!Number.isSafeInteger(winnerCount) || winnerCount < 1)
        return 'La cantidad de ganadores debe ser un número entero positivo.'
      if (action === 'create') {
        this.sql.exec(
          'INSERT INTO raffle_draws (id,title,description,winnerCount) VALUES (?,?,?,?)',
          crypto.randomUUID(),
          title,
          description,
          winnerCount,
        )
      } else if (
        typeof id !== 'string' ||
        !Number.isSafeInteger(event.version) ||
        !this.sql.exec(
          "UPDATE raffle_draws SET title=?, description=?, winnerCount=?, version=version+1 WHERE id=? AND version=? AND status='draft'",
          title,
          description,
          winnerCount,
          id,
          event.version,
        ).rowsWritten
      )
        return 'El sorteo cambió. Cancela la edición y vuelve a abrirlo.'
      return
    }
    if (typeof id !== 'string') return 'Elige un sorteo.'
    if (action === 'launch') {
      if (event.preview !== preview) return 'El modo de la sala cambió. Revisa el sorteo.'
      if (this.sql.exec("SELECT id FROM raffle_draws WHERE status='active'").toArray().length)
        return 'Termina el sorteo activo antes de lanzar otro.'
      const [draft] = this.sql
        .exec("SELECT winnerCount,version FROM raffle_draws WHERE id=? AND status='draft'", id)
        .toArray()
      if (!draft) return 'Este sorteo ya se lanzó o no existe.'
      if (event.version !== draft.version)
        return 'El sorteo cambió. Revisa los datos antes de confirmar.'
      const pool = this.sql
        .exec('SELECT number,contact FROM raffle_pool ORDER BY number')
        .toArray()
      if (pool.length < draft.winnerCount)
        return 'Faltan participantes verificados para este sorteo.'
      const entrants = pool.length
      const winners = []
      for (let i = 0; i < draft.winnerCount; i++) {
        const index = randomIndex(pool.length)
        winners.push(pool[index])
        pool[index] = pool[pool.length - 1]
        pool.pop()
      }
      const updated = this.sql.exec(
        `UPDATE raffle_draws SET status='active', preview=?, spunAt=?, entrants=?, winners=?
          WHERE id=? AND status='draft' AND winners IS NULL`,
        Number(preview),
        now,
        entrants,
        JSON.stringify(winners),
        id,
      )
      if (!updated.rowsWritten) return 'Este sorteo ya se lanzó.'
      return
    }
    if (action === 'finish') {
      const update = this.sql.exec(
        `UPDATE raffle_draws SET status='finished' WHERE id=? AND status='active'
          AND spunAt + winnerCount * ? - ? <= ?`,
        id,
        spinMs + stopMs,
        stopMs,
        now,
      )
      if (update.rowsWritten) return
    }
    return 'Esa acción ya no está disponible.'
  }

  endRehearsal() {
    // Only rehearsal copies return to the draft list. Real registrations never reset.
    this.sql.exec(`UPDATE raffle_draws SET id=lower(hex(randomblob(16))), preview=0,
      status='draft', winners=NULL, spunAt=NULL, entrants=NULL WHERE preview=1`)
  }
}
