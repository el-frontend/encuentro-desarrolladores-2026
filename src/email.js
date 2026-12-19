const origin = 'https://encuentro.elfrontend.com'
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function invitationEmail(name, email, ticket) {
  const link = origin + '/#invitacion=' + encodeURIComponent(ticket)
  return {
    from: 'ElFrontend <encuentro@elfrontend.com>',
    to: [email],
    subject: 'Tu invitación al Encuentro de desarrolladores cubanos 2026',
    text: `Hola, ${name}.\n\nEl 29 de diciembre de 2026 nos reunimos en ElFrontend para hablar de código, compartir experiencias y jugar una ronda de preguntas rápidas.\n\nAbre tu invitación personal, marca «Estoy listo» y entra a la sala.\n${link}\n\nGuarda este correo para volver a entrar. No compartas el enlace.\n\nElFrontend`,
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Tu invitación de ElFrontend</title>
<style>@media only screen and (max-width:480px){.pad{padding:22px!important}.title{font-size:33px!important}.date{font-size:12px!important}}</style>
</head><body style="margin:0;background:#101012;color:#ffedd2;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">El 29 de diciembre nos vemos en la sala. Guarda tu enlace personal.</div>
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
<p style="font-size:16px;line-height:1.55;color:#f4ede5;margin:0 0 16px">Este 29 de diciembre nos reunimos para hablar de código, compartir lo que aprendimos este año y jugar una ronda de preguntas rápidas.</p>
<p style="font-size:16px;line-height:1.55;color:#f4ede5;margin:0 0 22px">Abre tu invitación y marca <strong>«Estoy listo»</strong> para unirte a la sala.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#ff6b21" style="border-radius:9px"><a style="display:inline-block;color:#16110d;font:bold 17px Arial;text-decoration:none;padding:16px 24px;border-radius:9px" href="${link}">Abrir mi invitación &#8594;</a></td></tr></table>
<p style="border-top:1px solid #413b38;font-size:14px;color:#bcb9b5;line-height:1.55;padding-top:16px;margin:26px 0 0">Este enlace es personal. Guarda el correo para volver a entrar y evita reenviarlo.</p>
</td></tr></table></td></tr></table></body></html>`,
  }
}

export async function sendInvitations(apiKey, entries, request = fetch) {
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
    if (!response.ok)
      return {
        error:
          'Resend rechazó el envío. Revisa las direcciones, el remitente y la clave de envío.',
      }
    const data = await response.json()
    const receipts = multiple ? data.data : [data]
    return { sent: entries.map((_, i) => !!receipts[i]?.id) }
  } catch {
    return { error: 'No se pudo confirmar el envío. Puedes reintentarlo o copiar los enlaces.' }
  }
}
