// Банкеты: на сегодня, неделю, месяц и год.
import { useState } from 'react'
import { DISH_CATS, deleteBanquet, getBanquet, getBanquets, getDishes, saveBanquet } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { isBoss } from '../app/roles.js'
import { back, useRoute } from '../app/router.js'
import { useData, useNow } from '../hooks/useData.js'
import { addDays, dayMonth, daysBetween, fromMin, isoDate, toMin, wdShort } from '../lib/time.js'
import { plural, rub, rubShort } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, SearchField, Segmented, Stepper, TextField } from '../components/controls.jsx'
import { Badge, Card, Empty, Icon, Kv, Note, Row, Sec, Section } from '../components/ui.jsx'

const when = (b, today) => {
  const d = daysBetween(today, b.date)
  return d === 0 ? 'сегодня' : d === 1 ? 'завтра' : `${wdShort(b.date)}, ${dayMonth(b.date)}`
}
const StatusB = ({ b }) => (b.status === 'wait' ? <Badge kind="wait" icon="clock">ждём предоплату</Badge> : b.prepay ? <Badge kind="done" icon="okc">предоплата {rub(b.prepay)}</Badge> : null)

export default function Banquets() {
  const { nav } = useApp()
  const now = useNow()
  const today = isoDate(now)
  const [period, setPeriod] = useState('week')
  const list = useData(() => getBanquets(period), [period])
  return (
    <Screen title="Банкеты" primary={{ icon: 'plus', text: 'Новый банкет', onClick: () => nav('/banquet-edit/new') }}>
      <Segmented value={period} onChange={setPeriod} items={[['today', 'Сегодня'], ['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']]} />
      {list && list.length > 0 && (
        <div className="tri">
          <div className="st"><span className="k">Банкетов</span><span className="v">{list.length}</span></div>
          <div className="st"><span className="k">Гостей</span><span className="v">{list.reduce((s, b) => s + b.guests, 0)}</span></div>
          <div className="st"><span className="k">На сумму</span><span className="v">{rubShort(list.reduce((s, b) => s + b.sum, 0))}</span></div>
        </div>
      )}
      {list && list.map((b) => (
        <button key={b.id} type="button" className="card bq tap" onClick={() => nav(`/banquet/${b.id}`)}>
          <span className="bqd"><b>{Number(b.date.slice(8))}</b><small>{daysBetween(today, b.date) === 0 ? 'сегодня' : wdShort(b.date)}</small></span>
          <span style={{ minWidth: 0 }}>
            <span className="t">{b.title}</span>
            <span className="d">{b.time} · {plural(b.guests, 'гость', 'гостя', 'гостей')} · {rub(b.sum)}</span>
            <span className="tags"><StatusB b={b} /></span>
          </span>
          <Icon name="chev" className="chv" />
        </button>
      ))}
      {list && !list.length && <Empty icon="cal" title="Банкетов нет">Нажмите «Новый банкет», чтобы записать заказ.</Empty>}
    </Screen>
  )
}

export function Banquet() {
  const { parts } = useRoute()
  const { role, nav } = useApp()
  const now = useNow()
  const b = useData(() => getBanquet(parts[1]), [parts[1]])
  if (!b) return <Screen title="Банкет" />
  const boss = isBoss(role)
  return (
    <Screen title={b.title} sub={`${when(b, isoDate(now))}, ${b.time}`} primary={boss ? { icon: 'edit', text: 'Изменить', onClick: () => nav(`/banquet-edit/${b.id}`) } : null}>
      <div className="hero">
        <span className="k">{when(b, isoDate(now))}, {dayMonth(b.date)}</span>
        <span className="v">{b.time}</span>
        <span className="cap"><span className="chip"><Icon name="users" />{plural(b.guests, 'гость', 'гостя', 'гостей')}</span><span>{plural(b.portions, 'порция', 'порции', 'порций')}</span></span>
      </div>
      <Section title="Блюда" count={rub(b.sum)} />
      <Card>{b.items.map((i) => <Row key={i.dishId} title={i.name} text={boss ? `${rub(i.price)} × ${i.qty}` : null} end={`${i.qty} шт`} />)}</Card>
      {b.note && <Note icon="info">{b.note}</Note>}
      {boss && (
        <Card>
          <Kv k="Контакт">{b.contact || '—'}</Kv>
          <Kv k="Предоплата">{b.prepay ? rub(b.prepay) : 'нет'}</Kv>
          <Kv total k="Остаток к оплате">{rub(Math.max(0, b.sum - (b.prepay || 0)))}</Kv>
        </Card>
      )}
    </Screen>
  )
}

export function BanquetEdit() {
  const { parts } = useRoute()
  const now = useNow()
  const found = useData(() => (parts[1] === 'new' ? Promise.resolve(null) : getBanquet(parts[1])), [parts[1]])
  if (parts[1] !== 'new' && !found) return <Screen title="Банкет" />
  const today = isoDate(now)
  const blank = { id: null, title: '', date: addDays(today, 1), time: '19:00', guests: 20, items: [], prepay: 0, contact: '', note: '', status: 'wait' }
  return <BanquetForm key={parts[1]} source={found ? { ...found, items: found.items.map(({ dishId, qty }) => ({ dishId, qty })) } : blank} />
}

function BanquetForm({ source }) {
  const { run, open, close } = useApp()
  const now = useNow()
  const today = isoDate(now)
  const dishes = useData(getDishes) || []
  const [b, setB] = useState(source)
  const set = (patch) => setB((x) => ({ ...x, ...patch }))
  const days = [[today, 'Сегодня'], [addDays(today, 1), 'Завтра'], ...[2, 3, 4, 5, 6].map((n) => [addDays(today, n), `${wdShort(addDays(today, n))}, ${addDays(today, n).slice(8)}`])]
  const shiftDate = (n) => set({ date: addDays(b.date, n) })
  const qty = (dishId, d) => set({ items: b.items.map((i) => (i.dishId === dishId ? { ...i, qty: Math.max(0, i.qty + d) } : i)).filter((i) => i.qty > 0) })
  const total = b.items.reduce((s, i) => s + (dishes.find((d) => d.id === i.dishId)?.price || 0) * i.qty, 0)
  const save = async () => {
    const res = await run(saveBanquet({ ...b, title: b.title.trim() || 'Банкет', status: b.prepay ? 'ok' : 'wait' }), 'Банкет сохранён')
    back('/banquets')
    return res
  }
  return (
    <Screen title={source.id ? 'Изменить банкет' : 'Новый банкет'} primary={{ icon: 'check', text: `Сохранить${total ? `: ${rub(total)}` : ''}`, onClick: save, disabled: !b.items.length }}>
      <TextField value={b.title} onChange={(title) => set({ title })} placeholder="Повод и имя: день рождения, Ирина" />
      <Section title="Когда" count={`${wdShort(b.date)}, ${dayMonth(b.date)}`} />
      <Chips scroll items={days} value={b.date} onChange={(date) => set({ date })} />
      <div className="duo2"><Sec icon="left" onClick={() => shiftDate(-7)}>На неделю раньше</Sec><Sec icon="chev" onClick={() => shiftDate(7)}>На неделю позже</Sec></div>
      <Card>
        <div className="row"><span className="t">Время</span><Stepper small value={b.time} onMinus={() => set({ time: fromMin(Math.max(8 * 60, toMin(b.time) - 30)) })} onPlus={() => set({ time: fromMin(Math.min(23 * 60, toMin(b.time) + 30)) })} /></div>
        <div className="row"><span className="t">Гостей</span><Stepper small value={b.guests} onMinus={() => set({ guests: Math.max(1, b.guests - 1) })} onPlus={() => set({ guests: b.guests + 1 })} /></div>
        <div className="row"><span className="t">Предоплата</span><Stepper small value={b.prepay ? `${b.prepay / 1000} тыс` : 'нет'} onMinus={() => set({ prepay: Math.max(0, b.prepay - 5000) })} onPlus={() => set({ prepay: b.prepay + 5000 })} /></div>
      </Card>
      <Section title="Блюда" count={b.items.length ? rub(total) : null} />
      {b.items.length > 0 && (
        <Card>{b.items.map((i) => {
          const d = dishes.find((x) => x.id === i.dishId)
          return <div className="row" key={i.dishId}><span style={{ minWidth: 0 }}><span className="t">{d?.name}</span><span className="d">{rub(d?.price || 0)} за шт</span></span><Stepper small value={i.qty} onMinus={() => qty(i.dishId, -1)} onPlus={() => qty(i.dishId, 1)} /></div>
        })}</Card>
      )}
      <Sec icon="plus" onClick={() => open(<DishPicker taken={b.items.map((i) => i.dishId)} onPick={(d) => { set({ items: [...b.items, { dishId: d.id, qty: b.guests }] }); close() }} />)}>Добавить блюдо</Sec>
      <TextField value={b.contact} onChange={(contact) => set({ contact })} placeholder="Контакт: имя и телефон" />
      <textarea className="ta" rows="2" placeholder="Пожелания: торт свой, нужен проектор…" value={b.note} onChange={(e) => set({ note: e.target.value })} />
      {source.id && <Sec className="danger" icon="trash" onClick={async () => { await run(deleteBanquet(source.id), 'Банкет удалён'); back('/banquets') }}>Удалить банкет</Sec>}
    </Screen>
  )
}

function DishPicker({ taken, onPick }) {
  const dishes = useData(getDishes) || []
  const [cat, setCat] = useState(DISH_CATS[0])
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const list = dishes.filter((d) => !taken.includes(d.id) && (t ? d.name.toLowerCase().includes(t) : d.cat === cat))
  return (
    <>
      <h2>Какое блюдо?</h2>
      <SearchField value={q} onChange={setQ} placeholder="Найти блюдо" />
      {!t && <Chips scroll items={DISH_CATS} value={cat} onChange={setCat} />}
      {list.map((d) => <Sec key={d.id} className="between" onClick={() => onPick(d)}><span>{d.name}</span><span className="mut" style={{ fontWeight: 500 }}>{rub(d.price)}</span></Sec>)}
      {!list.length && <div className="empty"><span>Ничего не нашли</span></div>}
    </>
  )
}
