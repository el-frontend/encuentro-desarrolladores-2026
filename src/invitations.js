import { timingSafeEqual } from 'node:crypto'
import { moderator } from './state.js'
import { maxInvites, validateRecipients } from './recipients.js'

const encoder = new TextEncoder()
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
export const digest = async (value) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))

export async function signer(key) {
  const secret = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return async (fields) =>
    hex(
      new Uint8Array(
        await crypto.subtle.sign('HMAC', secret, encoder.encode(JSON.stringify(fields))),
      ),
    )
}

export function hostMatches(value, key) {
  if (typeof key !== 'string' || key.length < 24 || typeof value !== 'string') return false
  const left = encoder.encode(value)
  const right = encoder.encode(key)
  return left.length === right.length && timingSafeEqual(left, right)
}

export class Invitations {
  constructor(sql) {
    this.sql = sql
    sql.exec(
      'CREATE TABLE IF NOT EXISTS avatars (participant TEXT PRIMARY KEY, code INTEGER NOT NULL)',
    )
    sql.exec(
      'CREATE TABLE IF NOT EXISTS biographies (participant TEXT PRIMARY KEY, bio TEXT NOT NULL)',
    )
    sql.exec(`CREATE TABLE IF NOT EXISTS invitations (
      digest TEXT PRIMARY KEY, participant TEXT NOT NULL, name TEXT NOT NULL,
      screen INTEGER NOT NULL, expires INTEGER NOT NULL
    )`)
    sql.exec(`CREATE TABLE IF NOT EXISTS speaker_contacts (
      participant TEXT PRIMARY KEY, email TEXT, joined INTEGER
    )`)
    sql.exec(`CREATE TABLE IF NOT EXISTS speaker_mail (
      participant TEXT PRIMARY KEY, attempted INTEGER NOT NULL, error TEXT
    )`)
    sql.exec('CREATE TABLE IF NOT EXISTS speaker_revocations (participant TEXT PRIMARY KEY)')
  }

  // Revocations stay pending until every connection is closed, so a retry can finish them.
  async finishRevocations(disconnect) {
    const ids = this.sql.exec('SELECT participant FROM speaker_revocations').toArray()
      .map(({ participant }) => participant)
    if (!ids.length) return
    await disconnect(ids)
    for (const id of ids) this.sql.exec('DELETE FROM speaker_revocations WHERE participant=?', id)
  }

  recordJoin(id, now = Date.now()) {
    this.sql.exec(`INSERT INTO speaker_contacts (participant, joined) VALUES (?,?)
      ON CONFLICT(participant) DO UPDATE SET joined=excluded.joined`, id, now)
  }

  recordMail(id, error, now = Date.now()) {
    this.sql.exec('INSERT OR REPLACE INTO speaker_mail (participant, attempted, error) VALUES (?,?,?)',
      id, now, error)
  }

  // Keep each speaker's identity, even when the moderator corrects their address.
  async resendRecipients(rows, key, now = Date.now()) {
    if (!rows.length || rows.length > maxInvites)
      return { error: `Selecciona entre 1 y ${maxInvites} ponentes.` }
    const sign = await signer(key)
    const people = []
    for (const row of rows) {
      const id = typeof row?.id === 'string' ? row.id : ''
      const [speaker] = this.sql.exec(`SELECT name FROM invitations
        WHERE participant=? AND screen=0 AND expires>? ORDER BY rowid DESC LIMIT 1`, id, now).toArray()
      const [contact] = this.sql.exec('SELECT email FROM speaker_contacts WHERE participant=?', id).toArray()
      if (!speaker) return { error: 'Un ponente ya no tiene una invitación vigente. Vuelve a invitarlo.' }
      const { people: [person] } = validateRecipients([{ name: speaker.name, email: row.email }])
      if (!person) return { error: `Revisa el correo de ${speaker.name}.` }
      const derived = (await sign(['participant', person.email])).slice(0, 32)
      const [taken] = this.sql.exec(`SELECT 1 FROM speaker_contacts WHERE email=? AND participant!=?
        UNION ALL SELECT 1 FROM invitations LEFT JOIN speaker_contacts USING (participant)
          WHERE participant=? AND participant!=? AND email IS NULL LIMIT 1`,
      person.email, id, derived, id).toArray()
      if (taken || people.some((other) => other.id === id || other.email === person.email))
        return { error: `El correo de ${speaker.name} ya pertenece a otro ponente.` }
      people.push({ ...person, id, replaces: contact?.email ? contact.email !== person.email : derived !== id })
    }
    return { people }
  }

  speakerStats(now = Date.now()) {
    return this.sql.exec(`SELECT COUNT(DISTINCT invitations.participant) AS invited,
      COUNT(DISTINCT CASE WHEN joined IS NOT NULL THEN invitations.participant END) AS joined
      FROM invitations LEFT JOIN speaker_contacts USING (participant)
      WHERE screen=0 AND expires>?`, now).one()
  }

  speakersPage(page, size, now = Date.now()) {
    return this.sql.exec(`WITH latest AS (
      SELECT MAX(rowid) AS rowid FROM invitations WHERE screen=0 AND expires>? GROUP BY participant
    ) SELECT i.participant AS id, i.name, i.expires, c.email, c.joined, a.code AS avatar, b.bio,
      m.attempted, m.error AS mailError
      FROM latest JOIN invitations i ON i.rowid=latest.rowid
      LEFT JOIN speaker_contacts c USING (participant)
      LEFT JOIN avatars a USING (participant)
      LEFT JOIN biographies b USING (participant)
      LEFT JOIN speaker_mail m USING (participant)
      ORDER BY i.name COLLATE NOCASE, i.participant LIMIT ? OFFSET ?`,
    now, size + 1, (page - 1) * size).toArray()
  }

  getBio(id) {
    return (
      this.sql.exec('SELECT bio FROM biographies WHERE participant = ?', id).toArray()[0]?.bio ??
      ''
    )
  }

  saveBio(id, bio) {
    if (bio)
      this.sql.exec(
        'INSERT OR REPLACE INTO biographies (participant, bio) VALUES (?, ?)',
        id,
        bio,
      )
    else this.sql.exec('DELETE FROM biographies WHERE participant = ?', id)
  }

  async participantFor(email, sign) {
    const known = this.sql.exec('SELECT participant FROM speaker_contacts WHERE email=?', email).toArray()[0]
    if (known) return known.participant
    const derived = (await sign(['participant', email])).slice(0, 32)
    // A corrected address no longer belongs to the speaker it was first used for.
    const [reassigned] = this.sql.exec(
      'SELECT 1 FROM speaker_contacts WHERE participant=? AND email IS NOT NULL', derived).toArray()
    return reassigned ? crypto.randomUUID().replaceAll('-', '') : derived
  }

  async create(people, key, batch, spectator = false) {
    const sign = await signer(key)
    // The same batch can be retried without changing the links. A new batch
    // creates new links, but the same email still gets only one ballot.
    const entries = await Promise.all(
      people.map(async (person) => {
        const id = person ? person.id ?? (await this.participantFor(person.email, sign)) : crypto.randomUUID()
        const ticket = await sign(['invitation', batch, id, person?.name])
        return { ...person, id, ticket, hash: await digest(ticket) }
      }),
    )
    const now = Date.now()
    this.sql.exec('DELETE FROM invitations WHERE expires <= ?', now)
    this.sql.exec('DELETE FROM speaker_contacts WHERE participant NOT IN (SELECT participant FROM invitations)')
    this.sql.exec('DELETE FROM speaker_mail WHERE participant NOT IN (SELECT participant FROM invitations)')
    this.sql.exec(
      'DELETE FROM avatars WHERE participant NOT IN (SELECT participant FROM invitations)',
    )
    this.sql.exec(
      'DELETE FROM biographies WHERE participant != ? AND participant NOT IN (SELECT participant FROM invitations)',
      'moderator',
    )
    const avatars = new Map(
      this.sql
        .exec('SELECT participant, code FROM avatars')
        .toArray()
        .map((row) => [row.participant, row.code]),
    )
    const used = new Set(avatars.values())
    used.add(moderator.avatar)
    for (const { hash, id, name, email, replaces } of entries) {
      if (replaces) {
        // Whoever received the link at the previous address loses access.
        this.sql.exec('DELETE FROM invitations WHERE participant=?', id)
        this.sql.exec('UPDATE speaker_contacts SET joined=NULL WHERE participant=?', id)
        this.sql.exec('INSERT OR IGNORE INTO speaker_revocations (participant) VALUES (?)', id)
      }
      if (name && !avatars.has(id)) {
        let code = crypto.getRandomValues(new Uint16Array(1))[0] & 4095
        while (used.size < 4096 && used.has(code)) code = (code + 1) % 4096
        used.add(code)
        this.sql.exec('INSERT INTO avatars (participant, code) VALUES (?, ?)', id, code)
      }
      this.sql.exec(
        'INSERT OR IGNORE INTO invitations (digest, participant, name, screen, expires) VALUES (?, ?, ?, ?, ?)',
        hash,
        id,
        name || '',
        name ? 0 : spectator ? 2 : 1,
        now + 30 * 86400_000,
      )
      if (email) this.sql.exec(`INSERT INTO speaker_contacts (participant, email) VALUES (?,?)
        ON CONFLICT(participant) DO UPDATE SET email=excluded.email`, id, email)
    }
    return entries
  }

  async lookup(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return
    const [ticket] = this.sql
      .exec(
        'SELECT participant AS id, name, screen, expires, code AS avatar FROM invitations LEFT JOIN avatars USING (participant) WHERE digest = ? AND expires > ?',
        await digest(token),
        Date.now(),
      )
      .toArray()
    // The existing screen column stores 0 for participants, 1 for OBS and 2 for spectators.
    if (ticket) return { ...ticket, screen: ticket.screen === 1, spectator: ticket.screen === 2 }
  }
}
