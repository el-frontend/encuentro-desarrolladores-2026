import { useEffect, useState } from 'react'
import { contentLimits, discussionSlides, quickSlide, slideOrder, slides } from '../../src/agenda'
import { validateContent } from '../../src/state'
import './content-editor.css'

const sections = [
  { id: 'tierLists', label: 'Tier List', heading: 'Modelos de IA' },
  ...slideOrder.filter((id) => id === quickSlide || discussionSlides.includes(id)).map((id) => ({
    id: id === quickSlide ? 'quick' : id,
    label: id === quickSlide ? slides[id][1] : slides[id][0],
    heading: slides[id][1],
  })),
]

export function sectionForSlide(index) {
  if (index === 5) return 'tierLists'
  if (index === quickSlide) return 'quick'
  return discussionSlides.includes(index) ? index : discussionSlides[0]
}

function sectionValue(state, id) {
  if (id === 'tierLists') return state.tierLists
  if (id === 'quick') return state.quickQuestions
  return state.discussion[id]
}

function replace(list, index, value) {
  return list.map((entry, i) => i === index ? value : entry)
}

function remove(list, index) {
  return list.filter((_, i) => i !== index)
}

function move(list, index, offset) {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(index + offset, 0, item)
  return next
}

function RowActions({ index, values, minimum, label, onChange }) {
  return (
    <div className="editorRowActions">
      <button type="button" className="ghost" aria-label={'Subir ' + label}
        disabled={index === 0} onClick={() => onChange(move(values, index, -1))}>↑</button>
      <button type="button" className="ghost" aria-label={'Bajar ' + label}
        disabled={index === values.length - 1} onClick={() => onChange(move(values, index, 1))}>↓</button>
      <button type="button" className="ghost" aria-label={'Quitar ' + label}
        disabled={values.length <= minimum} onClick={() => onChange(remove(values, index))}>Quitar</button>
    </div>
  )
}

function TextFields({ values, onChange, models }) {
  const label = models ? 'Modelo' : 'Pregunta'
  const limit = models ? contentLimits.models : contentLimits.questions
  const maxLength = models ? contentLimits.modelLength : contentLimits.questionLength
  const Field = models ? 'input' : 'textarea'
  return (
    <>
      {values.map((value, i) => (
        <div className="editorRow" key={i}>
          <div className="editorField">
            <label htmlFor={'editor-entry-' + i}>{label} {i + 1}</label>
            <Field
              id={'editor-entry-' + i}
              required
              maxLength={maxLength}
              value={value}
              rows={models ? undefined : 2}
              onChange={(event) => onChange(replace(values, i, event.target.value))}
            />
          </div>
          <RowActions index={i} values={values} minimum={models ? 1 : 0}
            label={label.toLowerCase() + ' ' + (i + 1)} onChange={onChange} />
        </div>
      ))}
      <button type="button" className="ghost editorAdd" disabled={values.length >= limit}
        onClick={() => onChange([...values, ''])}>
        {models ? 'Agregar modelo' : 'Agregar pregunta'}
      </button>
    </>
  )
}

function TierListFields({ values, onChange, activeId }) {
  const [selected, setSelected] = useState(activeId)
  const index = Math.max(0, values.findIndex(({ id }) => id === selected))
  const list = values[index]
  function edit(fields) {
    onChange(replace(values, index, { ...list, ...fields }))
  }
  function add() {
    const id = crypto.randomUUID()
    const title = 'Tier List ' + (values.length + 1)
    onChange([...values, { id, title, description: '', models: [''] }])
    setSelected(id)
  }
  return (
    <>
      <div className="editorRow">
        <div className="editorField">
          <label htmlFor="editor-tier-list">Lista para editar</label>
          <select id="editor-tier-list" value={list.id} onChange={(event) => setSelected(event.target.value)}>
            {values.map(({ id, title }, i) => (
              <option key={id} value={id}>{title.trim() || 'Tier List ' + (i + 1)}</option>
            ))}
          </select>
        </div>
        <button type="button" className="ghost" onClick={add} disabled={values.length >= contentLimits.tierLists}>
          Agregar Tier List
        </button>
      </div>
      <div className="editorField">
        <label htmlFor="editor-tier-title">Título de la Tier List</label>
        <input id="editor-tier-title" required maxLength={contentLimits.tierTitleLength}
          value={list.title} onChange={(event) => edit({ title: event.target.value })} />
      </div>
      <div className="editorField">
        <label htmlFor="editor-tier-description">Descripción</label>
        <textarea id="editor-tier-description" rows={2} maxLength={contentLimits.tierDescriptionLength}
          value={list.description} onChange={(event) => edit({ description: event.target.value })} />
      </div>
      <TextFields values={list.models} onChange={(models) => edit({ models })} models />
    </>
  )
}

function QuickFields({ values, onChange }) {
  return (
    <>
      {values.map(({ title, options }, i) => (
        <section className="editorQuick" key={i}>
          <div className="editorRow">
            <div className="editorField">
              <label htmlFor={'editor-quick-' + i}>Pregunta {i + 1}</label>
              <textarea id={'editor-quick-' + i} required rows={2} maxLength={contentLimits.quickTitleLength}
                value={title} onChange={(event) => onChange(replace(values, i, { title: event.target.value, options }))} />
            </div>
            <RowActions index={i} values={values} minimum={1}
              label={'pregunta ' + (i + 1)} onChange={onChange} />
          </div>
          <div className="editorOptions">
            {options.map((option, j) => (
              <div className="editorOption" key={j}>
                <label>
                  Opción {String.fromCharCode(65 + j)}
                  <input required maxLength={contentLimits.optionLength} value={option}
                    onChange={(event) => onChange(replace(values, i, { title, options: replace(options, j, event.target.value) }))} />
                </label>
                <button type="button" className="ghost" disabled={options.length <= 2}
                  aria-label={`Quitar opción ${j + 1} de la pregunta ${i + 1}`}
                  onClick={() => onChange(replace(values, i, { title, options: remove(options, j) }))}>
                  Quitar
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="ghost editorAdd" disabled={options.length >= contentLimits.options}
            onClick={() => onChange(replace(values, i, { title, options: [...options, ''] }))}>
            Agregar opción
          </button>
        </section>
      ))}
      <button type="button" className="ghost editorAdd" disabled={values.length >= contentLimits.quick}
        onClick={() => onChange([...values, { title: '', options: ['', ''] }])}>
        Agregar pregunta
      </button>
    </>
  )
}

export function ContentEditor({ room, initialSection = 'tierLists', back }) {
  const { state, status, contentResult, send } = room
  const [section, select] = useState(initialSection)
  const [drafts, setDrafts] = useState({})
  const [pending, setPending] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const saved = sectionValue(state, section)
  const savedText = JSON.stringify(saved)
  const draft = drafts[section]
  const value = draft?.value ?? saved
  const dirty = JSON.stringify(value) !== savedText
  const conflict = dirty && draft.base !== savedText
  const anyDirty = sections.some(({ id }) => drafts[id] &&
    JSON.stringify(drafts[id].value) !== JSON.stringify(sectionValue(state, id)))

  useEffect(() => {
    if (!pending) return
    if (contentResult?.id === pending.id) {
      if (!contentResult.error) setDrafts((current) => {
        const next = { ...current }
        delete next[pending.section]
        return next
      })
      setFeedback(contentResult.error
        ? { error: true, text: contentResult.error }
        : { text: 'Cambios guardados.' })
      setPending(null)
    } else if (status) {
      setPending(null)
      setFeedback({ error: true, text: 'Se interrumpió la conexión. Revisa los cambios al reconectar.' })
    }
  }, [contentResult, pending, status])

  useEffect(() => {
    if (!anyDirty) return
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [anyDirty])

  function change(value) {
    setDrafts((current) => ({
      ...current,
      [section]: { value, base: dirty ? draft.base : savedText },
    }))
    setFeedback(null)
  }

  function discard() {
    change(saved)
  }

  function choose(id) {
    select(id)
    setFeedback(null)
  }

  function save(event) {
    event.preventDefault()
    if (pending || conflict || status || !dirty) return
    const normalized = validateContent(section, value)
    if (!normalized) return setFeedback({ error: true, text: 'Revisa los campos y elimina los nombres u opciones duplicados.' })
    const id = crypto.randomUUID()
    if (!send('content', { id, section, value: normalized, contentRevision: state.contentRevision }))
      return setFeedback({ error: true, text: 'Espera a recuperar la conexión con la sala.' })
    setFeedback(null)
    setPending({ id, section })
  }

  function leave() {
    if (!anyDirty || window.confirm('¿Salir del editor y descartar los cambios sin guardar?')) back()
  }

  return (
    <>
      <header className="contentHeader">
        <div className="brand">ElFrontend</div>
        <button className="ghost" onClick={leave} disabled={!!pending}>Volver a la sala</button>
      </header>
      <main className="contentEditor">
        <h1>Gestionar contenido</h1>
        <div className="editorLayout">
          <nav className="editorSections" aria-label="Secciones del encuentro">
            {sections.map(({ id, label }) => (
              <button type="button" key={id} disabled={!!pending}
                aria-current={id === section ? 'true' : undefined} onClick={() => choose(id)}>
                {label}
                {drafts[id] && JSON.stringify(drafts[id].value) !== JSON.stringify(sectionValue(state, id)) &&
                  <span aria-label="Cambios sin guardar" className="editorDirty" />}
              </button>
            ))}
          </nav>
          <div className="editorSelect">
            <label htmlFor="editor-section">Sección</label>
            <select id="editor-section" value={section} disabled={!!pending} onChange={(event) => {
              const id = sections.find(({ id }) => String(id) === event.target.value).id
              choose(id)
            }}>
              {sections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <form className="editorForm" onSubmit={save}>
            <h2>{sections.find(({ id }) => id === section).heading}</h2>
            {section === 'tierLists' && (
              <p className="editorHint">
                Hasta {contentLimits.models} modelos por lista. Cada lista mantiene sus propios votos y niveles.
              </p>
            )}
            {section === 'quick' && room.round && (
              <p className="editorHint">Los cambios se aplicarán en la próxima ronda.</p>
            )}
            <fieldset disabled={!!pending} className="editorFields">
              <legend className="editorHidden">{section === 'tierLists' ? 'Editar Tier Lists' : 'Editar preguntas'}</legend>
              {section === 'tierLists' ? (
                <TierListFields values={value} onChange={change} activeId={state.activeTierId} />
              ) : section === 'quick' ? (
                <QuickFields values={value} onChange={change} />
              ) : (
                <TextFields values={value} onChange={change} />
              )}
            </fieldset>
            <div className="editorFooter" data-dirty={dirty}>
              {status && <p role="status">{status}</p>}
              {conflict && <p role="alert">Esta sección cambió en otra sesión. Usa «Descartar» para cargar la versión actual.</p>}
              {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
              <div className="flex">
                <button type="submit" className="primary" disabled={!dirty || conflict || !!pending || !!status}>
                  {pending ? 'Guardando…' : 'Guardar cambios'}
                </button>
                {dirty && <button type="button" className="ghost" disabled={!!pending} onClick={discard}>Descartar</button>}
              </div>
            </div>
          </form>
        </div>
      </main>
    </>
  )
}
