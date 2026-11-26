// Стоп-лист и меню кафе.
import { useState } from 'react'
import { DISH_CATS, STOP_REASONS, addRequest, addStop, getDishes, getProduct, getSells, getStopHistory, getStops, removeStop, suggestQty } from '../data/index.js'
import { SellCard } from './Sell.jsx'
import { useApp } from '../app/AppContext.jsx'
import { useData, useNow } from '../hooks/useData.js'
import { durationText, isoDate, whenText } from '../lib/time.js'
import { plural, qty, rub } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, SearchField } from '../components/controls.jsx'
import { Badge, Big, Card, Empty, Note, Row, Sec, Section } from '../components/ui.jsx'

export function StopBody({ readOnly, history }) {
  const { run } = useApp()
  const now = useNow()
  const stops = useData(getStops)
  const dishes = useData(getDishes) || []
  const hist = useData(() => (history ? getStopHistory() : Promise.resolve([])), [history])
  if (!stops) return null
  return (
    <>
      {stops.length ? (
        <Card>{stops.map((s) => (
          <div className="row" key={s.id}>
            <span style={{ minWidth: 0 }}><span className="t">{s.name}</span><span className="tags"><Badge kind="wait" icon="stop">{s.why}</Badge><span>{whenText(s.from, isoDate(now))}</span></span></span>
            {!readOnly && <Sec className="sm" onClick={() => run(removeStop(s.id), `${s.name}: снова в меню`)}>Вернуть</Sec>}
          </div>
        ))}</Card>
      ) : <Empty title="Всё меню доступно">На стопе ничего нет.</Empty>}
      {readOnly && <Note>Остальные {plural(dishes.length - stops.length, 'блюдо', 'блюда', 'блюд')} можно продавать.</Note>}
      {history && hist && hist.length > 0 && (
        <>
          <Section title="История" count="30 дней" />
          <Card>{hist.map((h) => <Row key={h.dishId} title={h.name} text={`${h.why.toLowerCase()}, всего ${durationText(h.minutes)}`} end={plural(h.count, 'раз', 'раза', 'раз')} />)}</Card>
        </>
      )}
    </>
  )
}

/** Экран повара и официанта */
export default function StopList() {
  const { role, open } = useApp()
  const waiter = role === 'waiter'
  return (
    <Screen title="Стоп-лист" sub={waiter ? 'обновляется сразу' : 'официанты видят сразу'} primary={waiter ? null : { icon: 'stop', text: 'Поставить на стоп', onClick: () => open(<StopSheet />) }}>
      <SellCard />
      <StopBody readOnly={waiter} history={false} />
    </Screen>
  )
}

/** Блюдо → причина → если нет продукта, сразу предложить заявку */
export function StopSheet({ dish: start }) {
  const { run, by, open, close, say } = useApp()
  const dishes = useData(getDishes)
  const [cat, setCat] = useState('Часто')
  const [q, setQ] = useState('')
  const [dish, setDish] = useState(start || null)
  if (!dishes) return null

  if (!dish) {
    const text = q.trim().toLowerCase()
    const free = dishes.filter((d) => !d.stopped)
    const list = text ? free.filter((d) => d.name.toLowerCase().includes(text)) : cat === 'Часто' ? free.slice().sort((a, b) => b.stops - a.stops).slice(0, 6) : free.filter((d) => d.cat === cat)
    return (
      <>
        <h2>Какое блюдо?</h2>
        <SearchField value={q} onChange={setQ} placeholder="Найти блюдо" />
        {!text && <Chips scroll value={cat} onChange={setCat} items={['Часто', ...DISH_CATS]} />}
        {list.map((d) => <Sec key={d.id} onClick={() => setDish(d)}>{d.name}</Sec>)}
        {!list.length && <div className="empty"><span>Ничего не нашли</span></div>}
      </>
    )
  }

  const put = async (why) => {
    if (why !== 'Нет продукта') return run(addStop({ dishId: dish.id, why, by }), `${dish.name}: на стопе`)
    await run(addStop({ dishId: dish.id, why, by }), `${dish.name}: на стопе`, { keepSheet: true })
    const p = await getProduct(dish.productId)
    if (p && !p.ordered) open(<OfferSheet p={p} />)
    else { close(); if (p) say(`${dish.name}: на стопе, продукт уже в закупке`) }
  }
  return (
    <>
      <div className="shh"><div><h2>{dish.name}</h2><p>почему на стоп?</p></div></div>
      {STOP_REASONS.map((w) => <Sec key={w} onClick={() => put(w)}>{w}</Sec>)}
    </>
  )
}

function OfferSheet({ p }) {
  const { run, by, close } = useApp()
  const n = suggestQty(p)
  return (
    <>
      <div className="shh"><div><h2>Заказать: {p.name.toLowerCase()}?</h2><p>осталось {qty(p.q, p.unit)}, обычно берёте {qty(n, p.unit)}</p></div></div>
      <Big icon="cart" onClick={() => run(addRequest({ productId: p.id, qty: n, reason: 'Закончилось', by }), `В закупке: ${p.name}, ${qty(n, p.unit)}`)}>Заказать {qty(n, p.unit)}</Big>
      <Sec onClick={close}>Не сейчас</Sec>
    </>
  )
}

export function Menu() {
  const { open } = useApp()
  const dishes = useData(getDishes) || []
  return (
    <Screen title="Меню кафе" sub={plural(dishes.length, 'блюдо', 'блюда', 'блюд')}>
      {DISH_CATS.map((c) => (
        <div className="stack" key={c}>
          <Section title={c} />
          <Card>{dishes.filter((d) => d.cat === c).map((d) => (
            <Row key={d.id} title={d.name} end={rub(d.price)} noChevron={d.stopped} onClick={d.stopped ? undefined : () => open(<StopSheet dish={d} />)}>
              <span className="tags">{d.stopped ? <Badge kind="wait" icon="stop">На стопе</Badge> : 'доступно'}</span>
            </Row>
          ))}</Card>
        </div>
      ))}
    </Screen>
  )
}
