import { invite, watch } from './access.js'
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
  const lobby = await context.newPage()
  const tour = await context.newPage()
  const connections = []
  tour.on('websocket', (socket) => connections.push(socket.url()))
  await tour.goto(origin + '/tour')
  assert.equal(await tour.locator('video source[src="/tour.mp4"]').count(), 1)
  assert.equal(await tour.locator('video source[media]').getAttribute('src'), '/tour-movil.mp4')
  assert.equal(await tour.locator('video track').getAttribute('src'), '/tour.es.vtt')
  assert.equal(await tour.locator('#login,#stage').count(), 0)
  assert.deepEqual(connections, [])
  await tour.close()
  await lobby.goto(origin + '/invitado')
  assert.equal(await lobby.locator('#stage,#login').count(), 0)
  await lobby.goto(origin)
  await lobby.click('.tourButton')
  await lobby.locator('dialog video').waitFor()
  await lobby.keyboard.press('Escape')
  await lobby.locator('dialog video').waitFor({ state: 'detached' })
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await host.locator('#play').waitFor()
  await guest.setViewportSize({ width: 390, height: 844 })
  const screen = await context.newPage()
  screen.on('pageerror', (e) => errors.push(e.message))
  const bio = 'Desarrollo apps con Kotlin y organizo encuentros de tecnología en La Habana.'
  const edited =
    'Desarrolladora móvil. Me encantan Kotlin, los juegos de mesa y pasear por el Malecón.'
  await invite(host, guest, screen, process.env.ROUND_SHOTS, bio)
  assert.equal(await guest.locator('#profile').count(), 0)
  const avatar = await guest.locator('#visitorNote .animal').getAttribute('data-avatar')
  assert.ok(avatar)
  const spectator = await context.newPage()
  spectator.setDefaultTimeout(6000)
  spectator.on('pageerror', (e) => errors.push(e.message))
  await watch(host, spectator)
  assert.equal(
    await spectator
      .locator('#confetti,#raise,#choose,#random,#play,nav,#login,.editBio,#votes')
      .count(),
    0,
  )
  await host.getByRole('button', { name: 'Editar enlace de YouTube' }).click()
  for (const page of [spectator, guest]) {
    await page.locator('#participants .tag').getByText('2', { exact: true }).waitFor()
    assert.equal(await page.locator('#participants .profileRow').count(), 2)
    await page.locator('summary[aria-label="Biografía de Lucía"]').click()
    await page.locator('.roster p').getByText(bio).waitFor()
    await page.locator('summary[aria-label="Biografía de Lucía"]').click()
  }
  const initialLink = await host.locator('#streamUrl').inputValue()
  await host.fill('#streamUrl', 'https://youtu.be/abcdefghijk')
  await host.click('#youtube button')
  for (const page of [host, guest, spectator])
    await page.locator('a[href="https://youtu.be/abcdefghijk"]').waitFor()
  await host.getByRole('button', { name: 'Editar enlace de YouTube' }).click()
  await lobby.reload()
  await lobby.locator('a[href="https://youtu.be/abcdefghijk"]').waitFor()
  await host.fill('#streamUrl', initialLink)
  await host.click('#youtube button')
  assert.equal(await screen.locator('.youtube,#confetti,.tourButton').count(), 0)
  for (const page of [host, guest, spectator])
    assert.equal(await page.locator('header .tourButton').count(), 1)
  assert.equal(await guest.locator('#confetti').count(), 0)
  await host.click('#confetti')
  for (const page of [host, guest, spectator, screen])
    await page.locator('canvas.confetti').waitFor({ state: 'visible', timeout: 1500 })
  if (process.env.ROUND_SHOTS) {
    await host.waitForTimeout(440)
    await host.screenshot({ path: process.env.ROUND_SHOTS + '/confetti.png' })
    await spectator.screenshot({ path: process.env.ROUND_SHOTS + '/spectator.png' })
  }
  for (const width of [320, 360, 390, 640, 660, 800, 920, 1024, 1140, 1191, 1366]) {
    for (const page of [host, guest, spectator, lobby]) {
      await page.setViewportSize({ width, height: 820 })
      assert.ok(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        'Overflow at ' + width + ' for ' + [host, guest, spectator, lobby].indexOf(page),
      )
    }
  }
  await guest.setViewportSize({ width: 390, height: 844 })
  await spectator.locator('canvas.confetti').waitFor({ state: 'hidden' })
  await spectator.emulateMedia({ reducedMotion: 'reduce' })
  await host.click('#confetti')
  await host.locator('canvas.confetti').waitFor({ state: 'visible' })
  assert.ok(await spectator.locator('canvas.confetti').isHidden())
  await spectator.click('#present')
  await spectator.locator('.audience').waitFor()
  await spectator.click('#back')
  await spectator.locator('header').waitFor()
  await guest.locator('#raise').waitFor()
  await guest.locator('#stage').hover()
  await host.locator('.cursor').getByText('Lucía').waitFor()
  await spectator.locator('.cursor').getByText('Lucía').waitFor()
  await spectator.click('#cursorToggle')
  assert.equal(await spectator.locator('.cursor').count(), 0)
  await spectator.click('#cursorToggle')
  await host.click('#cursorToggle')
  assert.equal(await host.locator('.cursor').count(), 0)
  await host.click('#cursorToggle')
  await guest.click('#raise')
  await host.getByText(/1 pide turno/).waitFor()
  await host.click('#play')
  await host.getByText('Pausar').waitFor()
  await host.click('#random')
  await guest.locator('.person').getByText('Lucía').waitFor()
  assert.equal(await guest.locator('.person .animal').getAttribute('data-avatar'), avatar)
  for (const page of [host, guest, spectator]) {
    await page.locator('#currentSpeaker').getByText('Lucía').waitFor()
    assert.equal(
      await page.locator('#currentSpeaker .animal').getAttribute('data-avatar'),
      avatar,
    )
    await page.locator('.speakerBio').getByText(bio).waitFor()
  }
  await guest.getByRole('button', { name: 'Editar mi biografía' }).click()
  assert.equal(await guest.locator('#bio').inputValue(), bio)
  await guest.fill('#bio', edited)
  await guest.click('#profile button')
  await spectator.locator('.speakerBio').getByText(edited).waitFor()
  await guest.reload()
  await guest.locator('.speakerBio').getByText(edited).waitFor()
  await host.locator('.speakerBio').getByText(edited).waitFor()
  assert.equal(await screen.locator('#participants,.speakerBio').count(), 0)
  if (process.env.ROUND_SHOTS) {
    await spectator.screenshot({ path: process.env.ROUND_SHOTS + '/profiles.png' })
    await spectator.setViewportSize({ width: 390, height: 844 })
    await spectator.screenshot({ path: process.env.ROUND_SHOTS + '/profiles-mobile.png' })
    await spectator.setViewportSize({ width: 1366, height: 820 })
    await host.screenshot({ path: process.env.ROUND_SHOTS + '/profiles-admin.png' })
  }
  await host.click('#choose')
  await host.locator('#people [data-name="Carlos Chao"]').click()
  await spectator.locator('#currentSpeaker').getByText('Carlos Chao').waitFor()
  assert.equal(await spectator.locator('.speakerBio').count(), 0)
  await host.click('[data-slide="3"]')
  await host.locator('#caption').getByText('Aprender a programar').waitFor()
  await host.click('[data-q="1"]')
  await guest
    .locator('h1')
    .getByText(/Qué enseñarías/)
    .waitFor()
  await host.click('#next')
  await host.locator('#caption').getByText('Anécdotas y experiencias').waitFor()
  assert.equal(await host.locator('#questions [data-q]').count(), 4)
  await guest.locator('#slide h1').getByText(/trabajar hoy en día si vives en Cuba/).waitFor()
  await host.click('[data-slide="5"]')
  await spectator.reload()
  await spectator.locator('.rank').first().waitFor()
  await spectator.click('[data-vote="2"]')
  await spectator.locator('[data-vote="2"][aria-pressed="true"]').waitFor()
  await spectator.reload()
  await spectator.locator('[data-vote="2"][aria-pressed="true"]').waitFor()
  await guest.click('[data-vote="1"]')
  await host.locator('[data-vote="1"] span').getByText('1').waitFor()
  assert.equal(await host.locator('[data-vote="2"] span').textContent(), '0')
  await host.getByRole('button', { name: 'Resultados de visitantes' }).click()
  const resultRow = host.getByRole('dialog').locator('tbody tr').first()
  assert.deepEqual(await resultRow.locator('td').allTextContents(), ['0', '0', '1', '0', '0', '1'])
  await host.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
  await host.click('[data-level="1"] .grade')
  await guest.locator('[data-level="1"] [data-id="0"]').waitFor()
  assert.ok(await guest.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  await screen.reload()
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
  console.log(
    'PASS: UI, auth, guest view, profiles, cursors, YouTube, confetti, reduced motion, hand, questions, ranking and mobile',
  )
} finally {
  await browser.close()
}
