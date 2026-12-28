const origin = 'https://encuentro.elfrontend.com'
const date = 'martes 29 de diciembre de 2026'
const roomTime = '10:45 a. m.'
const liveTime = '11:00 a. m.'
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function invitationEmail(name, email, ticket) {
  const link = origin + '/#invitacion=' + encodeURIComponent(ticket)
  return {
    from: 'ElFrontend <encuentro@elfrontend.com>',
    to: [email],
    subject: 'Tu invitación al Encuentro de desarrolladores cubanos 2026',
    text: `Hola, ${name}.\n\nEl ${date} nos reunimos en ElFrontend para hablar de código, compartir experiencias y jugar una ronda de preguntas rápidas.\n\nHora de Cuba\n${roomTime} · Nos vemos en la sala.\n${liveTime} · Comienza el directo.\n\nAbre tu invitación personal, marca «Estoy listo» y entra a la sala.\n${link}\n\nGuarda este correo para volver a entrar. No compartas el enlace.\n\nElFrontend`,
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Tu invitación de ElFrontend</title>
<style>@media only screen and (max-width:480px){.pad{padding:22px!important}.title{font-size:33px!important}.date{font-size:12px!important}}</style>
</head><body style="margin:0;background:#101012;color:#ffedd2;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">29 de diciembre · ${roomTime} en la sala · ${liveTime} en directo (hora de Cuba).</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#101012"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" bgcolor="#1a1a1d" style="max-width:580px;border-radius:18px;overflow:hidden;border:1px solid #393638">
<tr><td style="padding:12px 5% 12px 3%;background:#121214">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td style="font:bold 20px Arial;color:#fff7ec;letter-spacing:-1px"><img alt="" width="44" height="44" style="vertical-align:middle" src="${origin}/art/logo.png">ElFrontend</td>
<td class="date" align="right" style="color:#ffae80;font:15px 'Courier New',monospace">29 DIC 2026</td>
</tr></table></td></tr>
<tr><td><img width="580" style="display:block;width:100%;height:auto" src="${origin}/art/invitacion.jpg" alt="La Habana al atardecer"></td></tr>
<tr><td class="pad" style="padding:30px 38px 34px">
<h1 class="title" style="margin:0;color:#ffedd2;font:bold 43px/1.01 Arial;letter-spacing:-1.7px">Encuentro de<br>desarrolladores<br>cubanos 2026</h1>
<p style="font-size:17px;line-height:1.55;color:#f4ede5;margin:24px 0 10px">Hola, ${escape(name)}.</p>
<p style="font-size:16px;line-height:1.55;color:#f4ede5;margin:0 0 16px">El <strong>${date}</strong> nos reunimos para hablar de código, compartir lo que aprendimos este año y jugar una ronda de preguntas rápidas.</p>
<p style="font-size:16px;line-height:1.6;color:#f4ede5;margin:0 0 16px;padding:12px 16px;border-left:3px solid #ff6b21;background:#242021">
<strong>Hora de Cuba</strong><br>
<strong>${roomTime}</strong> · Nos vemos en la sala.<br>
<strong>${liveTime}</strong> · Comienza el directo.
</p>
<p style="font-size:16px;line-height:1.55;color:#f4ede5;margin:0 0 22px">Abre tu invitación y marca <strong>«Estoy listo»</strong> para unirte a la sala.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#ff6b21" style="border-radius:9px"><a style="display:inline-block;color:#16110d;font:bold 17px Arial;text-decoration:none;padding:16px 24px;border-radius:9px" href="${link}">Abrir mi invitación &#8594;</a></td></tr></table>
<p style="border-top:1px solid #413b38;font-size:14px;color:#bcb9b5;line-height:1.55;padding-top:16px;margin:26px 0 0">Este enlace es personal. Guarda el correo para volver a entrar y evita reenviarlo.</p>
</td></tr></table></td></tr></table></body></html>`,
  }
}

function rejection(status, { name = '', message = '' }) {
  if (name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded')
    return 'Se agotó el cupo de correos de Resend. Amplía el plan o copia los enlaces.'
  if (status === 429) return 'Resend recibió demasiadas solicitudes. Espera un momento y reintenta.'
  if (status === 401 || /api key/i.test(name + message))
    return 'La clave de Resend no es válida o no está activa. Revisa RESEND_API_KEY.'
  if (status === 403)
    return 'Resend no permite enviar desde elfrontend.com. Revisa que el dominio esté verificado.'
  if (status >= 500) return 'Resend no está disponible. Reintenta en unos minutos.'
  return 'Resend rechazó el envío. Revisa las direcciones, el remitente y la clave de envío.'
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function sendInvitations(apiKey, entries, request = fetch, wait = pause) {
  if (!apiKey) return { error: 'Falta configurar RESEND_API_KEY. Puedes copiar los enlaces.' }
  const multiple = entries.length > 1
  const messages = entries.map(({ name, email, ticket }) => invitationEmail(name, email, ticket))
  // Use the digest of the exact set of links, never the links themselves.
  const bytes = new TextEncoder().encode(entries.map((entry) => entry.hash).join(','))
  const idempotency = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  try {
    const response = await request('https://api.resend.com/emails' + (multiple ? '/batch' : ''), {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'encuentro-' + idempotency.join('-'),
      },
      body: JSON.stringify(multiple ? messages : messages[0]),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      const detail = (await response.json().catch(() => null)) ?? {}
      const badRequest = response.status === 400 || response.status === 422
      // One invalid address rejects the whole batch, so isolate it.
      if (multiple && badRequest && !/api key/i.test(detail.message))
        return await sendIndividually(apiKey, entries, request, wait)
      return { error: rejection(response.status, detail) }
    }
    const data = await response.json()
    const receipts = multiple ? data.data : [data]
    return { sent: entries.map((_, i) => !!receipts[i]?.id) }
  } catch {
    return { error: 'No se pudo confirmar el envío. Puedes reintentarlo o copiar los enlaces.' }
  }
}

async function sendIndividually(apiKey, entries, request, wait) {
  const results = []
  for (const entry of entries) {
    // Stay below Resend's per-second request limit.
    if (results.length) await wait(500)
    results.push(await sendInvitations(apiKey, [entry], request))
  }
  const errors = results.map(({ error }) => error)
  const failed = errors.filter(Boolean)
  return {
    sent: results.map(({ sent }) => !!sent?.[0]),
    errors,
    ...(failed.length && { error: failed[0] }),
  }
}
