import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:8792'

export function localOnly() {
  for (const file of ['.dev.vars', 'build/server/.dev.vars']) {
    const vars = readFileSync(file, 'utf8')
    assert.ok(!/^RESEND_API_KEY=.+/m.test(vars), 'Run tests without a local Resend key.')
  }
}

export async function manage(host, section) {
  await host.getByRole('link', { name: 'Panel de moderación' }).click()
  await host.getByRole('navigation', { name: 'Gestión del encuentro' })
    .getByRole('link', { name: section, exact: true }).click()
}

export async function returnToRoom(host) {
  await host.getByRole('link', { name: 'Abrir sala' }).click()
  await host.locator('#stage').waitFor()
}

export async function invite(host, guest, screen, shots, bio = '') {
  localOnly()
  await manage(host, 'Ponentes')
  await host.click('#inviteButton')
  await host.fill('#inviteName', 'Lucía')
  await host.fill('#inviteEmail', 'lucia@example.com')
  await host.click('#invite .primary')
  const url = await host.locator('#personalLink').inputValue({ timeout: 6000 })
  assert.ok(url.startsWith(origin + '/#invitacion='))
  assert.match(await host.locator('.linkResult').textContent(), /RESEND_API_KEY/)
  await host.click('#close')
  await guest.goto(url)
  await guest.locator('#ready').waitFor({ timeout: 5000 })
  assert.equal(await guest.locator('#join').isEnabled(), false)
  assert.equal(await guest.locator('#stage').count(), 0)
  assert.equal(await guest.locator('#bio').getAttribute('maxlength'), '160')
  await guest.fill('#bio', bio)
  if (shots) await guest.screenshot({ path: shots + '/ready.png' })
  await guest.check('#ready')
  await guest.click('#join')
  await guest.locator('#stage').waitFor()
  assert.equal(guest.url(), origin + '/')
  assert.match(await guest.locator('#visitorNote').textContent(), /Lucía/)
  await host.locator('.dashboardPeople li').filter({ hasText: 'Lucía' }).getByText('Entró a la sala').waitFor()
  await host.getByRole('link', { name: 'Directo', exact: true }).click()
  await host.getByRole('button', { name: 'Pantalla limpia para OBS' }).click()
  await host.click('#screenLink button')
  const capture = await host.locator('#personalLink').inputValue({ timeout: 6000 })
  assert.ok(capture.startsWith(origin + '/screen#pantalla='))
  await host.click('#close')
  await screen.goto(capture)
  await screen.locator('#stage').waitFor()
  await returnToRoom(host)
}

export async function watch(host, spectator) {
  await manage(host, 'Ponentes')
  await host.click('#inviteButton')
  await host.getByText('Visitantes', { exact: true }).click()
  await host.getByText('Crear enlace de visitante').click()
  const spectatorUrl = await host.locator('#personalLink').inputValue()
  assert.ok(spectatorUrl.startsWith(origin + '/invitado#invitado='))
  await host.click('#close')
  await spectator.goto(spectatorUrl)
  await spectator.locator('#stage').waitFor()
  assert.equal(spectator.url(), origin + '/invitado')
  await returnToRoom(host)
}
