import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { localOnly, manage, returnToRoom } from './access.js'

localOnly()
const origin = 'http://127.0.0.1:8793'
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const host = await browser.newPage({ viewport: { width: 1366, height: 845 } })
  host.setDefaultTimeout(6000)
  await host.goto(origin)
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.locator('#goLive').waitFor()
  await manage(host, 'Ponentes')
  await host.click('#inviteButton')
  await host.getByText('En lote', { exact: true }).click()
  await host.fill('#peopleList', 'Luz, luz@example.com\nLuz, LUZ@example.com')
  assert.ok(await host.locator('#invite .primary').isDisabled())
  await host.locator('input[type=file]').setInputFiles({
    name: 'lista.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nombre,email\nLuz,luz@example.com\nJoel,joel@example.com'),
  })
  await host.getByText('Enviar invitaciones (2)').click()
  await host.locator('#personalLink1').waitFor()
  const urls = await host
    .locator('.linkRow input')
    .evaluateAll((inputs) => inputs.map((input) => input.value))
  assert.notEqual(urls[0], urls[1])
  await host.click('#close')
  await returnToRoom(host)
  const guests = await Promise.all(
    urls.map(async (url, index) => {
      const guest = await browser.newPage({ viewport: { width: 375, height: 812 } })
      guest.setDefaultTimeout(6000)
      await guest.goto(url)
      if (!index) await guest.fill('#bio', 'Desarrollo herramientas para la web.')
      await guest.check('#ready')
      await guest.click('#join')
      await guest.locator('.previewNotice').waitFor()
      assert.equal(await guest.locator('#goLive').count(), 0)
      return guest
    }),
  )
  await host.click('[data-slide="6"]')
  await host.click('#startRound')
  await Promise.all(
    guests.map(async (guest) => {
      await guest.click('[data-answer="0"]')
      await guest.locator('[data-answer="0"][aria-pressed=true]').waitFor()
    }),
  )
  await host.click('#goLive')
  await host.getByText('Empezar en directo', { exact: true }).click()
  for (const page of [host, ...guests]) {
    await page.locator('.cover').waitFor()
    assert.equal(await page.locator('.previewNotice').count(), 0)
    await page.locator('summary[aria-label="Biografía de Luz"]').click()
    await page.locator('.roster p').getByText('Desarrollo herramientas para la web.').waitFor()
    await page.locator('summary[aria-label="Biografía de Luz"]').click()
    assert.ok(await page.locator('#status').evaluate((node) => node.textContent === 'En curso'))
  }
  await host.click('[data-slide="6"]')
  await host.locator('#startRound').waitFor()
  await guests[0].getByRole('button', { name: 'Editar mi biografía' }).click()
  await guests[0].fill('#bio', '')
  await guests[0].click('#profile button')
  await guests[1].locator('summary[aria-label="Biografía de Luz"]').waitFor({ state: 'detached' })
  await host.reload()
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.locator('#startRound').waitFor()
  assert.equal(await host.locator('#goLive').count(), 0)
  console.log(
    'PASS: CSV, duplicates, two unique invitations, simultaneous votes and rehearsal-to-live transition',
  )
} finally {
  await browser.close()
}
