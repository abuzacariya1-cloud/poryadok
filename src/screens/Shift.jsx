// Смена повара и официанта, передача смены.
import { useState } from 'react'
import { EXPLAIN_REASONS, NOTE_PRESETS, acceptHandover, addShiftNote, clockIn, clockOut, endLunchBy, explainPoint, getBanquetsToday, getEmployee, getHandover, getMyStation, getRules, getSells, getShiftNotes, getTasks, requestSwap, setManualTime, startLunchBy } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { useData, useNow } from '../hooks/useData.js'
import { dm, fromMin, hm, isoDate, toMin, wdShort, whenText } from '../lib/time.js'
import { firstName, plural } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Ring } from '../components/charts.jsx'
import { Stepper } from '../components/controls.jsx'
import { Big, Card, Icon, Note, Points, Row, Sec, Section, Tile } from '../components/ui.jsx'
import { Brand } from './Home.jsx'
import { TaskSheet } from './Tasks.jsx'
import { NoteRow } from './Team.jsx'

export default function Shift() {
  const { empId, me, run, nav, open, byName } = useApp()
  const now = useNow()
  const e = useData(() => getEmployee(empId), [empId])
  const tasks = useData(() => getTasks({ empId }), [empId])
  const h = useData(getHandover)
  const st = useData(() => getMyStation(empId), [empId])
  const bq = useData(getBanquetsToday) || []
  const sells = useData(getSells) || []
  const rules = useData(() => getRules(empId), [empId])
  const head = <Brand title={firstName(me.person)} sub={e ? e.position : me.title} />
  if (!e || !tasks) return <Screen title="Смена" head={head} />

  const today = isoDate(now)
  const done = tasks.filter((t) => t.status === 'done').length
  const next = tasks.find((t) => t.status === 'late' || t.status === 'wait')
  const s = e.shift
  const lunchNow = e.status === 'lunch' ? toMin(hm(now)) - toMin(s.lunchStart) : 0
  const left = e.lunchLimit - lunchNow
  const lunchBack = s && s.lunchStart ? fromMin(toMin(s.lunchStart) + e.lunchLimit) : null
  const lunchDone = !!(s && s.lunchMin > 0)
  const fresh = h && !h.acceptedBy.includes(empId)

  const onChip = e.lunchDue ? ['meal', `пора на обед, ${s.lunchPlan}`, true]
    : e.late > 5 ? ['clock', `позже на ${e.late} мин`, true]
      : s && s.lunchPlan && !lunchDone ? ['meal', `обед в ${s.lunchPlan}`] : ['okc', 'вовремя']
  const hero = {
    no: ['Ваша смена', `с ${s?.start}`, ['userx', 'пока нет отметки', true]],
    plan: ['Ваша смена', `с ${s?.start}`, ['clock', 'ещё не началась']],
    on: ['На смене', `с ${s?.in}`, onChip],
    lunch: left >= 0 ? ['Обед, осталось', `${left} мин`, ['meal', `вернуться к ${lunchBack}`]] : ['Обед закончился', `+${-left} мин`, ['bell', 'отметьте, что вернулись', true]],
    gone: ['Смена закончена', `в ${s?.out}`, ['okc', 'хорошего отдыха']],
    off: ['Сегодня', 'выходной', ['moon', 'хорошего отдыха']],
    absent: ['Сегодня', 'не на смене', ['userx', (s?.absent || '').toLowerCase(), true]],
  }[e.status]

  const here = { icon: 'check', text: 'Я на месте', onClick: () => run(clockIn(empId), `Отметили приход в ${hm(now)}`) }
  const primary = {
    no: here,
    plan: here,
    absent: { ...here, text: 'Я всё-таки на месте' },
    on: lunchDone ? { icon: 'out', text: 'Закончить смену', onClick: () => open(<LeaveSheet />) } : { icon: 'meal', text: 'Начать обед', onClick: () => run(startLunchBy(empId, byName), `Приятного аппетита! Вернуться к ${fromMin(toMin(hm(now)) + e.lunchLimit)}`) },
    lunch: { icon: 'back', text: 'Я вернулся с обеда', onClick: () => run(endLunchBy(empId, byName), 'С возвращением') },
  }[e.status] || null

  const important = [
    ...bq.map((b) => <Row key={b.id} icon="cal" kind="info" title={`Банкет в ${b.time}`} text={`${b.title}, ${plural(b.guests, 'гость', 'гостя', 'гостей')}`} onClick={() => nav(`/banquet/${b.id}`)} />),
    sells.length > 0 && <Row key="sell" icon="flag" kind="wait" title="Продать срочно" text={sells.map((x) => x.name).join(', ')} onClick={() => nav('/sell')} />,
    rules && !rules.mine && <Row key="rules" icon="book" kind="wait" title="Прочитайте правила кафе" text="и отметьте «Ознакомился»" onClick={() => nav('/rules')} />,
  ].filter(Boolean)

  return (
    <Screen title="Смена" head={head} primary={primary}>
      <div className={`hero ${e.status === 'lunch' && left < 0 ? 'alarm' : ''}`}>
        <span className="k">{hero[0]}</span>
        <span className="v">{hero[1]}</span>
        <span className="cap">
          <span className={`chip ${hero[2][2] ? 'warn' : ''}`}><Icon name={hero[2][0]} />{hero[2][1]}</span>
          {tasks.length > 0 && e.status !== 'lunch' && <span>дела: {done} из {tasks.length}</span>}
        </span>
        {e.status === 'lunch' && <span className="lbar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((lunchNow / e.lunchLimit) * 100))}%` }} /></span>}
      </div>

      {['no', 'plan', 'absent'].includes(e.status) && <Sec icon="clock" onClick={() => open(<TimeSheet e={e} />)}>Указать время работы</Sec>}

      {fresh && <HandoverCard h={h} onAccept={() => run(acceptHandover(empId), 'Приняли к сведению')} />}

      {next && e.status !== 'lunch' && (
        <button type="button" className="card att tap" onClick={() => open(<TaskSheet t={next} />)}>
          <Tile icon={next.status === 'late' ? 'alert' : 'clock'} kind={next.status === 'late' ? 'late' : 'wait'} />
          <span style={{ minWidth: 0 }}><span className="t">{next.title}</span><span className="d">{next.status === 'late' ? 'просрочено, ' : ''}до {next.until}</span></span>
          <span />
          <Icon name="chev" className="chv" />
        </button>
      )}

      {important.length > 0 && <><Section title="Сегодня важно" /><Card>{important}</Card></>}

      {st && st.notes.length > 0 && (
        <>
          <Section title={`Цех «${st.name}»`} count="сегодня" />
          <Card>{st.notes.slice(0, 4).map((n) => <NoteRow key={n.id} n={n} today={today} />)}</Card>
        </>
      )}

      {!fresh && h && <Card><Row icon="swap" title="Передача смены" text={`${firstName(h.by)}, ${plural(h.notes.length, 'заметка', 'заметки', 'заметок')}`} onClick={() => nav('/handover')} /></Card>}

      <Section title="Мои баллы" count={`${e.points > 0 ? '+' : e.points < 0 ? '−' : ''}${Math.abs(e.points)} за 30 дней`} />
      <Card>
        {e.marks.slice(0, 3).map((m) => (
          <Row key={m.id} title={m.title} text={`${whenText(m.at, today)}${m.explain ? `. Вы ответили: ${m.explain.toLowerCase()}` : ''}`}
            end={m.value < 0 && !m.explain ? <button type="button" className="mini tap" onClick={() => open(<ExplainSheet m={m} />)}>Пояснить</button> : <Points n={m.value} />} />
        ))}
        {!e.marks.length && <div className="pad mut">Пока нет отметок</div>}
      </Card>

      <Section title="Ближайшие смены" />
      <Card>{e.next.map((x) => <Row key={x.id} icon="cal" title={`${wdShort(x.date)}, ${dm(x.date)}`} text={`${x.start}–${x.end}${x.lunchPlan ? `, обед в ${x.lunchPlan}` : ''}`} end={<button type="button" className="mini tap" onClick={() => run(requestSwap(empId, x.date), 'Просьба о замене отправлена')}>Замена</button>} />)}</Card>

      {rules && rules.mine && <Card><Row icon="book" title="Правила кафе" text="вы ознакомились" onClick={() => nav('/rules')} /></Card>}
      {(e.status === 'on' || e.status === 'gone') && <Sec icon="clock" onClick={() => open(<TimeSheet e={e} />)}>Исправить время работы</Sec>}
      {(e.status === 'lunch' || (e.status === 'on' && !lunchDone)) && <Sec icon="out" onClick={() => open(<LeaveSheet />)}>Закончить смену</Sec>}
    </Screen>
  )
}

/** Отметить время вручную: «был с 09:00 до 21:00». Подходит и сотруднику, и управляющему */
export function TimeSheet({ e }) {
  const { run, byName } = useApp()
  const s = e.shift || { start: e.start, end: e.end }
  const [from, setFrom] = useState(s.in || s.start)
  const [to, setTo] = useState(s.out || s.end)
  const step = (v, d) => fromMin(Math.max(6 * 60, Math.min(23 * 60 + 45, toMin(v) + d)))
  const self = byName === firstName(e.name)
  return (
    <>
      <div className="shh"><div><h2>Время работы</h2><p>{self ? 'сегодня. Управляющий увидит отметку' : `${e.name}, сегодня`}</p></div></div>
      <div className="card">
        <div className="row"><span className="t">Пришёл в</span><Stepper small value={from} onMinus={() => setFrom(step(from, -15))} onPlus={() => setFrom(step(from, 15))} /></div>
        <div className="row"><span className="t">Ухожу в</span><Stepper small value={to} onMinus={() => setTo(step(to, -15))} onPlus={() => setTo(step(to, 15))} /></div>
      </div>
      <Big icon="check" disabled={toMin(to) <= toMin(from)} onClick={() => run(setManualTime(e.id, from, to, byName), `Отмечено: ${from}–${to}`)}>Сохранить {from}–{to}</Big>
    </>
  )
}

function HandoverCard({ h, onAccept }) {
  return (
    <>
      <Section title="От прошлой смены" count={dm(h.date)} />
      <Card>
        <Row icon="okc" kind="done" title={`Сделано ${h.done} из ${h.all}`} text={h.by} />
        {h.skipped.slice(0, 3).map((s) => <Row key={s.title} icon="clock" kind="wait" title={s.title} text={s.reason.toLowerCase()} />)}
        {h.notes.slice(0, 3).map((n) => <Row key={n.text} icon="info" kind="info" title={n.text} text={`${n.by}, в ${n.at.slice(11, 16)}`} />)}
        <div className="pad"><Sec icon="check" onClick={onAccept}>Понятно</Sec></div>
      </Card>
    </>
  )
}

function ExplainSheet({ m }) {
  const { run } = useApp()
  return (
    <>
      <div className="shh"><div><h2>{m.title}</h2><p>Отметил(а): {m.by}. Расскажите, как было</p></div></div>
      {m.comment && <Note>{m.comment}</Note>}
      {EXPLAIN_REASONS.map((x) => <Sec key={x} onClick={() => run(explainPoint(m.id, x), 'Пояснение отправлено')}>{x}</Sec>)}
    </>
  )
}

function LeaveSheet() {
  const { run, empId } = useApp()
  const now = useNow()
  const [picked, setPicked] = useState([])
  const [own, setOwn] = useState('')
  const toggle = (x) => setPicked(picked.includes(x) ? picked.filter((y) => y !== x) : [...picked, x])
  return (
    <>
      <div className="shh"><div><h2>Закончить смену</h2><p>что передать следующей смене?</p></div></div>
      <div className="chips">{NOTE_PRESETS.map((x) => <button key={x} type="button" className={picked.includes(x) ? 'on' : ''} aria-pressed={picked.includes(x)} onClick={() => toggle(x)}>{x}</button>)}</div>
      <textarea className="ta" rows="1" placeholder="Своя заметка, если нужно" value={own} onChange={(e) => setOwn(e.target.value)} />
      <Big icon="out" onClick={() => run(clockOut(empId, [...picked, own.trim()].filter(Boolean)), `Смена закончена в ${hm(now)}`)}>Закончить в {hm(now)}</Big>
    </>
  )
}

/** Отдельный экран передачи смены */
export function Handover() {
  const { role, empId, run, byName } = useApp()
  const now = useNow()
  const h = useData(getHandover)
  const notes = useData(getShiftNotes) || []
  const [text, setText] = useState('')
  if (!h) return <Screen title="Передача смены" />
  const key = empId || role
  const mine = role === 'manager' ? 'manager' : key
  const accepted = h.acceptedBy.includes(mine)
  const add = (t) => run(addShiftNote(t, byName), 'Заметка добавлена', { keepSheet: true })
  return (
    <Screen title="Передача смены" sub={`${h.by}, ${dm(h.date)}`} primary={role === 'owner' ? null : accepted ? { icon: 'check', text: 'Смена принята', disabled: true } : { icon: 'check', text: 'Принять смену', onClick: () => run(acceptHandover(mine), 'Смена принята') }}>
      <Card className="pad"><div className="line"><Ring part={h.done / h.all} /><div><span className="t" style={{ fontSize: 18 }}>Сделано {h.done} из {h.all}</span><span className="d">собрано из чек-листов</span></div></div></Card>
      {h.skipped.length > 0 && <><Section title="Не успели" count={h.skipped.length} /><Card>{h.skipped.map((s) => <Row key={s.title} icon="clock" kind="wait" title={s.title} text={s.reason.toLowerCase()} />)}</Card></>}
      {h.notes.length > 0 && <><Section title="Заметки" count={h.notes.length} /><Card>{h.notes.map((n) => <Row key={n.text} icon="info" kind="info" title={n.text} text={`${n.by}, ${whenText(n.at, isoDate(now))}`} />)}</Card></>}
      <Section title="Для следующей смены" count={notes.length || null} />
      {notes.length > 0 && <Card>{notes.map((n) => <Row key={n.at + n.text} icon="flag" title={n.text} text={`${n.by}, ${whenText(n.at, isoDate(now))}`} />)}</Card>}
      <div className="chips">{NOTE_PRESETS.filter((x) => !notes.some((n) => n.text === x)).map((x) => <button key={x} type="button" onClick={() => add(x)}><Icon name="plus" />{x}</button>)}</div>
      <label className="fld"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Своя заметка" aria-label="Своя заметка" onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { add(text.trim()); setText('') } }} /></label>
      {text.trim() && <Sec icon="plus" onClick={() => { add(text.trim()); setText('') }}>Добавить заметку</Sec>}
    </Screen>
  )
}
