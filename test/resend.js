import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { localOnly, manage } from './access.js'

localOnly()
const origin = 'http://127.0.0.1:8792'
const key = readFileSync('.dev.vars', 'utf8').match(/^HOST_KEY=(.+)$/m)[1].trim()
const shots = process.env.SCREENSHOTS
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const host = await browser.newPage({ viewport: { width: 1366, height: 845 } })
  host.setDefaultTimeout(6000)
  await host.goto(origin)
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.locator('#stage').waitFor()
  await manage(host, 'Ponentes')
  await host.click('#inviteButton')
  await host.getByText('En lote', { exact: true }).click()
  await host.fill('#peopleList', 'Rosa,rosa@example.com\nIván,ivan@example.com\nNoel,noel@example.com')
  await host.getByText('Enviar invitaciones (3)').click()
  const original = await host.locator('#personalLink').inputValue()
  await host.click('#close')

  const row = (name) => host.locator('.speakerRow').filter({ hasText: name })
  await row('Rosa').getByText('Falló el último envío').waitFor()
  assert.ok(await host.locator('#resendButton').isDisabled())
  await host.getByRole('button', { name: 'Seleccionar todos' }).click()
  await host.getByRole('button', { name: 'Quitar selección' }).click()
  assert.ok(await host.locator('#resendButton').isDisabled())
  await host.getByRole('button', { name: 'Los que no han entrado' }).click()
  await host.getByRole('button', { name: 'Seleccionar a Noel' }).click()
  assert.equal(await host.locator('.speakerPick[aria-pressed=true]').count(), 2)
  await host.getByRole('button', {
    name: 'Seleccionar a Rosa', description: /^rosa@example\.com Invitado Falló el último envío$/,
  }).waitFor()
  if (shots) await host.screenshot({ path: shots + '/seleccion.png' })
  await host.click('#resendButton')

  const wrong = await (await browser.newContext()).newPage()
  await wrong.goto(original)
  await wrong.check('#ready')
  await wrong.click('#join')
  await wrong.locator('#stage').waitFor()
  await wrong.getByRole('button', { name: 'Abrir chat de participantes' }).click()
  await wrong.getByRole('textbox', { name: /mensaje/i }).waitFor()

  const rosa = host.locator('#resend').getByLabel('Rosa')
  assert.equal(await host.locator('#resend').getByLabel('Noel').count(), 0)
  await rosa.fill('noel@example.com')
  await host.click('#resend .primary')
  await host.getByText('El correo de Rosa ya pertenece a otro ponente.').waitFor()
  await rosa.fill('rosa.nueva@example.com')
  if (shots) await host.screenshot({ path: shots + '/correos.png' })
  await host.waitForTimeout(1100)
  await host.click('#resend .primary')
  const fresh = await host.getByLabel('rosa.nueva@example.com').inputValue()
  assert.notEqual(fresh, original)
  assert.match(await host.locator('.linkResult').textContent(), /RESEND_API_KEY/)
  if (shots) await host.screenshot({ path: shots + '/resultado.png' })
  await host.click('#close')
  await row('Rosa').getByText('rosa.nueva@example.com').waitFor()
  await host.getByRole('button', { name: 'Reenviar enlace a Noel' }).click()
  assert.equal(await host.locator('#resend input').count(), 1)
  assert.equal(await host.locator('#resend').getByLabel('Noel').inputValue(), 'noel@example.com')
  await host.click('#close')

  await wrong.getByText('El enlace no es válido o ya venció.').waitFor({ timeout: 6000 })
  const guest = await (await browser.newContext()).newPage()
  await guest.goto(fresh)
  await guest.getByText('Rosa', { exact: true }).waitFor({ timeout: 6000 })
  await host.setViewportSize({ width: 375, height: 812 })
  assert.ok(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  if (shots) await host.screenshot({ path: shots + '/movil.png' })
  console.log('PASS: select speakers, correct an address, resend and revoke the link sent to the previous address')
} finally {
  await browser.close()
}
