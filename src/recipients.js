import { label, participantNameLimit } from './state.js'

export const maxInvites = 100

export function validateRecipients(rows) {
  const people = []
  const errors = []
  const seen = new Set()
  if (!Array.isArray(rows) || !rows.length || rows.length > maxInvites)
    return { people, errors: ['Incluye entre 1 y ' + maxInvites + ' personas.'] }
  rows.forEach((row, i) => {
    const name = label(row?.name, participantNameLimit)
    const email = typeof row?.email === 'string' ? row.email.trim().toLowerCase() : ''
    const line = 'Fila ' + (i + 1) + ' · '
    if (!name || name !== row.name.trim() || name.toLowerCase() === 'carlos chao')
      errors.push(
        line + `Usa un nombre de hasta ${participantNameLimit} caracteres distinto al del moderador.`,
      )
    else if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email))
      errors.push(line + 'Revisa el correo.')
    else if (seen.has(email)) errors.push(line + 'Correo duplicado.')
    else {
      seen.add(email)
      people.push({ name, email })
    }
  })
  return { people, errors }
}

// Accept two spreadsheet columns, including quoted CSV names with commas.
export function parseList(text) {
  if (text.length > 48000)
    return { people: [], errors: ['Divide la lista en archivos más pequeños.'] }
  const rows = text
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      if (line.length > 350) return {}
      const fields = line.split(/[,;\t](?=(?:[^"]*"[^"]*")*[^"]*$)/).map((field) =>
        field
          .trim()
          .replace(/^"(.*)"$/, '$1')
          .replaceAll('""', '"'),
      )
      if (fields.length !== 2) return {}
      const [name, email] = fields[0].includes('@') ? fields.reverse() : fields
      return { name, email }
    })
  if (
    /^(nombre|name|correo|email)$/i.test(rows[0]?.name) &&
    /^(correo( electrónico)?|e-?mail|nombre|name)$/i.test(rows[0]?.email)
  )
    rows.shift()
  return validateRecipients(rows)
}
