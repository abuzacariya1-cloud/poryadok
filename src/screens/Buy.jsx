// Закупка: заявки поваров, общий список по поставщикам, отчёт «Забыли заказать».
import { useState } from 'react'
import { REQUEST_REASONS, addRequest, getFrequentProducts, getMyRequests, getProducts, getPurchaseReport, getPurchases, getSuppliers, receiveBought, removeRequest, repeatLastRequest, setBought, setMinimum, stepOf, suggestQty } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { back } from '../app/router.js'
import { useData } from '../hooks/useData.js'
import { dm, durationText } from '../lib/time.js'
import { plural, qty, round1 } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Meter } from '../components/charts.jsx'
import { Chips, SearchField, Stepper } from '../components/controls.jsx'
import { Badge, Card, Empty, Icon, Note, Row, Sec, Section } from '../components/ui.jsx'

const windowText = (w) => (w.open ? `приём до ${w.deadline}, осталось ${durationText(w.left)}` : `приём на ${dm(w.forDate)} закрыт`)

/* ---------- общий список: владелец и управляющий ---------- */

export function useBuyPrimary() {
  const { nav, run, byName } = useApp()
  const d = useData(getPurchases)
  if (d && d.toReceive > 0 && d.open === 0) return { icon: 'box', text: 'Принять на склад', onClick: () => run(receiveBought(byName), (n) => `На складе: ${plural(n, 'продукт', 'продукта', 'продуктов')}`) }
  return { icon: 'plus', text: 'Новая заявка', onClick: () => nav('/request') }
}

export function BuyBody() {
  const { run, say, nav, byName } = useApp()
  const d = useData(getPurchases)
  if (!d) return null
  const copy = async (g) => {
    const text = `${g.supplier}, на ${dm(d.window.forDate)}:\n${g.rows.filter((r) => r.status === 'open').map((r) => `— ${r.name}: ${qty(r.qty, r.unit)}`).join('\n')}`
    try {
      await navigator.clipboard.writeText(text)
      say('Список скопирован, вставьте в мессенджер')
    } catch { say('Не получилось скопировать') }
  }
  return (
    <>
      <Note kind={d.window.open ? 'info' : 'done'} icon={d.window.open ? 'clock' : 'okc'}>{d.window.open ? `Список на ${dm(d.window.forDate)}: ${windowText(d.window)}` : `Список на ${dm(d.window.forDate)} готов, можно закупать.`}</Note>
      {d.groups.map((g) => (
        <Card key={g.supplier}>
          <div className="sup"><div><b>{g.supplier}</b><span>{g.when}</span></div>{g.rows.some((r) => r.status === 'open') && <button type="button" className="mini tap" onClick={() => copy(g)}>Скопировать</button>}</div>
          {g.rows.map((r) => (
            <div key={r.key} className={`row ${r.status === 'bought' ? 'struck' : ''}`}>
              <span style={{ minWidth: 0 }}>
                <span className="t">{r.name}, {qty(r.qty, r.unit)}</span>
                <span className="d">{r.urgent && r.status === 'open' && <><Badge kind="late" icon="alert">Срочно</Badge> </>}{r.status === 'bought' ? (r.received ? 'на складе' : 'куплено') : `${r.count > 1 ? `${plural(r.count, 'заявка', 'заявки', 'заявок')}: ` : ''}${r.who.join(' и ')}, ${r.reasons[0]}`}</span>
              </span>
              <button type="button" className="ck" aria-pressed={r.status === 'bought'} aria-label={`Куплено: ${r.name}`} disabled={r.received} onClick={() => run(setBought(r.productId, r.status === 'open'), r.status === 'open' ? `Куплено: ${r.name}` : 'Вернули в список')}><i><Icon name="check" /></i></button>
            </div>
          ))}
        </Card>
      ))}
      {!d.groups.length && <Empty icon="cart" title="Заявок пока нет">Повара добавят их со своих телефонов. Или нажмите «Новая заявка».</Empty>}
      {d.toReceive > 0 && d.open > 0 && <Sec icon="box" onClick={() => run(receiveBought(byName), (n) => `На складе: ${plural(n, 'продукт', 'продукта', 'продуктов')}`)}>Принять купленное на склад</Sec>}
      <Card>
        <Row icon="chart" title="Забыли заказать заранее" text="срочные закупки за 30 дней" onClick={() => nav('/forgot')} />
        <Row icon="truck" title="Поставщики" text="дни и время заказа" onClick={() => nav('/suppliers')} />
      </Card>
    </>
  )
}

/* ---------- экран повара ---------- */

export default function MyBuy() {
  const { empId, nav, run } = useApp()
  const d = useData(() => getMyRequests(empId), [empId])
  if (!d) return <Screen title="Закупка" />
  const row = (r, mine) => (
    <Row key={r.id} icon={r.status === 'bought' ? 'okc' : 'clock'} kind={r.status === 'bought' ? 'done' : 'wait'} title={`${r.name}, ${qty(r.qty, r.unit)}`} text={r.status === 'bought' ? 'куплено' : mine ? r.reason.toLowerCase() : r.who}
      end={mine && r.status === 'open' ? <button type="button" className="mini tap" onClick={() => run(removeRequest(r.id), 'Заявка убрана')}>Убрать</button> : null} />
  )
  return (
    <Screen title="Закупка" sub={windowText(d.window)} primary={{ icon: 'plus', text: 'Новая заявка', onClick: () => nav('/request') }}>
      {!d.window.open && <Note kind="wait" icon="clock">Список на {dm(d.window.forDate)} уже закрыт. Новая заявка уйдёт как срочная.</Note>}
      <Sec icon="redo" onClick={() => run(repeatLastRequest(empId), (n) => (n ? `Повторили: ${plural(n, 'продукт', 'продукта', 'продуктов')}` : 'Прошлых заявок нет'))}>Как в прошлый раз</Sec>
      <Section title="Мои заявки" count={d.mine.length} />
      {d.mine.length ? <Card>{d.mine.map((r) => row(r, true))}</Card> : <Empty icon="cart" title="Заявок пока нет">Нажмите «Новая заявка», это займёт 10 секунд.</Empty>}
      {d.others.length > 0 && <><Section title="Заявки других" count={d.others.length} /><Card>{d.others.map((r) => row(r, false))}</Card></>}
    </Screen>
  )
}

/* ---------- новая заявка за 10 секунд ---------- */

export function Request() {
  const { run, by, role } = useApp()
  const frequent = useData(getFrequentProducts)
  const products = useData(getProducts)
  const [q, setQ] = useState('')
  const [pid, setPid] = useState(null)
  const [n, setN] = useState(null)
  const [why, setWhy] = useState(REQUEST_REASONS[1])
  if (!frequent || !products) return <Screen title="Новая заявка" />
  const p = products.find((x) => x.id === (pid || frequent[0].id))
  const s = stepOf(p)
  const amount = n == null ? suggestQty(p) : n
  const text = q.trim().toLowerCase()
  let list = text ? products.filter((x) => x.name.toLowerCase().includes(text)).slice(0, 6) : frequent
  if (!text && !list.some((x) => x.id === p.id)) list = [p, ...list.slice(0, 5)]
  const choose = (x) => { setPid(x.id); setN(null); setQ(''); if (x.zero) setWhy('Закончилось') }
  const send = async () => {
    await run(addRequest({ productId: p.id, qty: amount, reason: why, by }), `Отправлено: ${p.name}, ${qty(amount, p.unit)}`)
    back(role === 'cook' ? '/buy' : '/stock/buy')
  }
  return (
    <Screen title="Новая заявка" primary={{ icon: 'send', text: `Отправить: ${qty(amount, p.unit)}`, onClick: send }}>
      <SearchField value={q} onChange={setQ} placeholder="Найти продукт" />
      <div className="g2">
        {list.map((x) => <button key={x.id} type="button" className={`pick tap ${x.id === p.id ? 'on' : ''}`} aria-pressed={x.id === p.id} onClick={() => choose(x)}>{x.id === p.id && <Icon name="check" />}{x.name}</button>)}
      </div>
      {text && !list.length && <div className="empty"><span>Ничего не нашли</span></div>}
      <Stepper value={qty(amount, p.unit)} sub={`${p.name}, на складе ${qty(p.q, p.unit)}`} onMinus={() => setN(Math.max(s, round1(amount - s)))} onPlus={() => setN(round1(amount + s))} />
      <Section title="Почему" />
      <Chips items={REQUEST_REASONS} value={why} onChange={setWhy} />
    </Screen>
  )
}

/* ---------- отчёт и поставщики ---------- */

const DAYS = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу']

export function Forgot() {
  const { run } = useApp()
  const r = useData(getPurchaseReport)
  if (!r) return <Screen title="Забыли заказать" />
  const top = r.rows[0]
  return (
    <Screen title="Забыли заказать" sub="срочные закупки за 30 дней">
      <div className="duo2">
        <div className="st"><span className="k">Срочных заявок</span><span className="v">{r.total}</span><span className="s">за 30 дней</span></div>
        <div className="st"><span className="k">После срока</span><span className="v">{r.late}</span><span className="s">список был закрыт</span></div>
      </div>
      {r.rows.length ? <Card><Meter rows={r.rows.slice(0, 6).map((x) => [x.name, x.count, plural(x.count, 'раз', 'раза', 'раз')])} /></Card> : <Empty title="Всё заказывали вовремя">Срочных закупок не было.</Empty>}
      {top && (
        <>
          <Note kind="info">«{top.name}» забывают чаще всего{top.topCount > 1 ? `, обычно в ${DAYS[top.topDay]}` : ''}. Если поднять минимум, напоминание придёт раньше.</Note>
          <Sec icon="up" onClick={() => run(setMinimum(top.productId, top.min + (top.norm > 8 ? 2 : 1)), `Минимум: ${qty(top.min + (top.norm > 8 ? 2 : 1), top.unit)}`)}>Поднять минимум с {qty(top.min, top.unit)} до {qty(top.min + (top.norm > 8 ? 2 : 1), top.unit)}</Sec>
        </>
      )}
    </Screen>
  )
}

export function Suppliers() {
  const list = useData(getSuppliers) || []
  return (
    <Screen title="Поставщики">
      <Card>{list.map((s) => <Row key={s.id} icon="truck" title={s.name} text={s.when} end={plural(s.count, 'товар', 'товара', 'товаров')} />)}</Card>
    </Screen>
  )
}
