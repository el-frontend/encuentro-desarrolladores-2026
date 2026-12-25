import { useState } from 'react'
import { grades } from '../../src/agenda'
import { roundContent } from '../../src/state'
import { Breakdown } from './quick'

const levels = grades.slice(0, -1)
const sum = (counts) => counts.reduce((total, count) => total + count, 0)

export function VisitorResults({ room: { state, visitorResults } }) {
  const [listId, setListId] = useState(state.activeTierId)
  const list = state.tierLists.find(({ id }) => id === listId) ?? state.tierLists[0]
  const tally = visitorResults?.tiers[list.id]
  const quick = visitorResults?.quick
  return (
    <div className="visitorResults">
      <section aria-labelledby="visitorTierTitle">
        <h4 id="visitorTierTitle">Tier List</h4>
        {state.tierLists.length > 1 && (
          <>
            <label htmlFor="visitorTierList">Lista</label>
            <select id="visitorTierList" value={list.id} onChange={(e) => setListId(e.target.value)}>
              {state.tierLists.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
          </>
        )}
        {tally?.some((counts) => sum(counts) > 0) ? (
          <table>
            <caption>{list.title}</caption>
            <thead>
              <tr>
                <th scope="col">Modelo</th>
                {levels.map((level) => <th scope="col" key={level}>{level}</th>)}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {list.models.map((model, index) => (
                <tr key={model}>
                  <th scope="row">{model}</th>
                  {tally[index].map((count, rank) => <td key={rank}>{count}</td>)}
                  <td>{sum(tally[index])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>Aún no hay votos de visitantes en esta lista.</p>}
      </section>
      <section aria-labelledby="visitorQuickTitle">
        <h4 id="visitorQuickTitle">Preguntas rápidas</h4>
        {quick ? roundContent(state).map(({ title, options }, index) => (
          <details key={index}>
            <summary className="review">
              <span>{title}</span>
              <b>{sum(quick[index])}</b>
            </summary>
            <Breakdown options={options} counts={quick[index]} />
          </details>
        )) : <p>El recuento aparece al terminar la ronda.</p>}
      </section>
    </div>
  )
}
