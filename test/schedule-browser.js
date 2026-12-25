import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { localOnly } from './access.js'

localOnly()
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const origin = 'http://127.0.0.1:8796'
const shots = process.env.POLL_SHOTS
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const server = spawn('node_modules/.bin/wrangler', [
  'dev',
  '--port',
  '8796',
  '--var',
  'POLL_LOCAL_CODES:1',
  '--persist-to',
  mkdtempSync('.wrangler/poll-test.'),
])
let output = ''
for (const source of [server.stdout, server.stderr])
  source.on('data', (chunk) => (output += chunk))
const errors = []
async function open(timezoneId, width = 1366, height = 840, path = '/horario') {
  const page = await browser.newPage({ timezoneId, viewport: { width, height } })
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
      errors.push(msg.text())
  })
  await page.goto(origin + path)
  await page.locator(path === '/horario' ? '#pollEmail' : '#scheduleKey').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  )
  return page
}
const shot = (page, name) =>
  shots && page.screenshot({ path: shots + '/' + name + '.png', fullPage: true })
const click = (page, name) => page.getByRole('button', { name, exact: true }).click()
async function confirm(page, email) {
  const start = output.length
  await page.fill('#pollEmail', email)
  await click(page, 'Recibir código')
  await page.locator('#pollCode').waitFor()
  const code = output.slice(start).match(/Código local de encuesta:\s*(\d{6})/)?.[1]
  assert.ok(code, 'Missing local verification code')
  await page.fill('#pollCode', code)
  await click(page, 'Confirmar voto')
  await page.getByText('¡Gracias por votar!').waitFor()
}
try {
  for (let i = 0; i < 200 && !output.includes('Ready on') && server.exitCode === null; i++)
    await delay(100)
  assert.ok(output.includes('Ready on'))
  const cuba = await open('America/Havana')
  await shot(cuba, 'havana')
  assert.deepEqual(await cuba.locator('.pollOption strong').allTextContents(), [
    '9:30 a. m.',
    '10:00 a. m.',
    '11:00 a. m.',
    'Otro horario',
  ])
  await cuba.locator('.pollOption').first().click()
  await confirm(cuba, 'test@example.com')
  await cuba.reload()
  await cuba.getByText('Ya registramos tu voto').waitFor()
  const madrid = await open('Europe/Madrid', 390, 844)
  await shot(madrid, 'madrid')
  await madrid.getByText('Otro horario', { exact: true }).click()
  await madrid.fill('#pollTime', '17:15')
  await madrid.getByText(/12:15 p. m. del 29/).waitFor()
  await shot(madrid, 'custom')
  await confirm(madrid, 'second@example.com')
  const tokyo = await open('Asia/Tokyo', 320, 660)
  await tokyo.getByText('12:00 a. m. · 30 dic').waitFor()
  await shot(tokyo, 'tokyo')
  await click(tokyo, 'Cambiar')
  await tokyo.selectOption('select', 'America/New_York')
  await tokyo.getByText('8:30 a. m.', { exact: true }).waitFor()
  const ny = await open('America/New_York', 1280, 720)
  await ny.locator('.pollOption').nth(1).click()
  await shot(ny, 'newyork')
  await ny.fill('#pollEmail', 'third@example.com')
  await click(ny, 'Recibir código')
  await ny.getByRole('alert').filter({ hasText: 'límite de envíos' }).waitFor()
  const admin = await open('UTC', 1280, 800, '/horario/resultados')
  await admin.fill('#scheduleKey', 'wrong')
  await click(admin, 'Ver resultados')
  await admin.getByRole('alert').waitFor()
  await admin.fill('#scheduleKey', key)
  await click(admin, 'Ver resultados')
  await admin.getByText('2 votos', { exact: true }).waitFor()
  await admin.getByText('12:15 p. m.').waitFor()
  await admin.getByText(/2 de 50 intentos de envío/).waitFor()
  await shot(admin, 'results')
  await click(admin, 'Pausar envío de códigos')
  await admin.getByText('Envíos en pausa').waitFor()
  await click(ny, 'Recibir código')
  await ny.getByRole('alert').filter({ hasText: 'en pausa' }).waitFor()
  await click(admin, 'Reanudar envío de códigos')
  await admin.getByRole('button', { name: 'Pausar envío de códigos' }).waitFor()
  await click(ny, 'Recibir código')
  await ny.getByRole('alert').filter({ hasText: 'límite de envíos' }).waitFor()
  assert.equal(output.match(/Código local de encuesta:/g)?.length, 2)
  assert.deepEqual(errors, [])
  console.log(
    'Schedule: local times, two verified votes, IP limit, private results and pausing/resuming delivery OK',
  )
} catch (error) {
  console.error(
    errors,
    output
      .split('\n')
      .filter((line) => /ERROR|Exception|Error:|POST \/horario/.test(line))
      .slice(-10),
  )
  throw error
} finally {
  server.kill()
  await browser.close()
}
