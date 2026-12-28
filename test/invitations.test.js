import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Invitations } from '../src/invitations.js'
import { parseList, validateRecipients } from '../src/recipients.js'
import { sendInvitations } from '../src/email.js'

const people = [
  { name: 'Luz & Ana', email: 'ana@example.com' },
  { name: 'Pérez, José', email: 'jose@example.com' },
]

test('Bulk accepts CSV and spreadsheets and catches invalid, oversized and duplicate submissions', () => {
  assert.deepEqual(
    parseList('Nombre,Correo\nLuz & Ana,ANA@example.com\n"Pérez, José",jose@example.com'),
    { people, errors: [] },
  )
  assert.deepEqual(parseList('Ana\tana@example.com\njuan@example.com;Juan').errors, [])
  assert.equal(parseList('Ana,a@example.com\nAna,A@example.com').errors.length, 1)
  assert.equal(
    validateRecipients([null, { name: 'Anon', email: 'abc' }, people[0]]).errors.length,
    2,
  )
  assert.equal(validateRecipients(Array(101).fill(people[0])).errors.length, 1)
  const fullName = 'Á'.repeat(50)
  const email = 'largo@example.com'
  assert.deepEqual(parseList(`${fullName},${email}`), {
    people: [{ name: fullName, email }],
    errors: [],
  })
  assert.match(parseList(`${fullName}z,${email}`).errors[0], /hasta 50 caracteres/)
})

async function batch() {
  const db = new DatabaseSync(':memory:')
  const invitations = new Invitations({
    exec(sql, ...params) {
      const stmt = db.prepare(sql)
      if (stmt.columns().length) return {
        toArray: () => stmt.all(...params),
        one: () => stmt.get(...params),
      }
      return stmt.run(...params)
    },
  })
  const key = crypto.randomUUID()
  const id = crypto.randomUUID()
  const entries = await invitations.create(people, key, id)
  return { db, invitations, entries, key, id }
}

test('Tickets are private, expire, remain stable on retry and identify one voter per email', async () => {
  const { db, invitations, entries, key, id } = await batch()
  const [first, second] = entries
  assert.notEqual(first.ticket, second.ticket)
  assert.equal(await invitations.lookup('bad'), undefined)
  const person = await invitations.lookup(first.ticket)
  assert.equal(person.name, first.name)
  const retry = await invitations.create(people, key, id)
  assert.equal(retry[0].ticket, first.ticket)
  const fresh = await invitations.create([people[0]], key, crypto.randomUUID())
  assert.notEqual(fresh[0].ticket, first.ticket)
  assert.equal(fresh[0].id, first.id)
  assert.equal((await invitations.lookup(fresh[0].ticket)).avatar, person.avatar)
  const stored = JSON.stringify(db.prepare('SELECT * FROM invitations').all())
  assert.ok(!stored.includes(first.ticket) && !stored.includes(first.email))
  db.exec('UPDATE invitations SET expires=0')
  assert.equal(await invitations.lookup(first.ticket), undefined)
  db.close()
})

test('The moderator directory lists one record per invited speaker with contact and attendance', async (t) => {
  const { db, invitations, entries, key } = await batch()
  t.after(() => db.close())
  const [person] = entries
  await invitations.create([person], key, crypto.randomUUID())
  await invitations.create([null], key, crypto.randomUUID(), true)
  invitations.saveBio(person.id, 'Desarrollo aplicaciones')
  invitations.recordJoin(person.id, 1234)
  assert.equal(invitations.speakerStats().invited, 2)
  assert.equal(invitations.speakerStats().joined, 1)
  const rows = invitations.speakersPage(1, 25)
  assert.equal(rows.length, 2)
  const result = rows.find(({ id }) => id === person.id)
  assert.equal(result.email, person.email)
  assert.equal(result.joined, 1234)
  assert.equal(result.bio, 'Desarrollo aplicaciones')
  assert.equal(invitations.speakersPage(2, 25).length, 0)
})

test('Resend receives one personal message per address, retry identifiers stay stable and errors stay private', async () => {
  const { db, entries } = await batch()
  const calls = []
  const fake = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers })
    return Response.json({ data: [{ id: 'one' }, { id: 'two' }] })
  }
  for (let n = 0; n < 2; n++)
    assert.deepEqual(await sendInvitations('test', entries, fake), { sent: [true, true] })
  assert.equal(calls[0].url, 'https://api.resend.com/emails/batch')
  assert.equal(calls[0].headers['Idempotency-Key'], calls[1].headers['Idempotency-Key'])
  calls[0].body.forEach((message, i) => {
    assert.deepEqual(message.to, [entries[i].email])
    assert.ok(message.html.includes('/#invitacion=' + entries[i].ticket))
    assert.ok(!message.html.includes(entries[1 - i].ticket))
    assert.ok(message.text.includes(entries[i].ticket))
    for (const body of [message.text, message.html.replace(/<[^>]+>/g, '')]) {
      assert.ok(body.includes('martes 29 de diciembre de 2026'))
      assert.ok(body.includes('Hora de Cuba'))
      assert.ok(body.includes('10:45 a. m. · Nos vemos en la sala.'))
      assert.ok(body.includes('11:00 a. m. · Comienza el directo.'))
    }
  })
  assert.ok(calls[0].body[0].html.includes('Luz &amp; Ana'))
  assert.deepEqual(
    await sendInvitations('test', entries.slice(0, 1), async (url, init) => {
      assert.equal(url, 'https://api.resend.com/emails')
      assert.deepEqual(JSON.parse(init.body).to, [entries[0].email])
      return Response.json({ id: 'one' })
    }),
    { sent: [true] },
  )
  const failed = await sendInvitations(
    'test',
    entries,
    async () => new Response('sensitive', { status: 403 }),
  )
  assert.ok(failed.error && !failed.error.includes('sensitive'))
  db.close()
})

test('Biographies follow the participant across links and can be cleared or purged', async () => {
  const { db, invitations, entries, key } = await batch()
  try {
    const [{ id }, other] = entries
    assert.equal(invitations.getBio(id), '')
    invitations.saveBio(id, 'Soy desarrolladora')
    const [updated] = await invitations.create([people[0]], key, crypto.randomUUID())
    assert.equal(invitations.getBio(updated.id), 'Soy desarrolladora')
    assert.equal(invitations.getBio(other.id), '')
    invitations.saveBio(id, '')
    assert.equal(invitations.getBio(id), '')
    invitations.saveBio(id, 'Otra biografía')
    invitations.saveBio('moderator', 'Moderación')
    db.exec('UPDATE invitations SET expires=0')
    await invitations.create([people[1]], key, crypto.randomUUID())
    assert.equal(invitations.getBio(id), '')
    assert.equal(invitations.getBio('moderator'), 'Moderación')
  } finally {
    db.close()
  }
})

test('Resending keeps the speaker, completes missing addresses and rejects addresses in use', async (t) => {
  const { db, invitations, entries, key } = await batch()
  t.after(() => db.close())
  const [ana, jose] = entries
  db.exec('UPDATE speaker_contacts SET email=NULL')
  const missing = await invitations.resendRecipients([{ id: ana.id, email: '' }], key)
  assert.match(missing.error, /Revisa el correo de Luz & Ana/)
  const taken = await invitations.resendRecipients([{ id: ana.id, email: jose.email }], key)
  assert.match(taken.error, /ya pertenece a otro ponente/)
  assert.ok((await invitations.resendRecipients([{ id: 'unknown', email: ana.email }], key)).error)

  const { people: fixed } = await invitations.resendRecipients(
    [{ id: ana.id, email: 'nuevo@example.com' }, { id: jose.id, email: jose.email }], key)
  const sent = await invitations.create(fixed, key, crypto.randomUUID())
  assert.deepEqual(sent.map(({ id }) => id), [ana.id, jose.id])
  assert.equal((await invitations.lookup(sent[0].ticket)).name, ana.name)
  assert.equal(await invitations.lookup(ana.ticket), undefined)
  assert.ok(await invitations.lookup(jose.ticket))
  const avatar = (await invitations.lookup(jose.ticket)).avatar
  assert.equal((await invitations.lookup(sent[1].ticket)).avatar, avatar)
  const [again] = await invitations.create(
    [{ name: ana.name, email: 'nuevo@example.com' }], key, crypto.randomUUID())
  assert.equal(again.id, ana.id)

  invitations.recordMail(ana.id, 'Falló', 1234)
  const row = invitations.speakersPage(1, 100).find(({ id }) => id === ana.id)
  assert.equal(row.email, 'nuevo@example.com')
  assert.equal(row.mailError, 'Falló')
  assert.equal(row.attempted, 1234)
  assert.equal(invitations.speakerStats().invited, 2)

  await assert.rejects(invitations.finishRevocations(async () => { throw new Error('Chat unavailable') }))
  const retry = await invitations.resendRecipients([{ id: ana.id, email: 'nuevo@example.com' }], key)
  await invitations.create(retry.people, key, crypto.randomUUID())
  const revoked = []
  await invitations.finishRevocations(async (ids) => revoked.push(...ids))
  await invitations.finishRevocations(async (ids) => revoked.push(...ids))
  assert.deepEqual(revoked, [ana.id])

  const newcomer = [{ name: 'Otra Ana', email: ana.email }]
  const [other] = await invitations.create(newcomer, key, crypto.randomUUID())
  assert.notEqual(other.id, ana.id)
  assert.equal((await invitations.create(newcomer, key, crypto.randomUUID()))[0].id, other.id)
  assert.equal(invitations.speakerStats().invited, 3)
})

test('One rejected address does not block the rest and quota errors are explained', async (t) => {
  const { db, entries } = await batch()
  t.after(() => db.close())
  const invalid = () => Response.json({ name: 'validation_error', message: 'Invalid to' }, { status: 422 })
  const result = await sendInvitations('test', entries, async (url, init) => {
    if (url.endsWith('/batch')) return invalid()
    return JSON.parse(init.body).to[0] === entries[0].email ? invalid() : Response.json({ id: 'two' })
  }, async () => {})
  assert.deepEqual(result.sent, [false, true])
  assert.ok(result.errors[0] && !result.errors[1])
  const quota = await sendInvitations('test', entries, async () =>
    Response.json({ name: 'daily_quota_exceeded' }, { status: 429 }))
  assert.match(quota.error, /cupo/)
})
