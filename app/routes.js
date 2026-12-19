import { index, route } from '@react-router/dev/routes'
export default [
  index('routes/home.jsx'),
  route('tour', 'routes/tour.jsx'),
  route('invitado', 'routes/spectator.jsx'),
  route('screen', 'routes/screen.jsx'),
]
