export const quickQuestions = [
  { title: '¿Qué área prefieres?', options: ['Backend', 'Frontend', 'Fullstack'] },
  {
    title: '¿Qué lenguaje prefieres?',
    options: ['Rust', 'Go', 'JavaScript', 'C++', 'Python', 'TypeScript', 'Java', 'Otro'],
  },
  {
    title: '¿Con qué sistema programas?',
    options: ['Linux', 'macOS', 'Windows', 'Otro'],
  },
  {
    title: '¿Qué editor usas más?',
    options: ['VS Code', 'Cursor', 'Vim / Neovim', 'JetBrains', 'Zed', 'Otro'],
  },
  {
    title: '¿Cómo prefieres trabajar?',
    options: ['En remoto', 'En la oficina', 'Híbrido'],
  },
  {
    title: '¿Cuándo programas mejor?',
    options: ['Por la mañana', 'Por la tarde', 'Por la noche', 'De madrugada'],
  },
]
export const questionMs = 10_000
export const roundMs = questionMs * quickQuestions.length
export const anecdotesSlide = 2
export const quickSlide = 6

export const slides = [
  [
    'Inicio',
    'Bienvenida',
    8,
    'havana',
    [
      'Encuentro de desarrolladores cubanos',
      '¿Desde dónde te conectas y qué te gustaría compartir?',
      '¿Qué fue lo mejor que te pasó como dev este año?',
    ],
    '30%',
  ],
  [
    'Balance',
    'Así cambió el trabajo',
    15,
    'havana',
    [
      '¿Qué haces hoy en diez minutos que antes te llevaba una tarde?',
      '¿Escribimos mejor software o solo lo entregamos más rápido?',
      '¿Qué dejaste de hacer en 2026?',
    ],
    '25%',
  ],
  [
    'Anécdotas',
    'Anécdotas y experiencias',
    22,
    'learn',
    [
      '¿Qué haces para trabajar hoy en día si vives en Cuba?',
      '¿Nos puedes contar una anécdota graciosa o una experiencia profesional de la que te sientas orgulloso?',
      'Para quienes emigraron, ¿qué fue lo más duro de irse?',
      '¿Qué consejos les darías a quienes quieren salir del país?',
    ],
    '60%',
  ],
  [
    'Educación',
    'Aprender a programar',
    20,
    'learn',
    [
      '¿Usarías IA desde el primer día si empezaras de cero?',
      '¿Qué enseñarías en una hora si la IA crea la app en segundos?',
      '¿Qué necesita saber un junior para defender su código?',
    ],
    '79%',
  ],
  [
    'Empleo',
    'Trabajo en 2027',
    25,
    'havana',
    [
      'Si tuvieras que buscar trabajo mañana, ¿por dónde empezarías?',
      '¿Qué oportunidades has encontrado trabajando desde Cuba?',
      '¿Qué te haría contratar a un junior sin experiencia?',
      '¿Qué pesa más, un proyecto propio o pasar por varias empresas?',
    ],
    '17%',
  ],
  ['Tier List', 'Tier List de modelos de IA', 15, 'tier', [], 'center'],
  ['Rápidas', 'Preguntas rápidas', 5, 'learn', quickQuestions.map((q) => q.title), 'right'],
  [
    'Cierre',
    'Rumbo a 2027',
    4,
    'tier',
    [
      '¿Qué te atreves a predecir para 2027?',
      '¿Qué vas a aprender y qué puedes enseñarle a la comunidad?',
      '¿Con qué idea te quedas del encuentro de hoy?',
    ],
    '50%',
  ],
  ['Patrocinan', 'Presentación de patrocinadores', 2, 'havana', [], 'center', 'opening'],
  ['Principal', 'Patrocinio principal', 3, 'learn', [], 'center', 'featured'],
  ['Gracias', 'Gracias a los patrocinadores', 1, 'havana', [], 'center', 'closing'],
]
// Preserve saved slide IDs and speaker times across deployments.
export const slideOrder = [0, 8, 1, 4, 3, 9, anecdotesSlide, 5, quickSlide, 7, 10]
export const discussionSlides = slideOrder.filter(
  (id) => id !== quickSlide && slides[id][4].length,
)
export const contentLimits = {
  tierLists: 12,
  tierTitleLength: 64,
  tierDescriptionLength: 120,
  models: 12,
  modelLength: 22,
  questions: 12,
  questionLength: 140,
  quick: 12,
  quickTitleLength: 96,
  options: 8,
  optionLength: 32,
}
const baseOrder = slideOrder.filter((id) => !slides[id][6])
export const orderFor = (state) => (state.sponsorsVisible ? slideOrder : baseOrder)

// Return the time allotted to the three sponsor slots to their original blocks.
export function durationFor(state, id) {
  const extra = state.sponsorsVisible ? 0 : ({ 0: 2, 2: 3, 7: 1 }[id] ?? 0)
  return slides[id][2] + extra
}

export const defaults = [
  'GPT-4.1',
  'Claude Sonnet 4',
  'Gemini 2.5 Pro',
  'DeepSeek R1',
  'Qwen3-Coder',
]
export const grades = ['S', 'A', 'B', 'C', 'D', '–']
export const colors = ['#fe836a', '#ffb876', '#f8d787', '#a5d8ae', '#9fc1f2', '#99999e']
