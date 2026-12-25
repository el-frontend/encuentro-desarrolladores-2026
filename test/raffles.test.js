import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Raffles, drawMs, publicTicket } from '../src/raffles.js'
import { mailbox, RaffleAccess } from '../src/raffle-access.js'

function room(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const sql = {
    exec(query, ...args) {
      const stmt = db.prepare(query)
      if (stmt.columns().length) {
        const rows = stmt.all(...args).map((row) => ({ ...row }))
        return { toArray: () => rows }
      }
      return { rowsWritten: stmt.run(...args).changes }
    },
  }
  const raffle = new Raffles(sql)
  const access = new RaffleAccess(sql)
  return { db, sql, raffle, access }
}

const prize = { action: 'create', title: 'Premio', description: 'Suscripción', winnerCount: 2 }
const ana = { participant: 'a', contact: 'ana@example.com' }
const luis = { participant: 'b', contact: 'luis@example.com' }
const open = { action: 'registration', open: true }
const storage = { transactionSync: (fn) => fn() }

test('Public tickets keep the domain and hide part of even a short mailbox name', () => {
  const examples = [
    ['elfrontendoficial@gmail.com', 'elf*****ial@gmail.com'],
    ['a@example.com', '*****@example.com'],
    ['lucia@example.com', 'lu*****ia@example.com'],
    ['a.burns+dev@example.org', 'a.b*****dev@example.org'],
  ]
  for (const [contact, email] of examples)
    assert.deepEqual(publicTicket({ number: 1, contact }), { number: 1, email })
})

test('Registration starts closed, has one durable ticket per identity and ignores late entries', (t) => {
  const { raffle, sql } = room(t)
  assert.deepEqual(raffle.registration(), { count: 0, open: false })
  assert.ok(raffle.enter(ana).error)
  raffle.manage(open)
  assert.equal(raffle.enter(ana).entry.number, 1)
  assert.deepEqual(raffle.enter({ ...ana, contact: 'other@example.com' }), {
    added: false,
    entry: raffle.entry('a'),
  })
  assert.equal(new Raffles(sql).registration().count, 1)
  raffle.manage({ ...open, open: false })
  assert.ok(raffle.enter(luis).error)
  assert.equal(new Raffles(sql).registration().open, false)
})

test('Each draw is irreversible, picks distinct verified winners and freezes the list at launch', (t) => {
  const { raffle, sql } = room(t)
  for (const winnerCount of [undefined, 0, -1, '2', 1.5, Infinity])
    assert.ok(raffle.manage({ ...prize, winnerCount }))
  assert.ok(raffle.manage({ ...prize, title: ' ' }))
  assert.ok(raffle.manage({ ...prize, description: {} }))
  assert.equal(raffle.catalog().length, 0)
  raffle.manage(prize)
  raffle.manage(prize)
  const [{ id }, second] = raffle.catalog()
  assert.equal(
    raffle.manage({ ...prize, title: 'Licencias', action: 'edit', id, version: 1 }),
    undefined,
  )
  const launch = { action: 'launch', id, version: 2, preview: false, winners: ['fake'] }
  const finish = { action: 'finish', id }
  raffle.manage(open)
  raffle.enter(ana)
  assert.ok(raffle.manage(launch, false))
  assert.equal(raffle.catalog()[0].status, 'draft')
  raffle.enter(luis)
  assert.ok(raffle.manage({ ...launch, version: 1 }, false, 100))
  assert.equal(raffle.manage(launch, false, 100), undefined)
  const drawn = raffle.active()
  assert.equal(drawn.title, 'Licencias')
  assert.deepEqual(drawn.winners.map((w) => w.number).sort(), [1, 2])
  assert.deepEqual(drawn.tickets, [{ number: 1 }, { number: 2 }])
  assert.deepEqual([...drawn.winners].sort((a, b) => a.number - b.number), drawn.tickets)
  assert.deepEqual(
    raffle
      .catalog()[0]
      .winners.map((w) => w.contact)
      .sort(),
    [ana.contact, luis.contact],
  )
  const restored = new Raffles(sql)
  restored.enter({ participant: 'c', contact: 'third@example.com' })
  assert.deepEqual(restored.active(), drawn)
  assert.ok(restored.manage(launch, false))
  assert.ok(restored.manage({ ...launch, id: second.id, version: 1 }, false))
  assert.ok(restored.manage(finish, false, 99 + drawMs(2)))
  assert.equal(restored.manage(finish, false, 100 + drawMs(2)), undefined)
  assert.equal(restored.active(), null)
  assert.ok(restored.manage(launch, false))
  assert.ok(restored.manage({ ...prize, action: 'edit', id }))
  assert.equal(
    restored.manage({ ...launch, id: second.id, version: 1 }, false, 12000),
    undefined,
  )
  assert.equal(restored.active().count, 3)
  assert.ok(restored.active().winners.some((w) => w.number <= 2))
  assert.equal(restored.catalog()[0].status, 'finished')
  assert.equal(restored.catalog()[0].winners.length, 2)
})

test('Rehearsal does not remove verified registrations or allow stale requests after going live', (t) => {
  const { raffle } = room(t)
  raffle.manage({ ...prize, winnerCount: 1 })
  raffle.manage(open)
  raffle.enter(ana)
  const [{ id }] = raffle.catalog()
  const launch = { action: 'launch', id, version: 1, preview: true }
  assert.equal(raffle.manage(launch, true), undefined)
  raffle.endRehearsal()
  assert.equal(raffle.active(), null)
  assert.equal(raffle.registration().count, 1)
  const [draft] = raffle.catalog()
  assert.equal(draft.status, 'draft')
  assert.equal(draft.winners.length, 0)
  assert.ok(raffle.manage({ ...launch, preview: false }, false))
  assert.ok(raffle.manage({ ...launch, id: draft.id }, false))
  assert.equal(raffle.manage({ ...launch, id: draft.id, preview: false }, false), undefined)
  raffle.endRehearsal()
  assert.equal(raffle.active().winners[0].number, 1)
})

const key = crypto.randomUUID()
const person = { email: 'Test.User+1@Gmail.com' }
async function challenge(access, identity = person, context = 'pool', source = 'local') {
  let code
  const send = async (email, value) => {
    assert.equal(email, identity.email.toLowerCase())
    code = value
    return true
  }
  const result = await access.requestCode(identity, source, key, send, context)
  assert.ok(result.challenge && /^\d{6}$/.test(code))
  assert.equal(result.code, undefined)
  return { ...identity, ...result, code }
}

test('Verification is bound to the submitted identity and can only be consumed once', async (t) => {
  const { access, db, raffle } = room(t)
  raffle.manage(open)
  assert.equal(mailbox(person.email), mailbox('testuser@googlemail.com'))
  assert.equal(mailbox('a.b+tag@example.com'), 'a.b@example.com')
  const request = await challenge(access)
  assert.ok((await access.verify({ ...request, email: 'bad@example.com' }, key)).error)
  const responses = await Promise.all([
    access.verify(request, key, storage),
    access.verify(request, key, storage),
  ])
  assert.equal(responses.filter((r) => r.token).length, 1)
  const { entry, token } = responses.find((r) => r.token)
  assert.equal(entry.number, 1)
  assert.equal(entry.email, 'tes*****r+1@gmail.com')
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM raffle_logins').all()).includes(token))
  const alias = { name: 'Alt', email: 'testuser@googlemail.com' }
  assert.ok((await access.requestCode(alias, 'other', key, assert.fail)).error)
  db.exec('UPDATE raffle_codes SET issued=0')
  const second = await access.verify(await challenge(access, alias), key, storage)
  assert.deepEqual(second.entry, entry)
  assert.equal(raffle.registration().count, 1)
})

test('Five failed guesses, expiration and failed email delivery each invalidate codes', async (t) => {
  const { access, db, raffle } = room(t)
  raffle.manage(open)
  const request = await challenge(access)
  const wrong = request.code === '000000' ? '999999' : '000000'
  for (let n = 0; n < 5; n++)
    assert.ok((await access.verify({ ...request, code: wrong }, key)).error)
  assert.ok((await access.verify(request, key, storage)).error)
  db.exec('UPDATE raffle_codes SET issued=0')
  const old = await challenge(access)
  db.exec('UPDATE raffle_codes SET issued=0')
  assert.ok((await access.verify(old, key)).error)
  assert.ok((await access.requestCode(person, 'source', key, async () => false)).error)
  assert.equal(db.prepare('SELECT remaining FROM raffle_codes').get().remaining, 0)
})

test('Delivery is bounded before verification, and a late verification cannot enter a closed pool', async (t) => {
  const { access, raffle } = room(t)
  assert.ok((await access.requestCode(person, 'ip', key, assert.fail)).error)
  raffle.manage(open)
  const request = await challenge(access)
  await challenge(access, { email: 'second@example.com' })
  assert.ok(
    (await access.requestCode({ email: 'third@example.com' }, 'local', key, assert.fail))
      .retryAfter,
  )
  raffle.manage({ ...open, open: false })
  assert.ok((await access.verify(request, key, storage)).error)
  assert.equal(raffle.registration().count, 0)
})

test('Spectators can renew chat access after registration closes without adding entries', async (t) => {
  const { access, raffle, db } = room(t)
  raffle.manage(open)
  const initial = await access.verify(await challenge(access), key, storage)
  raffle.manage({ ...open, open: false })
  db.exec('UPDATE raffle_codes SET issued=0')
  const renewal = await challenge(access, person, 'chat')
  assert.ok((await access.verify(renewal, key, storage)).error)
  const renewed = await access.verify(renewal, key, storage, 'chat')
  assert.deepEqual(renewed.entry, initial.entry)
  assert.ok(await access.session('raffle=' + renewed.token))
  const unknown = await challenge(access, { email: 'otro@example.com' }, 'chat', 'other')
  assert.ok((await access.verify(unknown, key, storage, 'chat')).error)
  assert.equal(raffle.registration().count, 1)
})
