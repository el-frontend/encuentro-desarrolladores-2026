import { index, route } from '@react-router/dev/routes'
export default [
  index('routes/home.jsx'),
  route('premios', 'routes/prizes.jsx'),
  route('sorteos', 'routes/raffles.jsx'),
  route('dashboard', 'routes/dashboard.jsx'),
  route('admin/sorteos', 'routes/raffle-admin.jsx'),
  route('admin/contenido', 'routes/content-admin.jsx'),
  route('horario', 'routes/schedule.jsx'),
  route('horario/oficial', 'routes/official-schedule.jsx'),
  route('horario/resultados', 'routes/schedule-results.jsx'),
  route('tour', 'routes/tour.jsx'),
  route('invitado', 'routes/spectator.jsx'),
  route('screen', 'routes/screen.jsx'),
]
