import { chromium as playwright } from 'playwright'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const executablePath = process.env.CHROMIUM_PATH
const browser = await playwright.launch({ executablePath, headless: true })
const origin = 'http://127.0.0.1:8792'
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 820 } })
  const host = await context.newPage(),
    guest = await context.newPage()
  for (const page of [host, guest]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(origin)
    await page.locator('#network').waitFor({ state: 'hidden' })
  }
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.locator('#play').waitFor()
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.click('#profile')
  await guest.fill('#name', 'Demo')
  await guest.click('#nickname button')
  await guest.locator('#raise').waitFor()
  await guest.locator('#stage').hover()
  await host.locator('.cursor').getByText('Demo').waitFor()
  await host.click('#cursorToggle')
  assert.equal(await host.locator('.cursor').count(), 0)
  await host.click('#cursorToggle')
  await guest.click('#raise')
  await host.getByText(/1 pide turno/).waitFor()
  await host.click('#play')
  await host.getByText('Pausar').waitFor()
  await host.click('#random')
  await guest.locator('.person').getByText('Demo').waitFor()
  await host.click('[data-slide="3"]')
  await host.locator('#caption').getByText('Aprender a programar').waitFor()
  await host.click('[data-q="1"]')
  await guest
    .locator('h1')
    .getByText(/Qué enseñarías/)
    .waitFor()
  await host.click('[data-slide="5"]')
  await guest.click('[data-vote="1"]')
  await host.locator('[data-vote="1"] span').getByText('1').waitFor()
  await host.click('[data-level="1"] .grade')
  await guest.locator('[data-level="1"] [data-id="0"]').waitFor()
  assert.ok(await guest.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  const screen = await context.newPage()
  screen.on('pageerror', (e) => errors.push(e.message))
  await screen.goto(origin + '/screen')
  await screen.locator('.rank').first().waitFor({ timeout: 5000 })
  assert.equal(await screen.locator('header,aside,nav').count(), 0)
  await screen.goto(origin + '/#screen', { waitUntil: 'commit' })
  await screen.waitForURL(origin + '/screen', { timeout: 6000 })
  await screen.locator('.rank').first().waitFor({ timeout: 4500 })
  assert.equal(await screen.locator('aside').isVisible(), false)
  await host.click('#reset')
  await host.click('#confirm')
  await guest.locator('.cover').waitFor()
  await screen.locator('.cover').waitFor({ timeout: 4000 })
  await host.click('#logout')
  await host.locator('#login').waitFor()
  assert.equal(await host.locator('#play').isVisible(), false)
  assert.deepEqual(errors, [])
  console.log('PASS: UI, auth, hand, random, question, ranking and mobile')
} finally {
  await browser.close()
}
