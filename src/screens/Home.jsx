// Главная владельца и управляющего: состояние кафе за пять секунд.
import { useState } from 'react'
import { answerSwap, endLunchBy, getAttention, getBanquetsToday, getDashboard, getHandover, getSells, getTodos, nudge, orderAllLow, startLunchBy } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { useData, useNow } from '../hooks/useData.js'
import { dayMonth, isoDate, wdShort } from '../lib/time.js'
import { change, plural, rub } from '../lib/format.js'
import Screen, { HeaderButtons } from '../components/Screen.jsx'
import { Bars, Ring } from '../components/charts.jsx'
import { Card, Empty, Icon, Leaf, Row, Tile } from '../components/ui.jsx'

export const Brand = ({ title = 'Порядок', sub = 'Управление кафе' }) => (
  <div className="brand">
    <span className="logo"><Icon name="logo" /></span>
    <div className="bn"><b>{title}</b><span>{sub}</span></div>
    <HeaderButtons />
  </div>
)

const hello = (h) => (h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер')

export default function Home() {
  const { role, byName, nav } = useApp()
  const now = useNow()
  const d = useData(getDashboard)
  const at = useData(getAttention)
  const h = useData(getHandover)
  const bq = useData(getBanquetsToday) || []
  const sells = useData(getSells) || []
  const todos = useData(getTodos) || []
  const [hour, setHour] = useState(null)
  if (!d || !at) return <Screen title="Главная" head={<Brand />} />

  const owner = role === 'owner'
  const today = isoDate(now)
  const cur = hour == null ? d.hours.length - 1 : Math.min(hour, d.hours.length - 1)
  const ch = change(d.revenue, d.prevRevenue)
  const pct = d.all ? Math.round((d.done / d.all) * 100) : 0
  const wd = wdShort(today)
  const fresh = h && !h.acceptedBy.includes(role)

  return (
    <Screen title="Главная" head={<Brand />} wide>
      <div className="greet">
        <Leaf />
        <span>{hello(now.getHours())},</span>
        <b>{byName}</b>
        <p>{wd[0].toUpperCase() + wd[1]}, {dayMonth(today)}</p>
      </div>

      <div className="cols">
        <div className="stack">
          {owner ? (
            <div className="hero">
              <span className="k">Выручка сегодня</span>
              <div className="split">
                <div className="hl">
                  <span className="v">{rub(d.revenue)}</span>
                  <span className="cap">
                    <span className={`chip ${ch.up ? '' : 'warn'}`}><Icon name={ch.up ? 'up' : 'down'} />{ch.text}</span>
                    <span>{hour == null ? `к ${d.versus}` : `${d.hours[cur][0]}: ${rub(d.hours[cur][1])}`}</span>
                  </span>
                </div>
                <Bars data={d.hours} value={cur} onChange={setHour} />
              </div>
              <div className="foot"><span>Расходы</span><b>{rub(d.expenses)}</b></div>
            </div>
          ) : (
            <div className="hero">
              <span className="k">Сделано за смену</span>
              <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 74px' }}>
                <div className="hl">
                  <span className="v">{d.done} из {d.all}</span>
                  <span className="cap"><span className="chip">{d.present} из {d.planned}</span><span>на смене</span></span>
                </div>
                <Ring part={d.done / d.all} light size={74} />
              </div>
            </div>
          )}

          {!owner && fresh && (
            <button type="button" className="card att tap" onClick={() => nav('/handover')}>
              <Tile icon="swap" kind="info" />
              <span style={{ minWidth: 0 }}><span className="t">Передача смены</span><span className="d">{h.by.split(' ')[0]}: {plural(h.skipped.length, 'дело не сделано', 'дела не сделано', 'дел не сделано')}</span></span>
              <span />
              <Icon name="chev" className="chv" />
            </button>
          )}

          {at.total ? (
            <button type="button" className="card att tap" onClick={() => nav('/attention')}>
              <Tile icon="alert" kind="wait" />
              <span style={{ minWidth: 0 }}><span className="t">Требует внимания</span><span className="d">{at.items.slice(0, 2).map((x) => x.short).join(', ')}</span></span>
              <em>{at.total}</em>
              <Icon name="chev" className="chv" />
            </button>
          ) : (
            <Card className="att"><Tile icon="okc" kind="done" /><span><span className="t">В кафе порядок</span><span className="d">ничего срочного</span></span></Card>
          )}
        </div>

        <div>
        <div className="g4">
          <HomeTile icon="users" title="Сотрудники" badge={`${d.present}/${d.planned}`} warn={d.waiting > 0} onClick={() => nav('/staff')} />
          <HomeTile icon="box" title="Мой склад" badge={d.unordered ? `мало ${d.unordered}` : ''} warn={d.unordered > 0} onClick={() => nav('/stock')} />
          <HomeTile icon="list" title="Задачи" badge={`${pct}%`} warn={d.late > 0} onClick={() => nav('/tasks')} />
          <HomeTile icon="cart" title="Закупка" badge={d.requests || ''} onClick={() => nav('/stock/buy')} />
        </div>
        <h2 className="sect">Сегодня в кафе</h2>
        <Card>
          <Row icon="cal" kind={bq.length ? 'info' : ''} title={bq.length ? `Банкет в ${bq[0].time}` : 'Банкеты'} text={bq.length ? `${bq[0].title}, ${plural(bq[0].guests, 'гость', 'гостя', 'гостей')}${bq.length > 1 ? `, ещё ${bq.length - 1}` : ''}` : 'сегодня нет, смотреть неделю'} onClick={() => nav('/banquets')} />
          <Row icon="flag" kind={sells.length ? 'wait' : ''} title="Продать срочно" text={sells.length ? sells.map((x) => x.name).join(', ') : 'список пуст'} onClick={() => nav('/sell')} />
          <Row icon="check" title="Дела руководства" text={todos.filter((t) => !t.done).length ? `открыто: ${todos.filter((t) => !t.done).length}` : 'всё сделано'} onClick={() => nav('/todos')} />
        </Card>
        </div>
      </div>
    </Screen>
  )
}

const HomeTile = ({ icon, title, badge, warn, onClick }) => (
  <button type="button" className="bt tap" onClick={onClick}>
    <Icon name={icon} />
    {badge !== '' && <em className={warn ? 'w' : ''}>{badge}</em>}
    <b>{title}</b>
  </button>
)

/** Каждый пункт решается одной кнопкой прямо в строке */
export function Attention() {
  const { run, nav, by, byName } = useApp()
  const at = useData(getAttention)
  if (!at) return <Screen title="Внимание" />

  const solve = (x) => {
    if (x.act === 'nudge') return run(nudge(x.key, x.empId, x.note.title, x.note.text), 'Напомнили')
    if (x.act === 'order') return run(orderAllLow(by), (n) => `Заказано: ${plural(n, 'продукт', 'продукта', 'продуктов')}`)
    if (x.act === 'lunch') return run(startLunchBy(x.empId, byName), 'Обед начат')
    if (x.act === 'return') return run(endLunchBy(x.empId, byName), 'Отметили возвращение')
    return run(answerSwap(x.id, true), 'Замена одобрена')
  }
  const label = { nudge: 'Напомнить', order: 'Заказать', swap: 'Одобрить', lunch: 'На обед', return: 'Вернулся' }

  return (
    <Screen title="Внимание" sub="решите прямо здесь">
      {at.items.map((x) => (
        <Card key={x.key} className="arow">
          <button type="button" onClick={() => nav(x.go)}>
            <Tile icon={x.icon} kind={x.kind} />
            <span style={{ minWidth: 0 }}><span className="t">{x.title}</span><span className="d">{x.text}</span></span>
          </button>
          {x.done ? <span className="mn"><Icon name="check" />Напомнили</span> : <button type="button" className="mini tap" onClick={() => solve(x)}>{label[x.act]}</button>}
        </Card>
      ))}
      {!at.items.length && <Empty title="В кафе порядок">Ничего срочного. Загляните вечером.</Empty>}
    </Screen>
  )
}
