// «Продать срочно»: руководитель ставит блюдо и срок, повара и официанты видят сразу.
import { useState } from 'react'
import { DISH_CATS, addSell, getDishes, getSellIdeas, getSells, removeSell } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { isBoss } from '../app/roles.js'
import { useData, useNow } from '../hooks/useData.js'
import { addDays, dm, isoDate } from '../lib/time.js'
import Screen from '../components/Screen.jsx'
import { Chips, SearchField } from '../components/controls.jsx'
import { Big, Card, Empty, Icon, Note, Row, Sec, Section } from '../components/ui.jsx'

const untilText = (until, today) => (until.slice(0, 10) === today ? `до ${until.slice(11)}` : until.slice(0, 10) === addDays(today, 1) ? `до завтра, ${until.slice(11)}` : `до ${dm(until)}, ${until.slice(11)}`)

/** Карточка для стоп-листа и смены: что продать в первую очередь */
export function SellCard() {
  const { nav } = useApp()
  const now = useNow()
  const list = useData(getSells) || []
  if (!list.length) return null
  return (
    <Card className="sellc">
      <Row icon="flag" kind="wait" title="Продать срочно" text="предлагайте гостям в первую очередь" onClick={() => nav('/sell')} />
      {list.map((s) => <Row key={s.id} title={s.name} text={s.note || null} end={untilText(s.until, isoDate(now))} />)}
    </Card>
  )
}

export default function Sells() {
  const { role, run, open } = useApp()
  const now = useNow()
  const list = useData(getSells)
  const boss = isBoss(role)
  if (!list) return <Screen title="Продать срочно" />
  const today = isoDate(now)
  return (
    <Screen title="Продать срочно" sub={boss ? 'повара и официанты видят сразу' : 'предлагайте гостям в первую очередь'} primary={boss ? { icon: 'plus', text: 'Добавить блюдо', onClick: () => open(<SellSheet />) } : null}>
      {list.length ? (
        <Card>{list.map((s) => (
          <div className="row" key={s.id}>
            <span style={{ minWidth: 0 }}><span className="t">{s.name}</span><span className="d">{untilText(s.until, today)}{s.note ? `. ${s.note}` : ''}</span></span>
            {boss && <Sec className="sm" onClick={() => run(removeSell(s.id), `${s.name}: убрали из списка`)}>Убрать</Sec>}
          </div>
        ))}</Card>
      ) : <Empty icon="flag" title="Список пуст">{boss ? 'Добавьте блюдо, которое нужно продать первым.' : 'Срочно продавать ничего не нужно.'}</Empty>}
      {!boss && list.length > 0 && <Note>Рассказывайте гостям об этих блюдах первыми. Срок указан справа.</Note>}
    </Screen>
  )
}

function SellSheet() {
  const { run, byName } = useApp()
  const now = useNow()
  const today = isoDate(now)
  const dishes = useData(getDishes) || []
  const ideas = useData(getSellIdeas) || []
  const [dish, setDish] = useState(null)
  const [cat, setCat] = useState(DISH_CATS[0])
  const [q, setQ] = useState('')
  const terms = [[`${today}T18:00`, 'до 18:00'], [`${today}T22:00`, 'до конца дня'], [`${addDays(today, 1)}T15:00`, 'до завтра'], [`${addDays(today, 2)}T22:00`, '2 дня']]
  const [until, setUntil] = useState(terms[1][0])
  const [note, setNote] = useState('')
  if (!dish) {
    const t = q.trim().toLowerCase()
    const found = dishes.filter((d) => (t ? d.name.toLowerCase().includes(t) : d.cat === cat))
    return (
      <>
        <h2>Какое блюдо продать?</h2>
        {ideas.length > 0 && !t && (
          <>
            <h3 className="sect">Подсказка: скоро выходит срок</h3>
            {ideas.map((x) => <Sec key={x.dishId} className="between" onClick={() => setDish(dishes.find((d) => d.id === x.dishId))}><span>{x.name}</span><span className="mut" style={{ fontWeight: 500 }}>{x.why}</span></Sec>)}
          </>
        )}
        <SearchField value={q} onChange={setQ} placeholder="Найти блюдо" />
        {!t && <Chips scroll items={DISH_CATS} value={cat} onChange={setCat} />}
        {found.map((d) => <Sec key={d.id} className="between" onClick={() => setDish(d)}><span>{d.name}</span><Icon name="chev" /></Sec>)}
      </>
    )
  }
  return (
    <>
      <div className="shh"><div><h2>{dish.name}</h2><p>до какого времени продать</p></div></div>
      <Chips items={terms} value={until} onChange={setUntil} />
      <div className="chips">{['Предлагать первым', 'Скидка 20% после 20:00', 'Порция к бизнес-ланчу'].map((x) => <button key={x} type="button" className={note === x ? 'on' : ''} onClick={() => setNote(note === x ? '' : x)}>{x}</button>)}</div>
      <Big icon="send" onClick={() => run(addSell({ dishId: dish.id, until, note, by: byName }), `${dish.name}: повара и официанты увидят сразу`)}>Сообщить кухне и залу</Big>
      <Sec onClick={() => setDish(null)}>Другое блюдо</Sec>
    </>
  )
}
