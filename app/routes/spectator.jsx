import Room from '../room'

export async function loader({ request, context }) {
  const cookie = await context.issueVisitorCookie(request)
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(null, { headers })
}

export const headers = ({ loaderHeaders }) => loaderHeaders

export default function Spectator() {
  return <Room spectator />
}
