// Мой склад: остатки, карточка продукта, приход, списание, пересчёт.
import { useState } from 'react'
import { PRODUCT_CATS, WRITEOFF_REASONS, addRequest, getProduct, getProducts, receive, saveInventory, setMinimum, stepOf, suggestQty, writeOff } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { back, swap, useRoute } from '../app/router.js'
import { useData, useNow } from '../hooks/useData.js'
import { isoDate, whenText } from '../lib/time.js'
import { num, plural, qty, round1, rub, rubShort } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Bars, AxisLabels, Level } from '../components/charts.jsx'
import { Chips, SearchField, Segmented, Stepper } from '../components/controls.jsx'
import { Badge, Big, Card, Empty, Kv, Row, Sec, Section } from '../components/ui.jsx'
import { BuyBody, useBuyPrimary } from './Buy.jsx'
import { StopBody, StopSheet } from './Stops.jsx'

export const lastsText = (p) => (p.zero ? 'закончилось' : p.lasts < 1 ? 'хватит меньше чем на день' : `хватит на ${plural(p.lasts, 'день', 'дня', 'дней')}`)

export default function Stock() {
  const { open } = useApp()
  const { parts } = useRoute()
  const tab = parts[1] || 'rest'
  const products = useData(getProducts) || []
  const buyPrimary = useBuyPrimary()
  const primary = {
    rest: { icon: 'plus', text: 'Приход товара', onClick: () => open(<PickSheet mode="in" products={products} />) },
    buy: buyPrimary,
    stop: { icon: 'stop', text: 'Поставить на стоп', onClick: () => open(<StopSheet />) },
  }[tab]
  const sub = { rest: `${plural(products.length, 'продукт', 'продукта', 'продуктов')} в кафе`, buy: 'заявки поваров в одном списке', stop: 'официанты видят сразу' }[tab]
  return (
    <Screen title="Мой склад" sub={sub} primary={primary}>
      <Segmented value={tab} onChange={(v) => swap(v === 'rest' ? '/stock' : `/stock/${v}`)} items={[['rest', 'Остатки'], ['buy', 'Закупка'], ['stop', 'Стоп-лист']]} />
      {tab === 'rest' && <Rest products={products} />}
      {tab === 'buy' && <BuyBody />}
      {tab === 'stop' && <StopBody history />}
    </Screen>
  )
}

function Rest({ products }) {
  const { open, nav } = useApp()
  const [cat, setCat] = useState('Все')
  const [q, setQ] = useState('')
  const low = products.filter((p) => p.low)
  const soon = products.filter((p) => p.soon)
  const text = q.trim().toLowerCase()
  const list = products.filter((p) => (cat === 'Все' || (cat === 'Мало' ? p.low : cat === 'Срок' ? p.soon : p.cat === cat)) && (!text || p.name.toLowerCase().includes(text)))
  const groups = PRODUCT_CATS.map((c) => [c, list.filter((p) => p.cat === c)]).filter((g) => g[1].length)
  return (
    <>
      <div className="tri">
        <div className="st"><span className="k">На сумму</span><span className="v">{rubShort(products.reduce((s, p) => s + p.q * p.price, 0))}</span><span className="s">по закупке</span></div>
        <button type="button" className="st tap" onClick={() => setCat('Мало')}><span className="k">Мало</span><span className="v">{low.length}</span><span className="s">ниже минимума</span></button>
        <button type="button" className="st tap" onClick={() => setCat('Срок')}><span className="k">Срок</span><span className="v">{soon.length}</span><span className="s">до 2 дней</span></button>
      </div>
      <div className="duo2">
        <Sec icon="minusc" onClick={() => open(<PickSheet mode="out" products={products} />)}>Списать</Sec>
        <Sec icon="redo" onClick={() => nav('/count')}>Пересчёт</Sec>
      </div>
      <SearchField value={q} onChange={setQ} placeholder="Найти продукт" />
      <Chips scroll value={cat} onChange={setCat} items={['Все', 'Мало', 'Срок', ...PRODUCT_CATS]} />
      {groups.map(([c, rows]) => (
        <div className="stack" key={c}>
          <Section title={c} count={rows.length} />
          <Card>{rows.map((p) => <ProductRow key={p.id} p={p} onClick={() => nav(`/product/${p.id}`)} />)}</Card>
        </div>
      ))}
      {!groups.length && <Empty icon={text ? 'search' : 'okc'} title={text ? 'Ничего не нашли' : 'Всего хватает'}>{text ? 'Попробуйте другое слово' : 'Здесь пусто, и это хорошо'}</Empty>}
    </>
  )
}

const ProductRow = ({ p, onClick }) => (
  <button type="button" className="prow" onClick={onClick}>
    <span className="t">{p.name}</span>
    <span className="q">{qty(p.q, p.unit)}</span>
    <Level p={p} />
    <span className="d">
      {p.zero ? <Badge kind="late" icon="alert">Закончилось</Badge> : p.low ? <Badge kind="wait" icon="down">Мало</Badge> : p.soon ? <Badge kind="wait" icon="clock">{plural(p.exp, 'день', 'дня', 'дней')}</Badge> : lastsText(p)}
      {p.ordered && (p.low || p.zero) ? ' в закупке' : ''}
    </span>
    <span className="of">из {qty(p.norm, p.unit)}</span>
  </button>
)

/* ---------- карточка продукта ---------- */

export function Product() {
  const { parts } = useRoute()
  const { open, run, by } = useApp()
  const now = useNow()
  const p = useData(() => getProduct(parts[1]), [parts[1]])
  const [bar, setBar] = useState(6)
  if (!p) return <Screen title="Продукт" />
  const need = suggestQty(p)
  const primary = p.ordered ? { icon: 'check', text: 'Уже в закупке', disabled: true } : { icon: 'cart', text: `Заказать: ${qty(need, p.unit)}`, onClick: () => run(addRequest({ productId: p.id, qty: need, reason: p.zero ? 'Закончилось' : 'Скоро закончится', by }), `В закупке: ${p.name}, ${qty(need, p.unit)}`) }
  return (
    <Screen title={p.name} sub={`${p.cat}, ${p.supplier}`} primary={primary} wide>
      <div className="cols">
        <div className="stack">
          <Card className="pad">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-.035em', lineHeight: 1 }}>{qty(p.q, p.unit)}</span>
              <span className="mut">из {qty(p.norm, p.unit)}</span>
              <span style={{ marginLeft: 'auto' }}>{p.zero ? <Badge kind="late" icon="alert">Закончилось</Badge> : p.low ? <Badge kind="wait" icon="down">Мало</Badge> : <Badge kind="done" icon="okc">Хватает</Badge>}</span>
            </div>
            <Level p={p} thick />
          </Card>
          <div className="duo2">
            <Sec icon="plus" onClick={() => open(<InSheet p={p} />)}>Приход</Sec>
            <Sec icon="minusc" onClick={() => open(<OutSheet p={p} />)}>Списать</Sec>
          </div>
          <Card>
            <Kv k="Хватит">{p.zero ? 'нет в наличии' : p.lasts < 1 ? 'меньше дня' : `на ${plural(p.lasts, 'день', 'дня', 'дней')}`}</Kv>
            <Kv k="Срок годности">{p.zero ? '—' : plural(p.exp, 'день', 'дня', 'дней')}</Kv>
            <Kv k="Цена закупки">{rub(p.price)} / {p.unit}</Kv>
            <Kv k="На сумму">{rub(p.q * p.price)}</Kv>
            <div className="row">
              <span><span className="t" style={{ fontWeight: 400, color: 'var(--ink2)' }}>Минимум</span></span>
              <Stepper small value={qty(p.min, p.unit)} onMinus={() => run(setMinimum(p.id, p.min - stepOf(p)), '')} onPlus={() => run(setMinimum(p.id, p.min + stepOf(p)), '')} />
            </div>
          </Card>
        </div>
        <div className="stack">
          <Section title="Расход за неделю" count={qty(round1(p.week.reduce((s, d) => s + d[1], 0)), p.unit)} />
          <Card className="pad">
            <div className="mut" style={{ fontSize: 15, marginBottom: 10 }}>{p.week[bar][0]}: <b style={{ color: 'var(--ink)' }}>{qty(p.week[bar][1], p.unit)}</b></div>
            <Bars data={p.week} value={bar} onChange={setBar} format={(n) => qty(n, p.unit)} />
            <AxisLabels data={p.week} value={bar} />
          </Card>
          <Section title="Движение" />
          <Card>{p.moves.map((m) => <Row key={m.id} title={m.reason} text={`${whenText(m.at, isoDate(now))}${m.by ? `, ${m.by}` : ''}`} end={<span className={m.q > 0 ? 'up' : ''}>{m.q > 0 ? '+' : '−'}{qty(Math.abs(m.q), p.unit)}</span>} />)}</Card>
        </div>
      </div>
    </Screen>
  )
}

/* ---------- приход и списание ---------- */

export function PickSheet({ mode, products }) {
  const { open } = useApp()
  const [q, setQ] = useState('')
  const text = q.trim().toLowerCase()
  const base = mode === 'in' ? products.filter((p) => p.low) : products.filter((p) => p.soon && p.q > 0)
  const list = text ? products.filter((p) => p.name.toLowerCase().includes(text)) : base
  return (
    <>
      <div className="shh"><div><h2>{mode === 'in' ? 'Что привезли?' : 'Что списать?'}</h2><p>{mode === 'in' ? 'сначала то, чего мало' : 'сначала то, у чего выходит срок'}</p></div></div>
      <SearchField value={q} onChange={setQ} placeholder="Найти продукт" />
      <div className="g2">
        {list.slice(0, 8).map((p) => <button key={p.id} type="button" className="pick" onClick={() => open(mode === 'in' ? <InSheet p={p} /> : <OutSheet p={p} />)}><span>{p.name}<br /><span className="mut" style={{ fontSize: 14, fontWeight: 400 }}>{qty(p.q, p.unit)}</span></span></button>)}
      </div>
      {!list.length && <div className="empty"><span>{text ? 'Ничего не нашли' : 'Воспользуйтесь поиском'}</span></div>}
    </>
  )
}

export function InSheet({ p }) {
  const { run, byName } = useApp()
  const s = stepOf(p)
  const [n, setN] = useState(suggestQty(p))
  return (
    <>
      <div className="shh"><div><h2>Приход</h2><p>{p.name}, {p.supplier}</p></div></div>
      <Stepper value={qty(n, p.unit)} sub={`станет ${qty(round1(p.q + n), p.unit)}`} onMinus={() => setN(Math.max(s, round1(n - s)))} onPlus={() => setN(round1(n + s))} />
      <Big icon="check" onClick={() => run(receive(p.id, n, byName), `Принято: ${p.name}, ${qty(n, p.unit)}`)}>Принять {qty(n, p.unit)}</Big>
    </>
  )
}

export function OutSheet({ p }) {
  const { run, byName } = useApp()
  const s = stepOf(p)
  const [n, setN] = useState(Math.min(p.q, s))
  const [why, setWhy] = useState(WRITEOFF_REASONS[0])
  if (p.q <= 0) return <><h2>{p.name}</h2><div className="empty"><span>Списывать нечего: на складе пусто.</span></div></>
  return (
    <>
      <div className="shh"><div><h2>Списать</h2><p>{p.name}, осталось {qty(p.q, p.unit)}</p></div></div>
      <Stepper value={qty(n, p.unit)} sub={`на ${rub(n * p.price)}`} onMinus={() => setN(Math.max(Math.min(s, p.q), round1(n - s)))} onPlus={() => setN(Math.min(p.q, round1(n + s)))} />
      <h3 className="sect">Почему</h3>
      <Chips items={WRITEOFF_REASONS} value={why} onChange={setWhy} />
      <Big icon="check" onClick={() => run(writeOff(p.id, n, why, byName), `Списано: ${p.name}, ${qty(n, p.unit)}`)}>Списать {qty(n, p.unit)}</Big>
    </>
  )
}

/* ---------- пересчёт ---------- */

export function Count() {
  const { run, byName } = useApp()
  const products = useData(getProducts)
  const [cat, setCat] = useState(PRODUCT_CATS[0])
  const [fact, setFact] = useState({})
  if (!products) return <Screen title="Пересчёт" />
  const val = (p) => (fact[p.id] == null ? p.q : fact[p.id])
  const money = products.reduce((s, p) => s + (val(p) - p.q) * p.price, 0)
  const n = products.filter((p) => val(p) !== p.q).length
  const save = async () => { await run(saveInventory(fact, byName), n ? 'Пересчёт сохранён' : 'Всё сошлось'); back('/stock') }
  return (
    <Screen title="Пересчёт" sub="сколько на самом деле" primary={{ icon: 'check', text: n ? `Сохранить: ${plural(n, 'расхождение', 'расхождения', 'расхождений')}` : 'Всё сошлось', onClick: save }}>
      <Chips scroll value={cat} onChange={setCat} items={PRODUCT_CATS} />
      <Card>{products.filter((p) => p.cat === cat).map((p) => {
        const d = round1(val(p) - p.q)
        const s = stepOf(p)
        return (
          <div className="row" key={p.id}>
            <span style={{ minWidth: 0 }}><span className="t">{p.name}</span><span className="d">по учёту {qty(p.q, p.unit)}{d !== 0 && <>. <b className={d < 0 ? 'dn' : 'up'}>{d > 0 ? '+' : '−'}{num(Math.abs(d))}</b></>}</span></span>
            <Stepper small value={num(val(p))} onMinus={() => setFact({ ...fact, [p.id]: Math.max(0, round1(val(p) - s)) })} onPlus={() => setFact({ ...fact, [p.id]: round1(val(p) + s) })} />
          </div>
        )
      })}</Card>
      <Card><Kv total k={money < 0 ? 'Недостача' : money > 0 ? 'Излишек' : 'Расхождений нет'}>{rub(Math.abs(money))}</Kv></Card>
    </Screen>
  )
}
