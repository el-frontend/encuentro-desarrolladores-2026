import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import { chromium } from 'playwright'
import { localOnly, manage, returnToRoom } from './access.js'
import { participantChatPath, spectatorChatPath } from '../src/chat.js'

localOnly()
const key = readFileSync('.dev.vars', 'utf8')
  .match(/^HOST_KEY=(.+)$/m)[1]
  .trim()
const origin = 'http://127.0.0.1:8794'
const shots = process.env.ROUND_SHOTS
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const server = spawn('node_modules/.bin/wrangler', [
  'dev',
  '--port',
  '8794',
  '--var',
  'RAFFLE_LOCAL_CODES:1',
  '--persist-to',
  mkdtempSync('.wrangler/raffles.'),
])
let output = ''
server.stdout.on('data', (data) => {
  output += data
})
server.stderr.on('data', (data) => {
  output += data
})
const errors = []
const publicPackets = []
async function page(width = 1366, height = 820) {
  const tab = await browser.newPage({ viewport: { width, height } })
  tab.setDefaultTimeout(6000)
  tab.on('pageerror', (error) => errors.push(error.message))
  tab.on('websocket', (ws) => {
    if (ws.url().endsWith('/sorteos/live'))
      ws.on('framereceived', ({ payload }) => {
        if (payload !== 'pong') publicPackets.push(JSON.parse(payload))
      })
  })
  return tab
}
const shot = (tab, name) =>
  shots && tab.screenshot({ path: shots + '/' + name + '.png', fullPage: true })
const button = (tab, name) => tab.getByRole('button', { name, exact: true })
async function getCode(tab, email) {
  await tab.fill('#email', email)
  const start = output.length
  await button(tab, 'Recibir código').click()
  await tab.locator('#code').waitFor()
  const code = output.slice(start).match(/Código local de sorteo:\s*(\d{6})/)?.[1]
  assert.ok(code, 'Missing local code')
  await tab.fill('#code', code)
}
const host = await page()
const viewer = await page(390, 844)
const another = await page()
const screen = await page(1280, 720)
const home = await page()
const notice = home.locator('.lobbyRaffle')
try {
  for (let i = 0; i < 200 && !output.includes('Ready on') && server.exitCode === null; i++)
    await delay(100)
  assert.ok(output.includes('Ready on'), 'Local server did not start')
  await host.goto(origin)
  await host.click('#login')
  await host.fill('#key', key)
  await host.click('#auth button')
  await manage(host, 'Directo')
  await button(host, 'Pantalla limpia para OBS').click()
  await host.click('#screenLink button')
  const screenLink = await host.locator('#personalLink').inputValue()
  await screen.goto(screenLink)
  await host.click('#close')
  assert.equal(await screen.locator('.liveChat').count(), 0)
  async function deniedChat(path, join) {
    const client = new WebSocket(origin.replace('http', 'ws') + path, { origin })
    return new Promise((resolve, reject) => {
      client.on('error', reject)
      client.on('message', () => reject(new Error('Se recibieron mensajes sin acceso al chat.')))
      client.on('close', resolve)
      if (join) client.on('open', () => client.send(JSON.stringify({ type: 'join', ...join })))
    })
  }
  assert.equal(await deniedChat(spectatorChatPath), 4001)
  assert.equal(await deniedChat(participantChatPath, { key: 'incorrecta' }), 4001)
  const screenTicket = new URLSearchParams(new URL(screenLink).hash.slice(1)).get('pantalla')
  assert.ok(screenTicket)
  assert.equal(await deniedChat(participantChatPath, { ticket: screenTicket }), 4001)
  await host.getByRole('link', { name: 'Ponentes', exact: true }).click()
  await host.click('#inviteButton')
  await host.fill('#inviteName', 'Invitada del chat')
  await host.fill('#inviteEmail', 'invitada@example.com')
  await button(host, 'Enviar invitación').click()
  await host.locator('#personalLink').waitFor()
  const participant = await page(390, 844)
  await participant.goto(await host.locator('#personalLink').inputValue())
  await participant.check('#ready')
  await participant.click('#join')
  await host.click('#close')
  await returnToRoom(host)
  const participantChat = participant.getByRole('dialog', { name: 'Chat de participantes' })
  const hostChat = host.getByRole('dialog', { name: 'Chat de participantes' })
  for (const tab of [participant, host])
    await tab.getByRole('button', { name: /Abrir chat de participantes/ }).click()
  async function sendChat(section, text) {
    const input = section.getByRole('textbox', { name: 'Mensaje' })
    await input.fill(text)
    await button(section, 'Enviar').click()
    await section.getByRole('log').getByText(text, { exact: true }).waitFor()
    assert.equal(await input.inputValue(), '')
  }
  const participantText = 'Mensaje de la sala de participantes <b>sin HTML</b>'
  await sendChat(participantChat, participantText)
  await hostChat.getByText(participantText, { exact: true }).waitFor()
  assert.equal(await hostChat.locator('.chatMessage p b').count(), 0)
  await participant.reload()
  await participant.getByRole('button', { name: /Abrir chat de participantes/ }).click()
  await participantChat.getByText(participantText, { exact: true }).waitFor()
  await hostChat.getByRole('button', { name: 'Cerrar chat' }).click()
  await shot(participant, 'participant-chat')
  await participantChat.getByRole('button', { name: 'Cerrar chat' }).click()
  await home.goto(origin)
  await home.getByText('Acceso por invitación').waitFor()
  await viewer.goto(origin + '/sorteos')
  await another.goto(origin + '/sorteos')
  await viewer.getByText('Inscripción cerrada').waitFor()
  const api = async (tab, data, from = origin) => {
    const endpoint = origin + '/sorteos/participar'
    const { token } = await (await tab.request.get(endpoint)).json()
    return tab.request.post(endpoint, {
      data,
      headers: { Origin: from, 'X-Raffle-CSRF': token },
    })
  }
  assert.equal((await viewer.request.post(origin + '/sorteos/participar', {
    data: { action: 'me' },
    headers: { Origin: origin },
  })).status(), 403)
  assert.equal((await api(viewer, { action: 'me' }, 'https://example.org')).status(), 403)
  assert.equal(
    (await api(viewer, { action: 'code', email: 'closed@example.com' })).status(),
    403,
  )
  const admin = await page()
  await admin.goto(origin + '/admin/sorteos')
  await admin.fill('#key', 'wrong')
  await button(admin, 'Entrar').click()
  await admin.getByRole('alert').waitFor()
  assert.equal(await admin.getByRole('switch').count(), 0)
  await admin.fill('#key', key)
  await button(admin, 'Entrar').click()
  const toggle = admin.getByRole('switch', { name: 'Mostrar patrocinadores' })
  assert.equal(await toggle.getAttribute('aria-checked'), 'false')
  await admin.getByText('Vista previa privada').click()
  const mainSponsors = ['elTOQUE', 'QvaPay', 'Cubapk']
  async function checkLogos(
    tab,
    selector,
    names = [...mainSponsors, 'Capo Digital', 'Avangenio', 'Telson Security'],
  ) {
    const images = tab.locator(selector + ' img')
    await images.first().waitFor()
    assert.deepEqual(
      await images.evaluateAll(async (nodes) =>
        Promise.all(
          nodes.map(async (img) => {
            await img.decode()
            return img.naturalWidth && img.getBoundingClientRect().width > 0 && img.alt
          }),
        ),
      ),
      names,
    )
  }
  await checkLogos(admin, '.sponsorPreview')
  await checkLogos(admin, '.sponsorPreview .jointSponsor', mainSponsors)
  assert.equal(
    await admin.getByRole('link', { name: 'Telson Security' }).getAttribute('href'),
    'https://telsonsecurity.com/es',
  )
  await shot(admin, 'preview')
  for (const tab of [viewer, home, another])
    assert.equal(await tab.locator('.sponsorBand').count(), 0)
  for (const path of ['/', '/sorteos']) {
    const response = await home.request.get(origin + path)
    assert.ok(response.ok())
    assert.doesNotMatch(await response.text(), /id="patrocinadores"|Telson Security/)
  }
  assert.equal(await host.locator('#strip button').count(), 8)
  assert.ok(
    !/eltoque|cubapk|qvapay|capodigital|avangenio|telson/i.test(JSON.stringify(publicPackets)),
  )
  await host.click('#next')
  await screen.getByText(/Qué haces hoy/).waitFor()
  await host.click('#prev')
  await screen.locator('.cover').waitFor()
  await toggle.click()
  await checkLogos(home, '.sponsorBand')
  await checkLogos(another, '.sponsorBand')
  for (const path of ['/', '/sorteos']) {
    const response = await home.request.get(origin + path)
    assert.ok(response.ok())
    const html = await response.text()
    assert.match(html, /id="patrocinadores"/)
    assert.match(html, /alt="Telson Security" width="1887" height="616"/)
  }
  await shot(another, 'closed')
  await shot(home, 'home')
  for (const width of [320, 390, 720, 960, 1040, 1400, 1920]) {
    await home.setViewportSize({ width, height: 844 })
    assert.ok(await home.evaluate(() => document.body.scrollWidth <= innerWidth))
    await checkLogos(home, '.sponsorBand')
    if (width === 390) await shot(home, 'home-mobile')
  }
  assert.equal(await notice.getAttribute('href'), '/sorteos')
  assert.equal(await host.locator('#strip button').count(), 11)
  await host.click('#next')
  await checkLogos(screen, '.platforms', ['elTOQUE', 'Cubapk'])
  await participant.locator('.platforms').waitFor()
  await shot(screen, 'platforms')
  await shot(participant, 'platforms-mobile')
  for (const tab of [screen, participant]) {
    const eltoque = tab.getByRole('region', { name: 'elTOQUE' })
    const cubapk = tab.getByRole('region', { name: 'Cubapk' })
    await eltoque.getByText(/Consulta tres meses/).waitFor()
    await cubapk.getByText(/conexiones lentas/).waitFor()
    const left = await eltoque.boundingBox()
    const right = await cubapk.boundingBox()
    assert.equal(left.y, right.y)
    assert.ok(left.x + left.width <= right.x + 1)
    for (const [link, url] of [
      [eltoque.getByRole('link', { name: /Documentación de la API/ }), 'https://tasas.eltoque.com/docs/'],
      [eltoque.getByRole('link', { name: /Solicitar acceso/ }), 'https://tasas-token.eltoque.com/'],
      [cubapk.getByRole('link'), 'https://cubapk.com/'],
    ]) {
      assert.equal(await link.getAttribute('href'), url)
      await link.click({ trial: true })
    }
  }
  await host.click('#next')
  await checkLogos(screen, '.payments', ['QvaPay'])
  await screen.getByText(/enlaces de cobro/).waitFor()
  assert.equal(await screen.getByRole('link', { name: /Abrir QvaPay/ }).getAttribute('href'), 'https://www.qvapay.com/')
  assert.equal(await screen.getByRole('link', { name: /Documentación de la API/ }).getAttribute('href'), 'https://www.qvapay.com/docs')
  await shot(screen, 'payments')
  await host.click('#next')
  await screen.getByText(/Qué haces hoy/).waitFor()
  await host.click('[data-slide="10"]')
  await checkLogos(screen, '.closing')
  await admin.reload()
  await admin.fill('#key', key)
  await button(admin, 'Entrar').click()
  assert.equal(await toggle.getAttribute('aria-checked'), 'true')
  await toggle.click()
  await screen.locator('.sponsorScene').waitFor({ state: 'detached' })
  await home.locator('.sponsorBand').waitFor({ state: 'detached' })
  await another.locator('.sponsorBand').waitFor({ state: 'detached' })
  assert.equal(await host.locator('#strip button').count(), 8)
  assert.equal(await host.locator('button.current').getAttribute('data-slide'), '7')
  await home.reload()
  await home.getByText('Inscripción cerrada').waitFor()
  assert.equal(await home.locator('.sponsorBand').count(), 0)
  await button(admin, 'Abrir inscripción').click()
  await viewer.locator('#email').waitFor()
  await notice.getByText('Participar').waitFor()
  await shot(viewer, 'mobile')
  await shot(another, 'public')
  async function create(title, count) {
    await button(admin, 'Nuevo sorteo').click()
    await admin.fill('#raffleTitle', title)
    await admin.fill(
      '#raffleDescription',
      'Una licencia anual para tu editor de código favorito.',
    )
    await admin.fill('#winnerCount', String(count))
    await button(admin, 'Crear sorteo').click()
    await admin.locator('.draft').getByText(title, { exact: true }).waitFor()
  }
  const prize = 'Un año de herramientas'
  await create(prize, 2)
  await create('Una camiseta', 1)
  await admin.getByRole('link', { name: 'Resumen', exact: true }).click()
  await admin.getByText('Min 20', { exact: true }).waitFor()
  await admin.getByText('Min 110', { exact: true }).waitFor()
  await shot(admin, 'dashboard')
  await admin.getByRole('link', { name: 'Sorteos', exact: true }).click()
  const first = admin.locator('.draft').filter({ hasText: prize })
  assert.ok(await button(first, 'Ensayar').isDisabled())
  await button(first, 'Editar').click()
  await admin.fill(
    '#raffleDescription',
    'Dos licencias anuales para tu editor de código favorito.',
  )
  await button(admin, 'Guardar cambios').click()
  await first.getByText(/Dos licencias/).waitFor()
  const rogue = new WebSocket(origin.replace('http', 'ws') + '/sorteos/live', { origin })
  const denied = new Promise((resolve, reject) => {
    rogue.on('error', reject)
    rogue.on('close', resolve)
    rogue.on('message', () =>
      rogue.send(JSON.stringify({ type: 'raffle', action: 'registration', open: false })),
    )
  })
  assert.equal(await denied, 1008)
  assert.equal((await api(viewer, { action: 'enter', participant: 'fake' })).status(), 400)
  await getCode(viewer, 'lucia@example.com')
  await admin.getByText(/1 de 50 envíos/).waitFor()
  await button(viewer, 'Verificar y apuntarme').click()
  await viewer.locator('.myTicket').waitFor()
  await viewer.reload()
  await viewer.locator('.myTicket').getByText('N.º 01').waitFor()
  assert.ok(await viewer.locator('.myTicket').getByText('lu*****ia@example.com').isVisible())
  await shot(viewer, 'ticket')
  await getCode(another, 'diego@example.com')
  await button(another, 'Verificar y apuntarme').click()
  await another.locator('.myTicket').getByText('N.º 02').waitFor()
  const viewerChat = viewer.getByRole('dialog', { name: 'Chat de espectadores' })
  const anotherChat = another.getByRole('dialog', { name: 'Chat de espectadores' })
  for (const tab of [viewer, another])
    await tab.getByRole('button', { name: /Abrir chat de espectadores/ }).click()
  const viewerText = 'Saludos desde la sala de espectadores'
  await sendChat(viewerChat, viewerText)
  await anotherChat.getByText(viewerText, { exact: true }).waitFor()
  assert.ok(await anotherChat.getByText('Espectador N.º 01', { exact: true }).isVisible())
  assert.equal(await anotherChat.getByText(participantText, { exact: true }).count(), 0)
  assert.equal(await participantChat.getByText(viewerText, { exact: true }).count(), 0)
  await another.reload()
  await another.getByRole('button', { name: /Abrir chat de espectadores/ }).click()
  await anotherChat.getByText(viewerText, { exact: true }).waitFor()
  await shot(viewer, 'spectator-chat')
  for (const chat of [viewerChat, anotherChat])
    await chat.getByRole('button', { name: 'Cerrar chat' }).click()
  await admin.getByText('2 participantes', { exact: true }).waitFor()
  await admin.getByRole('link', { name: 'Ver lista de inscritos' }).click()
  await admin.getByText('lucia@example.com', { exact: true }).waitFor()
  await admin.getByText('diego@example.com', { exact: true }).waitFor()
  await admin.getByRole('link', { name: 'Sorteos', exact: true }).click()
  assert.equal(
    (await api(viewer, { action: 'code', email: 'third@example.com' })).status(),
    429,
  )
  await button(admin, 'Cerrar inscripción').click()
  await button(admin, 'Abrir inscripción').waitFor()
  await shot(admin, 'drafts')
  await button(first, 'Ensayar').click()
  await button(first, 'Confirmar ensayo').click()
  await screen.locator('.rolling').waitFor()
  assert.equal(await another.locator('.rolling').count(), 0)
  await host.click('#goLive')
  await button(host, 'Empezar en directo').click()
  await host.locator('.previewNotice').waitFor({ state: 'detached' })
  await button(first, 'Lanzar').waitFor()
  assert.equal(await host.locator('.raffleReminder').count(), 0)
  await host.evaluate(() => {
    window.realTime = Date.now
    Date.now = () => window.realTime() + 20 * 60_000
  })
  const reminder = host.locator('.raffleReminder')
  await reminder.getByText(prize, { exact: false }).waitFor()
  assert.equal(await viewer.locator('.raffleReminder').count(), 0)
  await button(reminder, 'En 5 minutos').click()
  await reminder.waitFor({ state: 'detached' })
  await host.evaluate(() => {
    Date.now = window.realTime
    delete window.realTime
  })
  await manage(host, 'Sorteos')
  const mirror = host.locator('.draft').filter({ hasText: prize })
  await button(first, 'Lanzar').click()
  await button(mirror, 'Lanzar').click()
  // Hold both requests until both moderators have clicked. Otherwise the first
  // result can unmount the second confirmation before Playwright clicks it.
  const moderators = [admin, host]
  await Promise.all(
    moderators.map((tab) =>
      tab.evaluate(() => {
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (data) {
          if (data === 'ping' || JSON.parse(data).action !== 'launch')
            return send.call(this, data)
          WebSocket.prototype.send = send
          window.releaseLaunch = () => send.call(this, data)
        }
      }),
    ),
  )
  await Promise.all([
    button(first, 'Confirmar lanzamiento').click(),
    button(mirror, 'Confirmar lanzamiento').click(),
  ])
  await Promise.all(moderators.map((tab) => tab.evaluate(() => window.releaseLaunch())))
  await screen.locator('.rolling').waitFor()
  await notice.getByText(prize).waitFor()
  await shot(screen, 'scroll')
  await viewer.reload()
  await viewer.locator('.rolling').waitFor()
  await viewer.locator('.myTicket').getByText('N.º 01').waitFor()
  await another.locator('.winList li').first().waitFor({ timeout: 8500 })
  await shot(another, 'first')
  await button(admin, 'Volver a la charla').waitFor({ timeout: 12500 })
  await screen.locator('.winList li').nth(1).waitFor()
  const winners = await screen.locator('.winList li').allTextContents()
  assert.deepEqual([...winners].sort(), [
    'N.º 01',
    'N.º 02',
  ])
  assert.deepEqual(await viewer.locator('.winList li').allTextContents(), winners)
  assert.ok(await viewer.getByText('¡Ganaste!').isVisible())
  const stop = await screen.evaluate(() => {
    const { y, height } = document.querySelector('.reelMarker').getBoundingClientRect()
    return [...document.querySelectorAll('.reelTicket')].find((el) => {
      const rect = el.getBoundingClientRect()
      return Math.abs(rect.y + rect.height / 2 - y - height / 2) < 2
    })?.textContent
  })
  assert.equal(stop, winners.at(-1))
  assert.doesNotMatch(JSON.stringify(publicPackets), /example\.com/)
  await shot(screen, 'winner')
  await shot(viewer, 'result')
  await button(admin, 'Volver a la charla').click()
  await first.locator('summary').click()
  assert.match(await first.innerText(), /lucia@example.com/)
  assert.match(await first.innerText(), /diego@example.com/)
  await admin.reload()
  await admin.fill('#key', key)
  await button(admin, 'Entrar').click()
  await first.locator('summary').waitFor()
  assert.equal(await button(first, 'Lanzar').count(), 0)
  await first.locator('summary').click()
  assert.match(await first.innerText(), /diego@example.com/)
  const second = admin.locator('.draft').filter({ hasText: 'Una camiseta' })
  await button(second, 'Lanzar').click()
  await button(second, 'Confirmar lanzamiento').click()
  await button(admin, 'Volver a la charla').waitFor({ timeout: 8500 })
  assert.equal(await another.locator('.winList li').count(), 1)
  await button(admin, 'Volver a la charla').click()
  await second.locator('summary').waitFor()
  await admin.setViewportSize({ width: 360, height: 800 })
  await shot(admin, 'admin-mobile')
  assert.ok(await admin.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.doesNotMatch(JSON.stringify(publicPackets), /lucia@example\.com|diego@example\.com/)
  assert.ok(
    publicPackets.every(
      (m) =>
        ['raffle', 'sponsors'].includes(m.type) &&
        !m.catalog &&
        !m.usage &&
        !m.state &&
        !m.raffle?.preview,
    ),
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS: private live chats, sponsors, enrollment, two-host launch, OBS, persistent winners and reuse',
  )
} catch (error) {
  console.error('Host', (await host.locator('body').innerText()).slice(-390))
  console.error('Viewer', (await viewer.locator('body').innerText()).slice(-320), errors)
  console.error(
    output
      .split('\n')
      .filter((line) => /ERROR|Error|Warning/.test(line))
      .slice(-10),
  )
  throw error
} finally {
  server.kill()
  await browser.close()
}
