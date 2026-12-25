import { invite, watch } from './access.js'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const origin = 'http://127.0.0.1:8792'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const host = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const screen = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const shots = process.env.ROUND_SHOTS
  const shot = (page, name) => shots && page.screenshot({ path: shots + '/' + name + '.png' })
  await host.goto(origin)
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.click('#reset')
  await host.click('#confirm')
  await host.click('[data-slide="6"]')
  await invite(host, guest, screen, shots)
  const spectator = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await watch(host, spectator)
  await guest.locator('.quickPanel').waitFor()
  await shot(host, 'idle')
  const begin = Date.now()
  await host.click('#startRound')
  for (let i = 0; i < 6; i++) {
    const active = '[data-round="' + i + '"]'
    await guest.locator(active).waitFor({ timeout: 12000 })
    const elapsed = Date.now() - begin
    console.log('Pregunta', i + 1, elapsed, 'ms')
    assert.ok(Math.abs(elapsed - i * 10000) < 1800)
    await spectator
      .locator('.quickBoard h1')
      .filter({ hasText: await guest.locator('.quickBoard h1').innerText() })
      .waitFor({ timeout: 2200 })
    await spectator.click(active + ' [data-answer="0"]')
    await spectator.locator('[data-answer="0"][aria-pressed="true"]').waitFor()
    await guest.click(active + ' [data-answer="0"]')
    await guest.locator('[data-answer="0"][aria-pressed="true"]').waitFor()
    await host.click(active + ' [data-answer="1"]')
    await host.locator('[data-answer="1"][aria-pressed="true"]').waitFor()
    assert.equal(await guest.locator('.score').count(), 0)
    if (i === 1) {
      await guest.click('[data-answer="1"]')
      await guest.locator('[data-answer="1"][aria-pressed="true"]').waitFor()
      await shot(host, 'active')
      await shot(guest, 'mobile')
      await shot(screen, 'screen')
      assert.ok(await guest.evaluate(() => document.body.scrollWidth <= window.innerWidth))
      await guest.reload()
      await guest.locator('[data-answer="1"][aria-pressed="true"]').waitFor()
    }
  }
  await guest.locator('summary.review').first().waitFor({ timeout: 14000 })
  assert.deepEqual(await guest.locator('summary.review b').allTextContents(), Array(6).fill('2'))
  await host.locator('button.review').nth(1).click()
  await screen.locator('.score').nth(7).waitFor()
  await spectator.locator('.quickBoard .score').nth(7).waitFor()
  assert.deepEqual(await spectator.locator('summary.review b').allTextContents(), Array(6).fill('1'))
  assert.deepEqual(await spectator.locator('.quickBoard .score b').allTextContents(), [
    '1', '0', '0', '0', '0', '0', '0', '0',
  ])
  assert.deepEqual(await screen.locator('.score b').allTextContents(), [
    '0',
    '2',
    '0',
    '0',
    '0',
    '0',
    '0',
    '0',
  ])
  await guest.locator('summary.review').nth(1).click()
  await host.getByRole('button', { name: 'Resultados de visitantes' }).click()
  const overview = host.getByRole('dialog')
  await overview.locator('summary.review').nth(1).click()
  assert.deepEqual(await overview.locator('details[open] .score b').allTextContents(), [
    '1', '0', '0', '0', '0', '0', '0', '0',
  ])
  await overview.getByRole('button', { name: 'Cerrar' }).click()
  await shot(screen, 'results')
  await shot(guest, 'mobile-results')
  await host.click('.replay')
  await host.click('#replay button')
  await guest.locator('[data-round="0"]').waitFor()
  assert.equal(await guest.locator('.quickChoices [aria-pressed="true"]').count(), 0)
  await host.click('#reset')
  await host.click('#confirm')
  await screen.locator('.cover').waitFor()
  console.log(
    'PASS: 6 timed questions, private votes, recovery, totals, review, replay and reset',
  )
} finally {
  await browser.close()
}
