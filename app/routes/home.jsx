import Room from '../room'

export function loader({ context }) {
  return context.publicRaffle()
}

export default function Home({ loaderData }) {
  return <Room publicRaffle={loaderData} />
}
