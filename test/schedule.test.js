import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { SchedulePoll, pollRequest } from '../src/schedule-poll.js'
import {
  clock,
  fromLocal,
  havana,
  localTime,
  validMinute,
  zoneOffset,
  choices,
  officialMinute,
  officialStart,
} from '../src/schedule.js'

test('The meeting uses UTC−4 even on releases of ICU that rolled Cuba back in November', () => {
  assert.equal(officialStart, '2026-12-29T15:00:00.000Z')
  assert.equal(localTime(officialMinute, zoneOffset('America/Sao_Paulo')).label, '12:00 p. m.')
  assert.equal(localTime(officialMinute, zoneOffset('Europe/Madrid')).label, '4:00 p. m.')
  assert.equal(localTime(officialMinute, zoneOffset('Asia/Dubai')).label, '7:00 p. m.')
  for (const [zone, labels] of [
    [havana, ['9:30 a. m.', '10:00 a. m.', '11:00 a. m.']],
    ['UTC', ['1:30 p. m.', '2:00 p. m.', '3:00 p. m.']],
    ['America/New_York', ['8:30 a. m.', '9:00 a. m.', '10:00 a. m.']],
    ['Europe/Madrid', ['2:30 p. m.', '3:00 p. m.', '4:00 p. m.']],
    ['Asia/Tokyo', ['10:30 p. m.', '11:00 p. m.', '12:00 a. m. · 30 dic']],
  ])
    assert.deepEqual(
      choices.map((m) => localTime(m, zoneOffset(zone)).label),
      labels,
    )
  assert.equal(clock(0), '12:00 a. m.')
  assert.equal(clock(720), '12:00 p. m.')
})

test('Other local times round-trip, including midnight, fractional offsets and adjacent dates', () => {
  for (const zone of [
    havana,
    'Asia/Kathmandu',
    'Pacific/Kiritimati',
    'Pacific/Honolulu',
    'Europe/Madrid',
  ]) {
    const offset = zoneOffset(zone)
    for (const m of [0, 1, 570, 719, 720, 888, 1439]) {
      const { time } = localTime(m, offset)
      const value = new Date(time * 60000).toISOString().slice(11, 16)
      assert.equal(fromLocal(value, offset), m)
    }
  }
  assert.equal(localTime(0, zoneOffset('America/Los_Angeles')).day, 28)
  assert.equal(fromLocal('17:15', zoneOffset('Europe/Madrid')), 735)
  for (const value of ['24:00', '25:00', '', '08:60', '09:1'])
    assert.equal(fromLocal(value, 0), null)
  for (const m of [null, true, 1440, -1, 1.5, '570', NaN]) assert.equal(validMinute(m), false)
})

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const sql = {
    exec(query, ...params) {
      const stmt = db.prepare(query)
      if (stmt.columns().length) {
        const rows = stmt.all(...params).map((r) => ({ ...r }))
        return { toArray: () => rows }
      }
      return { rowsWritten: stmt.run(...params).changes }
    },
  }
  const poll = new SchedulePoll(sql)
  const key = crypto.randomUUID()
  const submit = (body, send = assert.fail, source = 'test-ip') =>
    poll.submit(body, source, key, send)
  async function challenge(email, minute, source) {
    let code
    const result = await submit(
      { action: 'code', email, minute },
      async (_, v) => {
        code = v
        return true
      },
      source,
    )
    assert.ok(result.challenge && /^\d{6}$/.test(code))
    return { action: 'vote', challenge: result.challenge, email, minute, code }
  }
  return { poll, db, sql, submit, challenge, key }
}

test('Immutable ballots survive simultaneous confirmations, new codes, browser changes and aliases', async (t) => {
  const { db, poll, sql, submit, challenge } = setup(t)
  const ballot = await challenge('  A.B+foo@Gmail.com ', 570)
  assert.ok((await submit({ ...ballot, minute: 600 })).error)
  assert.ok((await submit({ ...ballot, email: 'another@example.org' })).error)
  const answers = await Promise.all([submit(ballot), submit(ballot)])
  assert.equal(answers.filter((r) => r.minute === 570).length, 1)
  assert.ok((await submit({ action: 'code', minute: 660, email: 'ab@googlemail.com' })).error)
  db.exec('UPDATE schedule_codes SET issued=0')
  const duplicate = await challenge('ab@googlemail.com', 600)
  assert.deepEqual(await submit(duplicate), { minute: 570, duplicate: true })
  await submit(await challenge('another@example.com', 735))
  await submit(await challenge('midnight@example.com', 0, 'other-ip'))
  assert.deepEqual(new SchedulePoll(sql).results(), [
    { minute: 0, votes: 1 },
    { minute: 570, votes: 1 },
    { minute: 735, votes: 1 },
  ])
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM schedule_votes').all()).includes('@'))
  assert.deepEqual(poll.results(), new SchedulePoll(sql).results())
})

const requestCode = (email) => ({ action: 'code', minute: 570, email })

test('Only two requests from the same IP reach delivery, including a failed send and concurrent retries', async (t) => {
  const { submit, poll, sql, key } = setup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const send = t.mock.fn(async () => false)
  const results = await Promise.all(
    Array.from({ length: 15 }, (_, i) =>
      submit(requestCode('user' + i + '@example.com'), send),
    ),
  )
  assert.equal(send.mock.callCount(), 2)
  assert.equal(results.filter((r) => r.retryAfter === 600).length, 13)
  assert.equal(new SchedulePoll(sql).delivery().used, 2)
  const response = await poll.handle(
    new Request('http://localhost/horario/voto', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': 'test-ip' },
      body: JSON.stringify(requestCode('other@example.com')),
    }),
    { HOST_KEY: key, POLL_LOCAL_CODES: '1' },
  )
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('Retry-After'), '600')
  now += 600_000
  assert.ok((await submit(requestCode('other@example.com'), async () => true)).challenge)
  assert.equal(poll.delivery().used, 3)
})

test('Gmail aliases share a daily budget across IPs. Codes still expire in ten minutes', async (t) => {
  const { submit, poll, challenge } = setup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const first = await challenge('a.b+poll@gmail.com', 570)
  const request = requestCode('ab@googlemail.com')
  assert.equal((await submit(request, assert.fail, 'second')).retryAfter, 60)
  now += 60_000
  await challenge(request.email, 570, 'second')
  now += 540_000
  assert.ok((await submit(first)).error)
  assert.equal((await submit(request, assert.fail, 'third')).retryAfter, 85800)
  now += 85_800_000
  assert.equal(poll.delivery().used, 1)
  await challenge('ab@gmail.com', 570, 'third')
  assert.equal(poll.delivery().used, 2)
})

test('The rolling poll budget survives restarts and rotating addresses without blocking valid votes', async (t) => {
  const { submit, challenge, sql, key, poll } = setup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const send = t.mock.fn(async () => true)
  for (let i = 0; i < 5; i++) {
    const group = await Promise.all(
      Array.from({ length: i === 4 ? 9 : 15 }, (_, j) => {
        const id = i + '-' + j
        return submit(requestCode(id + '@example.com'), send, id)
      }),
    )
    assert.equal(group.filter((r) => r.challenge).length, i === 4 ? 9 : 10)
    if (i < 4) {
      assert.equal(group.filter((r) => r.retryAfter === 60).length, 5)
      now += 60_000
    }
  }
  const ballot = await challenge('last@example.com', 570)
  const restarted = new SchedulePoll(sql)
  const request = requestCode('extra@example.com')
  assert.equal((await restarted.submit(request, 'new-ip', key, send)).retryAfter, 86400 - 240)
  assert.equal(send.mock.callCount(), 49)
  assert.deepEqual(poll.delivery(), { used: 50, limit: 50, paused: false })
  assert.deepEqual(await submit(ballot), { minute: 570 })
  now += 86_400_000 - 240_000
  assert.ok((await submit(request, send, 'new-ip')).challenge)
  assert.equal(poll.delivery().used, 41)
})

test('Only moderation can pause delivery, and a pause preserves pending votes', async (t) => {
  const { poll, challenge, submit, sql, key } = setup(t)
  const ballot = await challenge('first@example.com', 570)
  const response = await poll.handle(
    new Request('https://example.com/horario/voto', {
      method: 'POST',
      body: JSON.stringify({ action: 'delivery', paused: true, key: 'wrong' }),
    }),
    { HOST_KEY: key },
    () => ({ ok: false }),
  )
  assert.equal(response.status, 403)
  assert.equal(poll.paused(), false)
  sql.exec('INSERT INTO schedule_delivery VALUES (1,1)')
  assert.equal(new SchedulePoll(sql).paused(), true)
  assert.equal((await submit(requestCode('other@example.com'))).paused, true)
  assert.deepEqual(await submit(ballot), { minute: 570 })
  assert.equal(poll.delivery().used, 1)
})

test('Invalid votes, expired codes, retries and untrusted requests are rejected', async (t) => {
  const { poll, db, submit, challenge } = setup(t)
  for (const minute of [null, -2, 1440, 1.2, '570'])
    assert.ok((await submit({ action: 'code', email: 'a@example.com', minute })).error)
  for (const email of [
    'a@',
    '',
    null,
    'a@example.com,b@example.com',
    '@example.com',
    '+test@example.com',
  ])
    assert.ok((await submit({ action: 'code', minute: 570, email })).error)
  const a = await challenge('first@example.org', 12)
  for (let i = 0; i < 5; i++)
    assert.ok((await submit({ ...a, code: a.code === '111111' ? '000000' : '111111' })).error)
  assert.ok((await submit(a)).error)
  const b = await challenge('last@example.org', 45)
  db.exec('UPDATE schedule_codes SET issued=0')
  assert.ok((await submit(b)).error)
  assert.deepEqual(poll.results(), [])
  const request = new Request('https://example.com/horario/voto', {
    method: 'POST',
    headers: { Origin: 'https://other.example.com', 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(pollRequest(request, {}).status, 403)
})
