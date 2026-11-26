// Уведомления, отчёты, профиль и управление демо.
import { demo, getCafe, getDiscipline, getFinance, getLosses, getNotifications, getPurchaseReport, getStopHistory, getTaskStats, markRead } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { ROLES, isBoss } from '../app/roles.js'
import { useData, useNow } from '../hooks/useData.js'
import { dayMonth, dm, hm, isoDate, whenText } from '../lib/time.js'
import { plural, qty, rub, word } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Meter, Ring } from '../components/charts.jsx'
import { Switch } from '../components/controls.jsx'
import { Avatar, Card, Empty, Kv, Note, Row, Sec, Section } from '../components/ui.jsx'

/* ---------- уведомления ---------- */

export function Notes() {
  const { role, empId, nav } = useApp()
  const now = useNow()
  const list = useData(() => getNotifications(role, empId), [role, empId])
  if (!list) return <Screen title="Уведомления" />
  const fresh = list.filter((n) => !n.read)
  const old = list.filter((n) => n.read)
  const openNote = (n) => {
    markRead(role, empId, n.id)
    let to = n.go
    if (to === '/stop' && isBoss(role)) to = '/stock/stop'
    if (to === '/check' && isBoss(role)) to = '/tasks'
    if (to === '/shift' && isBoss(role)) to = '/home'
    nav(to)
  }
  const row = (n, dim) => <Row key={n.id} icon={n.icon} kind={dim ? 'off' : n.kind} title={n.title} text={`${n.text ? `${n.text}. ` : ''}${whenText(n.at, isoDate(now))}`} onClick={() => openNote(n)} />
  return (
    <Screen title="Уведомления">
      {fresh.length > 0 ? <><Card>{fresh.map((n) => row(n))}</Card><Sec icon="check" onClick={() => markRead(role, empId)}>Прочитать все</Sec></> : <Empty title="Всё прочитано">Новых уведомлений нет.</Empty>}
      {old.length > 0 && <><Section title="Раньше" /><Card>{old.slice(0, 7).map((n) => row(n, true))}</Card></>}
    </Screen>
  )
}

/* ---------- отчёты ---------- */

export function Reports() {
  const { role, nav } = useApp()
  const buy = useData(getPurchaseReport)
  const stops = useData(getStopHistory)
  const loss = useData(getLosses)
  const disc = useData(getDiscipline)
  const fin = useData(() => getFinance(2))
  const tasks = useData(getTaskStats)
  if (!buy || !stops || !loss || !disc || !fin || !tasks) return <Screen title="Отчёты" />
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0)
  const all = sum(tasks, (t) => t.all)
  const done = sum(tasks, (t) => t.done)
  const stopN = sum(stops, (s) => s.count)
  const lateN = sum(disc.late, (x) => x[1])
  const lunchN = sum(disc.lunch, (x) => x[1])
  return (
    <Screen title="Отчёты" sub="за 30 дней">
      <Card className="pad"><div className="line"><Ring part={done / all} /><div><span className="t" style={{ fontSize: 18 }}>Чек-листы: {Math.round((done / all) * 100)}%</span><span className="d">{done} дел из {all} сделано вовремя</span></div></div></Card>
      <Card>
        <Row icon="cart" title="Забыли заказать" text={buy.total ? `${plural(buy.total, 'раз', 'раза', 'раз')}, чаще всего ${buy.rows[0].name.split(',')[0].toLowerCase()}` : 'ни разу'} onClick={() => nav('/forgot')} />
        <Row icon="stop" title="Стоп-лист" text={stops.length ? `${plural(stopN, 'остановка', 'остановки', 'остановок')}, чаще всего ${stops[0].name.toLowerCase()}` : 'остановок не было'} onClick={() => nav('/stock/stop')} />
        <Row icon="box" title="Списания и недостачи" text={`списано на ${rub(loss.total)}`} onClick={() => nav('/losses')} />
        <Row icon="clock" title="Опоздания и обеды" text={`${plural(lateN, 'опоздание', 'опоздания', 'опозданий')}, ${plural(lunchN, 'долгий обед', 'долгих обеда', 'долгих обедов')}`} onClick={() => nav('/discipline')} />
        {role === 'owner' && <Row icon="wal" title="Прибыль за месяц" text={rub(fin.profit)} onClick={() => nav('/money')} />}
      </Card>
    </Screen>
  )
}

export function Losses() {
  const d = useData(getLosses)
  if (!d) return <Screen title="Списания" />
  const inv = d.inventory
  const lost = inv ? inv.lines.reduce((s, l) => s + l.money, 0) : 0
  return (
    <Screen title="Списания" sub={`за 30 дней, всего ${rub(d.total)}`}>
      {d.reasons.length ? <Card><Meter rows={d.reasons.map(([n, v]) => [n, v, rub(v)])} /></Card> : <Empty title="Списаний не было">Отличный месяц.</Empty>}
      {inv && (
        <>
          <Section title="Последний пересчёт" count={`${dm(inv.date)}, ${inv.by}`} />
          <Card>
            {inv.lines.map((l) => <Kv key={l.productId} k={l.name}><span className={l.diff < 0 ? 'dn' : 'up'}>{l.diff > 0 ? '+' : '−'}{qty(Math.abs(l.diff), l.unit)}</span></Kv>)}
            <Kv total k={lost < 0 ? 'Недостача' : lost > 0 ? 'Излишек' : 'Сошлось'}>{rub(Math.abs(lost))}</Kv>
          </Card>
        </>
      )}
    </Screen>
  )
}

export function Discipline() {
  const d = useData(getDiscipline)
  if (!d) return <Screen title="Опоздания" />
  const times = (n) => plural(n, 'раз', 'раза', 'раз')
  return (
    <Screen title="Опоздания" sub="за 30 дней">
      {d.late.length ? <Card><Meter rows={d.late.map(([n, v]) => [n, v, times(v)])} /></Card> : <Empty title="Все приходят вовремя">Опозданий не было.</Empty>}
      <Section title="Обед дольше 30 минут" />
      {d.lunch.length ? <Card><Meter rows={d.lunch.map(([n, v]) => [n, v, times(v)])} /></Card> : <Card className="pad mut">Не было</Card>}
    </Screen>
  )
}

/* ---------- профиль и демо ---------- */

export function Profile() {
  const { me, theme, setTheme, solid, setSolid, logout, nav, role } = useApp()
  return (
    <Screen title="Профиль">
      <div className="line" style={{ padding: '0 4px' }}><Avatar name={me.person} xl /><div><div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-.024em' }}>{me.person}</div><div className="mut">{me.title}</div></div></div>
      <Card>
        <Switch on={theme === 'dark'} onChange={(v) => setTheme(v ? 'dark' : 'light')}>Тёмная тема</Switch>
        <Switch on={solid} onChange={setSolid}>Меньше прозрачности</Switch>
      </Card>
      {isBoss(role) && <Card><Row icon="star" title="Нарушения и похвала" text="баллы и их цена" onClick={() => nav('/points')} /><Row icon="doc" title="Для проверяющего" text="журнал за 7 дней" onClick={() => nav('/inspector')} /></Card>}
      <Section title="Показ демо" />
      <DemoPanel />
      <Sec icon="users" onClick={logout}>Сменить роль</Sec>
    </Screen>
  )
}

/** Перемотка времени и сброс: помогает на показе */
export function DemoPanel({ compact }) {
  const { say, run } = useApp()
  const now = useNow()
  const cafe = useData(getCafe)
  const forward = async (min, text) => { await demo.forward(min); say(text) }
  const later = now.getHours() < 18
  return (
    <div className="stack">
      <Card>
        <Row icon="clock" title={`${dayMonth(isoDate(now))}, ${hm(now)}`} text="время внутри демо" />
      </Card>
      <div className="duo2">
        <Sec icon="fwd" onClick={() => forward(30, 'Прошло 30 минут')}>30 минут</Sec>
        <Sec icon="fwd" onClick={() => forward(120, 'Прошло 2 часа')}>2 часа</Sec>
        {!compact && later && cafe && <Sec icon="cart" onClick={async () => { await demo.to('18:05'); say('Приём заявок закрыт') }}>18:05</Sec>}
        {!compact && <Sec icon="sun" onClick={async () => { await demo.nextMorning(); say('Утро следующего дня') }}>Утро</Sec>}
      </div>
      {!compact && <Sec icon="win" onClick={() => { if (!window.open(location.href.split('#')[0], '_blank')) say('Откройте этот адрес в новой вкладке') }}>Открыть второе окно</Sec>}
      <Sec icon="redo" onClick={async () => { await demo.reset(); say('Демо сброшено') }}>Сбросить демо</Sec>
      {!compact && <Note>Во втором окне войдите другой ролью: действия видны сразу в обоих.</Note>}
    </div>
  )
}

export const roleNames = Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.title]))
export { word }
