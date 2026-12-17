import { slides, grades, colors } from './agenda.js'
const $ = (id) => document.getElementById(id)
const paths = {
  cursor: 'M4 3l6 18 2-8 8-3z',
  window: 'M3 4h18v16H3zM3 9h18M7 6.5h1',
  screen: 'M3 4h18v13H3zM12 17v4m-4 0h8M10 8l5 2.5-5 2.5z',
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  reset: 'M4 10a8.4 8.4 0 1 1 1 7M4 4v6h6',
  play: 'M6 4l13 8-13 8z',
  pause: 'M7 5v14m10-14v14',
  people:
    'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 .1 0M16 4a4 4 0 0 1 0 7m2 3q4 1 4 6',
  shuffle: 'M3 6h3c5 0 7 12 11 12h4m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 3-3h4m-3-3 3 3-3 3',
  close: 'M5 5l14 14M19 5 5 19',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 7v4m-4 0h8',
  arrow: 'M9 6l6 6-6 6',
}
const icon = (name) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[name] +
  '"/></svg>'
document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))
const safe = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const pad = (n) => String(n).padStart(2, '0')
const fmt = (ms, hours = false) => {
  const s = Math.floor(ms / 1000)
  return (
    (hours || s >= 3600 ? pad(Math.floor(s / 3600)) + ':' : '') +
    pad(Math.floor(s / 60) % 60) +
    ':' +
    pad(s % 60)
  )
}

const cleanScreen = location.pathname === '/screen' || location.hash === '#screen'
if (cleanScreen) document.body.classList.add('audience', 'screen')
let state = null,
  isGuest = true,
  offset = 0,
  roster = [],
  tally = [],
  mine = [],
  hand = false,
  alias = '',
  showCursors = true
const getSessionId = () => {
  try {
    const key = 'encuentro-id'
    const value = localStorage.getItem(key) || crypto.randomUUID()
    localStorage.setItem(key, value)
    return value
  } catch {
    return crypto.randomUUID()
  }
}
const id = getSessionId()
function tick() {
  if (!state) return
  const delta = state.running ? Math.max(0, Date.now() + offset - state.start) : 0
  const elapsed = state.blocks[state.index] + delta,
    budget = slides[state.index][2] * 60000
  const total = state.blocks.reduce((a, b) => a + b, delta)
  $('total').textContent = fmt(total, true)
  $('turn').textContent = fmt(state.turn + delta)
  $('progress').style.width = Math.min(100, (elapsed / budget) * 100) + '%'
  $('blockTime').textContent = fmt(elapsed) + ' / ' + fmt(budget)
  $('blockTime').classList.toggle('over', elapsed > budget)
  $('block').textContent = slides[state.index][0] + ' · ' + Math.floor(total / 60000) + '/120 min'
}
const initials = (name) =>
  name
    .split(' ')
    .map((t) => t[0])
    .slice(0, 2)
    .join('')
function render() {
  const i = state.index,
    [name, topic, mins, art, questions, pos] = slides[i],
    q = state.questions[i],
    cover = !i && !q,
    tier = i === 5
  const speaker = state.speaker
  const slide = $('slide')
  slide.className = cover ? 'cover' : tier ? 'tier' : 'topic'
  slide.style.cssText = '--image:var(--' + art + ');--pos:' + pos
  slide.innerHTML =
    '<div class="slideHead"><div class="logo">ElFrontend</div><span>' +
    (cover ? '29 DIC 2026' : pad(i + 1) + ' / 07') +
    '</span></div>' +
    (tier
      ? board()
      : '<div class="art"></div><div class="titleBlock">' +
        (cover
          ? '<h1>Encuentro de<br>desarrolladores<br><b>cubanos</b></h1>'
          : '<div class="kicker">' +
            topic +
            '　' +
            pad(q + 1) +
            ' / ' +
            pad(questions.length) +
            '</div><h1>' +
            questions[q] +
            '</h1>') +
        '</div>') +
    '<div class="slideFoot"><span class="person">' +
    icon('mic') +
    safe(speaker) +
    '</span><span>' +
    (cover
      ? 'Cubanos por el mundo'
      : tier
        ? 'Votación en vivo'
        : 'Encuentro de desarrolladores cubanos') +
    '</span></div>'
  $('caption').innerHTML = '<span><b>' + pad(i + 1) + '</b> / 07</span>' + topic
  $('strip').innerHTML = slides
    .map(
      ([n, t, m, a, list, p], j) =>
        '<button data-slide="' +
        j +
        '" title="' +
        t +
        ' · ' +
        m +
        ' min" class="thumbnail ' +
        (i === j ? 'current' : '') +
        '"><div class="frame" style="--image:var(--' +
        a +
        ');--pos:' +
        p +
        '">' +
        pad(j + 1) +
        '</div><span class="thumbTitle">' +
        n +
        '</span></button>',
    )
    .join('')
  $('prev').disabled = !i
  $('next').disabled = i === slides.length - 1
  $('currentSpeaker').innerHTML =
    '<span class="avatar">' +
    safe(initials(speaker)) +
    '</span><div class="fill"><b>' +
    safe(speaker) +
    '</b><small>' +
    (state.speaker !== 'Carlos Chao' ? 'Participante' : 'Moderador') +
    '</small></div>' +
    icon('arrow')
  $('qTitle').textContent = tier ? 'Clasificar modelos' : i ? 'Preguntas' : 'Apertura'
  $('qCount').textContent = tier
    ? state.ranks.filter((r) => r < 5).length + ' / ' + state.models.length
    : pad(q + 1) + ' / ' + pad(questions.length)
  $('questions').innerHTML = tier
    ? '<div class="note">Selecciona un modelo y luego su nivel en el tablero. También puedes arrastrarlo.</div><select aria-label="Modelo activo" id="model">' +
      state.models
        .map(
          (n, k) =>
            '<option value="' +
            k +
            '" ' +
            (state.selected === k ? 'selected' : '') +
            '>' +
            safe(n) +
            '</option>',
        )
        .join('') +
      '</select><button id="editModels">Editar modelos</button>'
    : questions
        .map(
          (t, j) =>
            '<button data-q="' +
            j +
            '" class="choice ' +
            (j === q ? 'on' : '') +
            '"><span>' +
            pad(j + 1) +
            '</span>' +
            (!i && !j ? 'Portada del encuentro' : t) +
            '</button>',
        )
        .join('')
  if (tier) {
    $('model').onchange = (e) => selectModel(+e.target.value)
    $('editModels').onclick = editModels
  }
  $('play').innerHTML = state.running
    ? icon('pause') + 'Pausar'
    : icon('play') + (state.blocks.some(Boolean) ? 'Seguir' : 'Iniciar')
  $('status').textContent = state.running
    ? 'En curso'
    : state.blocks.some(Boolean)
      ? 'En pausa'
      : 'En espera'
  $('status').className = 'status' + (state.running ? ' running' : '')
  $('cursorToggle').setAttribute('aria-pressed', String(showCursors))
  $('cursorToggle').classList.toggle('off', !showCursors)
  $('pointers').hidden = !showCursors
  tick()
  renderVotes()
}
function openDialog(title, html) {
  $('modalTitle').textContent = title
  $('dialogBody').innerHTML = html
  $('modal').showModal()
}
$('close').onclick = () => $('modal').close()
function board() {
  return (
    '<div class="board"><div class="tierTitle">Tier List <strong class="accent">· Modelos de IA</strong></div>' +
    grades
      .map(
        (g, r) =>
          '<div class="rank" data-level="' +
          r +
          '"><button class="grade" aria-label="' +
          (r === 5 ? 'Sin clasificar' : 'Nivel ' + g) +
          '" style="--rank:' +
          colors[r] +
          '">' +
          g +
          '</button><div class="slots">' +
          state.models
            .map((m, k) =>
              state.ranks[k] === r
                ? '<button draggable="' +
                  !isGuest +
                  '" data-id="' +
                  k +
                  '" class="' +
                  (k === state.selected ? 'chosen' : '') +
                  '">' +
                  safe(m) +
                  '</button>'
                : '',
            )
            .join('') +
          '</div></div>',
      )
      .join('') +
    '</div>'
  )
}
function editModels() {
  openDialog(
    'Modelos de IA',
    '<p>Hasta seis modelos. Cambia los ejemplos por las versiones que quieran votar. Se conserva el nivel de los nombres que mantengas.</p><form id="edit">' +
      Array.from(
        { length: 6 },
        (_, i) =>
          '<input placeholder="Modelo ' +
          (i + 1) +
          '" aria-label="Modelo ' +
          (i + 1) +
          '" maxlength="22" value="' +
          safe(state.models[i] || '') +
          '">',
      ).join('') +
      '<button class="primary">Guardar modelos</button></form>',
  )
  $('edit').onsubmit = (e) => {
    e.preventDefault()
    const names = [
      ...new Set(
        [...e.target.querySelectorAll('input')].map((el) => el.value.trim()).filter(Boolean),
      ),
    ]
    if (!names.length) return
    command('models', { names })
    $('modal').close()
  }
}
$('slide').onclick = (e) => {
  if (isGuest) return
  let item = e.target.closest('[data-id]'),
    row = e.target.closest('[data-level]')
  if (item) selectModel(+item.dataset.id)
  else if (row) assign(+row.dataset.level)
}
let drag = null
$('slide').ondragstart = (e) => {
  const item = e.target.closest('[data-id]')
  if (item && !isGuest) {
    drag = +item.dataset.id
    e.dataTransfer.setData('text/plain', String(drag))
  }
}
$('slide').ondragover = (e) => {
  if (drag !== null) e.preventDefault()
}
$('slide').ondrop = (e) => {
  e.preventDefault()
  const row = e.target.closest('[data-level]')
  if (row && drag !== null) assign(+row.dataset.level, drag)
  drag = null
}
$('slide').ondragend = () => (drag = null)
$('prev').onclick = () => go(state.index - 1)
$('next').onclick = () => go(state.index + 1)
$('strip').onclick = (e) => {
  let b = e.target.closest('[data-slide]')
  if (b) go(+b.dataset.slide)
}
$('questions').onclick = (e) => {
  let b = e.target.closest('[data-q]')
  if (b) ask(+b.dataset.q)
}
const pointerColors = ['#84e5c3', '#c1acff', '#ffd38c', '#ff8ea5', '#a1d8ff']
function pointer(id, name, x, y, color) {
  let el = $('ptr' + id)
  if (!el) {
    el = document.createElement('div')
    el.className = 'cursor'
    el.id = 'ptr' + id
    el.style.setProperty('--ink', color)
    el.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M2 2L21 11L12 13L8 22Z" stroke="#151515" stroke-width="1.4" fill="currentColor"/></svg><span></span>'
    el.style.color = color
    el.querySelector('span').textContent = name
    $('pointers').append(el)
  }
  el.style.left = x * 100 + '%'
  el.style.top = y * 100 + '%'
  el.querySelector('span').textContent = name
  clearTimeout(el.expire)
  el.expire = setTimeout(() => el.remove(), 3000)
}

let socket,
  retry = 0,
  hostKey = '',
  lastMove = 0,
  lastSeen = 0,
  noticeTimer,
  ready = false
function notice(text) {
  $('message').textContent = text
  $('message').hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => ($('message').hidden = true), 3200)
}
function send(data) {
  if (socket?.readyState === WebSocket.OPEN && ready) socket.send(JSON.stringify(data))
  else if (data.type !== 'cursor') notice('Esperando conexión…')
}
function command(type, values = {}) {
  if (!isGuest && state) send({ type, ...values, revision: state.revision })
}
function go(index) {
  if (slides[index]) command('slide', { index })
}
function ask(index) {
  if (state && slides[state.index][4][index]) command('question', { index })
}
function speak(name) {
  command('speaker', { name })
  $('modal').close()
}
function assign(rank, index = state.selected) {
  command('rank', { rank, index })
}
function selectModel(index) {
  command('model', { index })
}

function renderVotes() {
  const target = $('votes')
  if (state.index !== 5) {
    target.innerHTML = ''
    return
  }
  const index = state.selected
  if (isGuest) $('qTitle').textContent = 'Vota el modelo activo'
  const count = tally[index].reduce((a, b) => a + b, 0)
  target.innerHTML =
    '<p><b>' +
    safe(state.models[index]) +
    '</b> · ' +
    count +
    (count === 1 ? ' voto' : ' votos') +
    '</p><div class="options">' +
    tally[index]
      .map(
        (value, rank) =>
          '<button data-vote="' +
          rank +
          '" style="--rank:' +
          colors[rank] +
          '" aria-pressed="' +
          (mine[index] === rank) +
          '">' +
          grades[rank] +
          '<span>' +
          value +
          '</span></button>',
      )
      .join('') +
    '</div>' +
    '<small class="note">' +
    (isGuest
      ? 'Puedes cambiar tu voto mientras el modelo esté activo.'
      : 'Elige el nivel definitivo en el tablero según la votación.') +
    '</small>'
}
$('votes').onclick = (e) => {
  const button = e.target.closest('[data-vote]')
  if (!button || !state) return
  if (isGuest && !alias) return profile()
  send({
    type: 'vote',
    index: state.selected,
    rank: +button.dataset.vote,
    revision: state.revision,
  })
}

function profile() {
  openDialog(
    'Participar en la charla',
    '<p>Tu alias se verá en el cursor y cuando tengas la palabra. Evita poner datos de contacto.</p><form id="nickname"><input id="name" aria-label="Alias" maxlength="24" required placeholder="Tu alias" value="' +
      safe(alias) +
      '"><button class="primary">Entrar</button></form>',
  )
  $('name').focus()
  $('nickname').onsubmit = (e) => {
    e.preventDefault()
    const name = $('name').value.trim()
    if (!name) return
    send({ type: 'profile', name })
    $('modal').close()
  }
}
$('profile').onclick = profile
$('raise').onclick = () => send({ type: 'hand', raised: !hand })
function peopleList() {
  if (!$('people') || !$('modal').open) return
  const filter = $('search').value.toLowerCase().trim()
  const options = [...roster].sort((a, b) => Number(b.hand) - Number(a.hand))
  $('people').innerHTML =
    options
      .filter((p) => p.name.toLowerCase().includes(filter))
      .map(
        (p) =>
          '<button class="' +
          (p.hand ? 'requested' : '') +
          '" data-name="' +
          safe(p.name) +
          '"><span class="avatar">' +
          safe(initials(p.name)) +
          '</span>' +
          safe(p.name) +
          '<span class="note">' +
          (p.hand ? 'Pide turno' : p.host ? 'Moderador' : '') +
          '</span></button>',
      )
      .join('') || '<p>Sin coincidencias</p>'
}
function choose() {
  openDialog(
    'Dar la palabra',
    '<p>Elige a alguien de la sala o escribe el alias de un invitado externo.</p><form id="add"><div class="flex"><input id="search" placeholder="Buscar o escribir un alias" aria-label="Nombre" maxlength="24" required autocomplete="off"><button>Dar turno</button></div></form><div id="people"></div>',
  )
  peopleList()
  $('search').focus()
  $('search').oninput = peopleList
  $('people').onclick = (e) => {
    const b = e.target.closest('[data-name]')
    if (b) speak(b.dataset.name)
  }
  $('add').onsubmit = (e) => {
    e.preventDefault()
    const name = $('search').value.trim()
    if (name) speak(name)
  }
}
$('choose').onclick = $('currentSpeaker').onclick = () => {
  if (!isGuest) choose()
}
$('random').onclick = () => {
  const guests = roster.filter((p) => !p.host && p.name !== state?.speaker)
  const queue = guests.filter((p) => p.hand)
  const pool = queue.length ? queue : guests
  if (!pool.length) return notice('Todavía no hay otros participantes con alias.')
  speak(pool[Math.floor(Math.random() * pool.length)].name)
}
$('play').onclick = () => command('timer')
$('reset').onclick = () => {
  openDialog(
    'Reiniciar encuentro',
    '<p>Esto pondrá a cero los tiempos, turnos, preguntas, votos y clasificación de toda la sala. Los nombres de los modelos se conservarán.</p><button id="confirm" class="primary">Reiniciar para todos</button>',
  )
  $('confirm').onclick = () => {
    command('reset')
    $('modal').close()
  }
}
$('cursorToggle').onclick = () => {
  showCursors = !showCursors
  $('cursorToggle').setAttribute('aria-pressed', String(showCursors))
  $('cursorToggle').classList.toggle('off', !showCursors)
  $('pointers').hidden = !showCursors
  $('pointers').replaceChildren()
}
$('stage').onpointermove = (e) => {
  if (!showCursors || cleanScreen || (!alias && isGuest) || Date.now() - lastMove < 115) return
  lastMove = Date.now()
  const rect = $('stage').getBoundingClientRect()
  send({
    type: 'cursor',
    x: (e.clientX - rect.left) / rect.width,
    y: (e.clientY - rect.top) / rect.height,
  })
}
function present() {
  document.body.classList.toggle('audience')
  if (document.body.classList.contains('audience'))
    document.documentElement.requestFullscreen?.().catch(() => {})
  else if (document.fullscreenElement) document.exitFullscreen()
}
$('window').onclick = () => window.open('/#screen', '_blank', 'noopener')
$('present').onclick = $('back').onclick = present
document.onfullscreenchange = () => {
  if (!document.fullscreenElement && !cleanScreen) document.body.classList.remove('audience')
}
document.onkeydown = (e) => {
  if (
    cleanScreen ||
    !state ||
    $('modal').open ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) ||
    e.altKey ||
    e.metaKey ||
    e.ctrlKey
  )
    return
  const q = state.questions[state.index]
  const actions = {
    ArrowLeft: () => go(state.index - 1),
    ArrowRight: () => go(state.index + 1),
    ArrowDown: () => ask(q + 1),
    ArrowUp: () => ask(q - 1),
    f: present,
    F: present,
    Escape: () => {
      if (document.body.classList.contains('audience')) present()
    },
  }
  if (actions[e.key]) {
    e.preventDefault()
    actions[e.key]()
  }
}
$('login').onclick = () => {
  openDialog(
    'Acceso de moderación',
    '<form id="auth"><label for="key">Clave privada del encuentro</label><input required autocomplete="current-password" id="key" type="password"><button class="primary">Abrir sala de control</button></form>',
  )
  $('key').focus()
  $('auth').onsubmit = (e) => {
    e.preventDefault()
    hostKey = $('key').value
    $('key').value = ''
    $('modal').close()
    connect()
  }
}
function receive(packet) {
  switch (packet.type) {
    case 'welcome':
      ready = true
      retry = 0
      isGuest = !packet.host
      document.body.classList.toggle('guest', isGuest)
      $('mode').textContent = isGuest ? 'Encuentro 2026' : 'Sala de control'
      $('currentSpeaker').disabled = isGuest
      if (isGuest && alias && !cleanScreen) send({ type: 'profile', name: alias })
      break
    case 'state': {
      const update = state?.revision !== packet.state.revision || !$('network').hidden
      offset = packet.now - Date.now()
      state = packet.state
      tally = packet.tally
      mine = packet.mine
      $('network').hidden = true
      if (update) render()
      else renderVotes()
      break
    }
    case 'presence': {
      roster = packet.roster || []
      hand = packet.hand
      const count = packet.count + ' en la sala'
      $('online').textContent = count
      const hands = roster.filter((p) => p.hand).length
      $('presence').textContent =
        count + ' · ' + hands + (hands === 1 ? ' pide turno' : ' piden turno')
      $('raise').textContent = hand ? 'Bajar la mano' : 'Levantar la mano'
      $('raise').classList.toggle('primary', hand)
      peopleList()
      break
    }
    case 'profile':
      alias = packet.name
      $('profile').textContent = 'Cambiar alias'
      $('profile').classList.remove('primary')
      $('visitorNote').textContent = 'Estás participando como ' + alias + '.'
      $('raise').hidden = false
      break
    case 'cursor':
      if (showCursors)
        pointer(
          packet.tag,
          packet.name,
          packet.x,
          packet.y,
          pointerColors[parseInt(packet.tag.slice(0, 2), 16) % pointerColors.length],
        )
      break
    case 'error':
      notice(packet.text)
      break
  }
}
function connect() {
  ready = false
  if (socket) {
    socket.onclose = null
    socket.onmessage = null
    socket.close()
  }
  $('network').hidden = false
  const client = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/live',
  ))
  client.onopen = () => {
    if (socket !== client) return
    lastSeen = Date.now()
    client.send(JSON.stringify({ type: 'join', id, key: hostKey, screen: cleanScreen }))
  }
  client.onmessage = (event) => {
    lastSeen = Date.now()
    if (event.data !== 'pong') receive(JSON.parse(event.data))
  }
  client.onclose = (event) => {
    ready = false
    if (event.code === 4003) {
      hostKey = ''
      notice('Clave incorrecta o sin configurar.')
    }
    $('network').textContent = 'Reconectando a la sala…'
    $('network').hidden = false
    setTimeout(
      () => {
        if (client === socket) connect()
      },
      Math.min(12000, 500 * 2 ** retry++),
    )
  }
}
setInterval(() => {
  if (socket.readyState !== WebSocket.OPEN) return
  if (Date.now() - lastSeen > 55000) connect()
  else socket.send('ping')
}, 20000)
setInterval(tick, 400)
connect()
$('logout').onclick = () => {
  hostKey = ''
  isGuest = true
  document.body.classList.add('guest')
  roster = []
  connect()
}
