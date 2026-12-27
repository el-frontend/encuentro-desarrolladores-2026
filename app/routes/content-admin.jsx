import { redirect } from 'react-router'

export function loader({ context }) {
  if (!context.adminAllowed) throw new Response(null, { status: 403 })
  return redirect('/dashboard?seccion=contenido')
}
