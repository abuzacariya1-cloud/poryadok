// Сотрудники: смена, график, премии, карточка, баллы.
import { useState } from 'react'
import { addPoint, answerSwap, clockIn, clockOut, deletePointType, endLunchBy, getCafe, getEmployee, getPayroll, getPayrollMonth, getPlan, getPointTypes, getSwaps, getTeam, markAbsent, savePointType, setLunchPlan, startLunchBy, toggleShift } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { swap, useRoute } from '../app/router.js'
import { useData, useNow } from '../hooks/useData.js'
import { addDays, dm, fromMin, hm, isoDate, toMin, wdLong, wdShort, whenText } from '../lib/time.js'
import { firstName, plural, rub, signed } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, PhotoInput, Segmented, Stepper, TextField } from '../components/controls.jsx'
import { Avatar, Big, Card, Icon, Kv, Note, Points, Row, Sec, Section, StatusBadge, Tile } from '../components/ui.jsx'
import { TimeSheet } from './Shift.jsx'

export default function Staff() {
  const { open, role } = useApp()
  const { parts } = useRoute()
  const tab = parts[1] || 'now'
  return (
    <Screen title="Сотрудники" primary={tab === 'plan' ? null : { icon: 'star', text: 'Отметить баллы', onClick: () => open(<PointSheet />) }}>
      <Segmented value={tab} onChange={(v) => swap(v === 'now' ? '/staff' : `/staff/${v}`)} items={[['now', 'Сегодня'], ['plan', 'График'], ['pay', role === 'owner' ? 'Зарплата' : 'Премии']]} />
      {tab === 'now' && <Now />}
      {tab === 'plan' && <Plan />}
      {tab === 'pay' && <Pay />}
    </Screen>
  )
}

/* ---------- кто сейчас на смене ---------- */

const ABSENT = ['Болеет', 'Отгул по договорённости', 'Без предупреждения']
const ORDER = ['no', 'lunch', 'absent', 'on', 'plan', 'gone']

function note(e, now) {
  if (e.status === 'on') return `с ${e.shift.in}${e.late > 5 ? `, позже на ${e.late} мин` : ''}${e.shift.lunchPlan && !e.shift.lunchMin ? `, обед в ${e.shift.lunchPlan}` : ''}`
  if (e.status === 'lunch') {
    const m = toMin(hm(now)) - toMin(e.shift.lunchStart)
    return m > e.lunchLimit ? `задерживается на ${m - e.lunchLimit} мин` : `${m} из ${e.lunchLimit} мин`
  }
  if (e.status === 'no' || e.status === 'plan') return `смена с ${e.shift.start}`
  if (e.status === 'gone') return `${e.shift.in}–${e.shift.out}`
  if (e.status === 'absent') return (e.shift.absent || '').toLowerCase()
  return ''
}

/** Одна кнопка в строке: самое вероятное действие сейчас */
function QuickAct({ e }) {
  const { run, open, byName } = useApp()
  const now = useNow()
  if (e.status === 'no') return <button type="button" className="mini tap" onClick={() => open(<MarkSheet e={e} />)}>Отметить</button>
  if (e.status === 'lunch') {
    const late = toMin(hm(now)) - toMin(e.shift.lunchStart) > e.lunchLimit
    return <button type="button" className={`mini tap ${late ? 'warn' : ''}`} onClick={() => run(endLunchBy(e.id, byName), `${firstName(e.name)} вернулся с обеда`)}>Вернулся</button>
  }
  if (e.status === 'on' && e.lunchDue) return <button type="button" className="mini tap" onClick={() => run(startLunchBy(e.id, byName), `${firstName(e.name)}: обед начат`)}>На обед</button>
  return null
}

/** Отметить сотрудника: пришёл сейчас, в другое время или не вышел */
export function MarkSheet({ e, absentOnly }) {
  const { run, open } = useApp()
  const now = useNow()
  return (
    <>
      <div className="shh"><div><h2>{e.name}</h2><p>смена с {e.shift.start} до {e.shift.end}</p></div></div>
      {!absentOnly && (
        <>
          <Big icon="check" onClick={() => run(clockIn(e.id), `${firstName(e.name)}: пришёл в ${hm(now)}`)}>Пришёл сейчас, {hm(now)}</Big>
          <Sec icon="clock" onClick={() => open(<TimeSheet e={e} />)}>Пришёл в другое время</Sec>
        </>
      )}
      <h3 className="sect">Не вышел на смену</h3>
      {ABSENT.map((r) => <Sec key={r} className="between" onClick={() => run(markAbsent(e.id, r), `${firstName(e.name)}: не на смене`)}><span>{r}</span><Icon name="chev" /></Sec>)}
      <Note>За невыход смена не оплачивается. Баллы ставятся отдельно, если нужно.</Note>
    </>
  )
}

function Now() {
  const { nav } = useApp()
  const now = useNow()
  const team = useData(getTeam)
  if (!team) return null
  const n = (...s) => team.filter((e) => s.includes(e.status)).length
  const work = team.filter((e) => e.status !== 'off').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const rest = team.filter((e) => e.status === 'off')
  const med = team.filter((e) => e.medLeft <= 30)
  return (
    <>
      <div className="tri">
        <div className="st"><span className="k">На работе</span><span className="v">{n('on')}</span></div>
        <div className="st"><span className="k">На обеде</span><span className="v">{n('lunch')}</span></div>
        <div className="st"><span className="k">Не пришли</span><span className="v">{n('no', 'absent')}</span></div>
      </div>
      <Section title="Сегодня" count={work.length} />
      <Card>{work.map((e) => (
        <div className="arow pr" key={e.id}>
          <button type="button" onClick={() => nav(`/emp/${e.id}`)}>
            <Avatar name={e.name} />
            <span style={{ minWidth: 0 }}>
              <span className="t">{e.name}</span>
              <span className="tags"><StatusBadge status={e.status} /><span>{note(e, now)}</span></span>
            </span>
          </button>
          <QuickAct e={e} />
        </div>
      ))}</Card>
      {med.length > 0 && <><Section title="Медкнижки" /><Card>{med.map((e) => <Row key={e.id} icon="med" kind="wait" title={e.name} text={`осталось ${plural(e.medLeft, 'день', 'дня', 'дней')}`} onClick={() => nav(`/emp/${e.id}`)} />)}</Card></>}
      <Section title="Выходной" count={rest.length} />
      <Card>{rest.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={e.position} onClick={() => nav(`/emp/${e.id}`)} />)}</Card>
    </>
  )
}

/* ---------- график ---------- */

function Plan() {
  const { run, open } = useApp()
  const now = useNow()
  const today = isoDate(now)
  const [date, setDate] = useState(today)
  const plan = useData(() => getPlan(date), [date])
  const swaps = useData(getSwaps) || []
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i))
  if (!plan) return null
  return (
    <>
      {swaps.map((s) => (
        <Card key={s.id}>
          <div className="pad stack">
            <div><span className="t">{firstName(s.from.name)} просит замену</span><span className="d">{wdLong(s.date)}, {dm(s.date)}. {s.to ? `Свободен(на): ${firstName(s.to.name)}` : 'Свободных пока нет'}</span></div>
            <div className="duo2"><Sec icon="check" onClick={() => run(answerSwap(s.id, true), 'Замена одобрена')}>Одобрить</Sec><Sec icon="x" onClick={() => run(answerSwap(s.id, false), 'Замена не согласована')}>Отклонить</Sec></div>
          </div>
        </Card>
      ))}
      <div className="chips scroll">
        {days.map((d) => <button key={d} type="button" className={`day ${d === date ? 'on' : ''}`} aria-pressed={d === date} onClick={() => setDate(d)}><small>{wdShort(d)}</small>{Number(d.slice(8))}</button>)}
      </div>
      <Section title="Работают" count={plan.on.length} />
      <Card>{plan.on.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={e.position} end={`${e.shift.start}–${e.shift.end}`} noChevron onClick={date === today ? undefined : () => open(<PlanSheet e={e} date={date} works />)} />)}</Card>
      <Section title="Выходной" count={plan.off.length} />
      <Card>{plan.off.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={e.position} noChevron end={date === today ? null : <Icon name="plus" />} onClick={date === today ? undefined : () => open(<PlanSheet e={e} date={date} />)} />)}</Card>
      {date !== today && <Note>Нажмите на человека, чтобы поставить или убрать смену.</Note>}
    </>
  )
}

function PlanSheet({ e, date, works }) {
  const { run } = useApp()
  return (
    <>
      <div className="shh"><div><h2>{e.name}</h2><p>{wdLong(date)}, {dm(date)}</p></div></div>
      <Big icon={works ? 'moon' : 'check'} onClick={() => run(toggleShift(e.id, date), works ? 'Поставили выходной' : 'Смена добавлена')}>{works ? 'Сделать выходным' : `Поставить смену ${e.start}–${e.end}`}</Big>
    </>
  )
}

/* ---------- зарплата и премии ---------- */

function Pay() {
  const { role, nav, open } = useApp()
  const [m, setM] = useState(0)
  const p = useData(getPayroll)
  const pm = useData(() => (role === 'owner' ? getPayrollMonth(m) : Promise.resolve(null)), [m, role])
  if (role !== 'owner') {
    if (!p) return null
    return (
      <>
        <Card>{p.rows.map((r) => <Row key={r.id} avatar={r.name} title={r.name} text={r.position} end={<Points n={r.points} />} onClick={() => nav(`/emp/${r.id}`)} />)}</Card>
        <Sec icon="list" onClick={() => nav('/points')}>Список нарушений и похвал</Sec>
      </>
    )
  }
  if (!pm) return null
  const shifts = pm.rows.reduce((s, r) => s + r.worked, 0)
  return (
    <>
      <Segmented value={m} onChange={setM} items={[[0, 'Этот месяц'], [-1, 'Прошлый месяц']]} />
      <div className="hero">
        <span className="k">К выплате всем за {pm.month}</span>
        <span className="v">{rub(pm.total)}</span>
        <span className="cap"><span className="chip"><Icon name="users" />{plural(pm.rows.length, 'человек', 'человека', 'человек')}</span><span>{plural(shifts, 'смена', 'смены', 'смен')}{pm.advance ? `, аванс ${rub(pm.advance)} вычтен` : ''}</span></span>
      </div>
      <Section title="Каждому" count={m === 0 ? `по ${dm(pm.to)}` : `${dm(pm.from)}–${dm(pm.to)}`} />
      <Card>{pm.rows.map((r) => (
        <Row key={r.id} avatar={r.name} title={r.name} text={`${plural(r.worked, 'смена', 'смены', 'смен')} × ${rub(r.rate)}${r.missed ? `, не вышел: ${r.missed}` : ''}`} end={rub(r.total)} onClick={() => open(<PaySheet r={r} month={pm.month} />)} />
      ))}</Card>
      <Note icon="shield">Как считаем: смены × ставка + премия ± баллы − аванс. Премию нельзя снизить больше чем на 20%, программа это проверяет.</Note>
      <Sec icon="list" onClick={() => nav('/points')}>Список нарушений и похвал</Sec>
    </>
  )
}

function PaySheet({ r, month }) {
  const { nav } = useApp()
  return (
    <>
      <div className="shh"><div><h2>{r.name}</h2><p>{r.position}, {month}</p></div></div>
      <div className="amt">{rub(r.total)}</div>
      <div className="inset">
        <Kv k={`Смены: ${r.worked} × ${rub(r.rate)}`}>{rub(r.earned)}</Kv>
        <Kv k="Премия">{rub(r.bonus)}</Kv>
        <Kv k={`Баллы: ${signed(r.points)}`}>{r.adj > 0 ? '+' : ''}{rub(r.adj)}</Kv>
        {r.advance > 0 && <Kv k="Аванс выдан">−{rub(r.advance)}</Kv>}
        <Kv total k="К выплате">{rub(r.total)}</Kv>
      </div>
      {r.missed > 0 && <Note>Не вышел: {plural(r.missed, 'смена', 'смены', 'смен')}. За них не начислено.</Note>}
      {r.limited && <Note icon="shield">Сработал предел: премия снижена на {rub(r.limit)}, больше программа не даст.</Note>}
      <Sec icon="user" onClick={() => nav(`/emp/${r.id}`)}>Карточка сотрудника</Sec>
    </>
  )
}

/* ---------- карточка сотрудника ---------- */

export function Employee() {
  const { role, open, run, byName } = useApp()
  const { parts } = useRoute()
  const now = useNow()
  const e = useData(() => getEmployee(parts[1]), [parts[1]])
  const pm = useData(() => (role === 'owner' ? getPayrollMonth(0) : Promise.resolve(null)), [role])
  if (!e) return <Screen title="Сотрудник" />
  const today = isoDate(now)
  const r = pm && pm.rows.find((x) => x.id === e.id)
  const s = e.shift
  const plan = s && s.lunchPlan
  const movePlan = (d) => run(setLunchPlan(e.id, today, fromMin(Math.max(10 * 60, Math.min(21 * 60, toMin(plan || '14:00') + d)))), '')
  return (
    <Screen title="Сотрудник" primary={{ icon: 'star', text: 'Отметить баллы', onClick: () => open(<PointSheet empId={e.id} />) }} wide>
      <div className="line" style={{ padding: '0 4px' }}>
        <Avatar name={e.name} xl />
        <div><div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-.024em', lineHeight: 1.15 }}>{e.name}</div><div className="mut" style={{ margin: '2px 0 6px' }}>{e.position}{e.stationName ? `, ${e.stationName.toLowerCase()}` : ''}</div><StatusBadge status={e.status} /> <span className="mut" style={{ fontSize: 14.5 }}>{note(e, now)}</span></div>
      </div>
      <div className="tri">
        <div className="st"><span className="k">Смен</span><span className="v">{e.worked}</span><span className="s">за 30 дней</span></div>
        <div className="st"><span className="k">Часов</span><span className="v">{e.hours}</span><span className="s">без обеда</span></div>
        <div className="st"><span className="k">Опозданий</span><span className="v">{e.lateCount}</span><span className="s">за 30 дней</span></div>
      </div>
      {e.status === 'on' && (
        <div className="duo2">
          {!s.lunchMin ? <Sec icon="meal" onClick={() => run(startLunchBy(e.id, byName), 'Обед начат')}>Начать обед</Sec> : <Sec icon="clock" onClick={() => open(<TimeSheet e={e} />)}>Время</Sec>}
          <Sec icon="out" onClick={() => run(clockOut(e.id), 'Смена закончена')}>Ушёл</Sec>
        </div>
      )}
      {e.status === 'lunch' && <Sec icon="back" onClick={() => run(endLunchBy(e.id, byName), 'Обед закончен')}>Вернулся с обеда</Sec>}
      {(e.status === 'no' || e.status === 'plan') && (
        <div className="duo2">
          <Sec icon="check" onClick={() => run(clockIn(e.id), 'Отметили приход')}>Пришёл</Sec>
          <Sec icon="userx" onClick={() => open(<MarkSheet e={e} absentOnly />)}>Не вышел</Sec>
        </div>
      )}
      {e.status === 'absent' && <Sec icon="check" onClick={() => run(clockIn(e.id), 'Отметили приход')}>Всё-таки пришёл</Sec>}
      {s && ['on', 'no', 'plan'].includes(e.status) && !s.lunchMin && (
        <Card>
          <div className="row has-ic">
            <Tile icon="meal" />
            <span style={{ minWidth: 0 }}><span className="t">Обед сегодня</span><span className="d">{e.lunchLimit} минут</span></span>
            <Stepper small value={plan || '—'} onMinus={() => movePlan(-15)} onPlus={() => movePlan(15)} />
          </div>
        </Card>
      )}
      <div className="cols">
        <div className="stack">
          {r && (
            <>
              <Section title="К выплате" count={`${pm.month}, по ${dm(pm.to)}`} />
              <Card>
                <Kv k={`Смены: ${r.worked} × ${rub(r.rate)}`}>{rub(r.earned)}</Kv>
                <Kv k="Премия">{rub(r.bonus)}</Kv>
                <Kv k={`Баллы: ${signed(r.points)}`}><span className={r.adj > 0 ? 'up' : ''}>{r.adj > 0 ? '+' : ''}{rub(r.adj)}</span></Kv>
                {r.advance > 0 && <Kv k="Аванс выдан">−{rub(r.advance)}</Kv>}
                <Kv total k="Итого">{rub(r.total)}</Kv>
              </Card>
              <Note icon="shield">{r.limited ? `Сработал предел: премия снижена на ${rub(r.limit)}, больше программа не даст.` : `Премию можно снизить не больше чем на ${rub(r.limit)} (20%). Программа не даст перейти предел.`}</Note>
            </>
          )}
          <Card><Row icon="med" kind={e.medLeft <= 30 ? 'wait' : ''} title="Медкнижка" text={`до ${dm(e.medUntil)}.${e.medUntil.slice(0, 4)}`} end={plural(e.medLeft, 'день', 'дня', 'дней')} /></Card>
        </div>
        <div className="stack">
          <Section title="Отметки" count={e.marks.length} />
          <Card>
            {e.marks.map((m) => (
              <Row key={m.id} title={m.title} text={`${whenText(m.at, today)}, ${m.by}${m.comment ? `. ${m.comment}` : ''}`} end={<Points n={m.value} />}>
                {m.explain && <span className="d">Пояснение: {m.explain.toLowerCase()}</span>}
                {m.pic && <img className="thumb" src={m.pic} alt="Фото к отметке" style={{ marginTop: 6 }} />}
              </Row>
            ))}
            {!e.marks.length && <div className="pad mut">Пока нет отметок</div>}
          </Card>
          <Section title="Ближайшие смены" />
          <Card>{e.next.map((x) => <Row key={x.id} icon="cal" title={`${wdShort(x.date)}, ${dm(x.date)}`} text={x.lunchPlan ? `обед в ${x.lunchPlan}` : null} end={`${x.start}–${x.end}`} />)}</Card>
        </div>
      </div>
    </Screen>
  )
}

/* ---------- отметить баллы ---------- */

export function PointSheet({ empId: start }) {
  const { run, byName } = useApp()
  const team = useData(getTeam)
  const types = useData(getPointTypes)
  const cafe = useData(getCafe)
  const [empId, setEmp] = useState(start || null)
  const [kind, setKind] = useState('minus')
  const [type, setType] = useState(null)
  const [comment, setComment] = useState('')
  const [pic, setPic] = useState(null)
  if (!team || !types || !cafe) return null

  if (!empId) {
    const list = team.filter((e) => e.status !== 'off').concat(team.filter((e) => e.status === 'off'))
    return <><h2>Кому отметить?</h2><div className="card">{list.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={e.position} onClick={() => setEmp(e.id)} />)}</div></>
  }
  const e = team.find((x) => x.id === empId)
  const list = types.filter((t) => (kind === 'minus' ? t.value < 0 : t.value > 0))
  const t = types.find((x) => x.id === type)
  if (t) {
    return (
      <>
        <div className="shh"><div><h2>{t.title}</h2><p>{e.name}</p></div><Points n={t.value} /></div>
        <PhotoInput value={pic} onChange={setPic} label="Добавить фото" />
        <textarea className="ta" rows="1" placeholder="Комментарий, если нужно" value={comment} onChange={(x) => setComment(x.target.value)} />
        <Big icon="check" onClick={() => run(addPoint({ empId, typeId: t.id, comment: comment.trim(), pic, by: byName }), `${firstName(e.name)}: ${t.title.toLowerCase()}`)}>Отметить: {signed(t.value)}, {rub(t.value * cafe.pointPrice)}</Big>
        <Sec onClick={() => setType(null)}>Назад к списку</Sec>
      </>
    )
  }
  return (
    <>
      <div className="shh"><div><h2>{e.name}</h2><p>1 балл = {rub(cafe.pointPrice)} премии</p></div></div>
      <Segmented value={kind} onChange={setKind} items={[['minus', 'Снизить'], ['plus', 'Похвалить']]} />
      {list.map((x) => <Sec key={x.id} className="between" onClick={() => setType(x.id)}><span>{x.title}</span><Points n={x.value} /></Sec>)}
    </>
  )
}

/* ---------- список нарушений и похвал ---------- */

export function PointTypes() {
  const { run, role } = useApp()
  const types = useData(getPointTypes)
  const cafe = useData(getCafe)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('minus')
  if (!types || !cafe) return <Screen title="Баллы" />
  const owner = role === 'owner'
  const step = (t, d) => {
    const v = t.value + d
    if (v === 0 || Math.abs(v) > 5 || Math.sign(v) !== Math.sign(t.value)) return
    run(savePointType({ ...t, value: v }), '')
  }
  const list = (f) => (
    <Card>{types.filter(f).map((t) => (
      <div className="row" key={t.id}>
        <span style={{ minWidth: 0 }}><span className="t" style={{ overflowWrap: 'anywhere' }}>{t.title}</span></span>
        {owner ? (
          <span className="e" style={{ gap: 0 }}>
            <Stepper small value={signed(t.value)} onMinus={() => step(t, -1)} onPlus={() => step(t, 1)} />
            <button type="button" className="ck" style={{ width: 44 }} aria-label={`Убрать: ${t.title}`} onClick={() => run(deletePointType(t.id), 'Убрали из списка')}><Icon name="trash" /></button>
          </span>
        ) : <Points n={t.value} />}
      </div>
    ))}</Card>
  )
  const add = () => { run(savePointType({ title: title.trim(), value: kind === 'minus' ? -1 : 1 }), 'Добавили в список'); setTitle('') }
  return (
    <Screen title="Баллы" sub={`1 балл = ${rub(cafe.pointPrice)} премии`}>
      <Section title="Снижение премии" />
      {list((t) => t.value < 0)}
      <Section title="Похвала" />
      {list((t) => t.value > 0)}
      {owner && (
        <>
          <Section title="Добавить своё" />
          <Chips items={[['minus', 'Снижение'], ['plus', 'Похвала']]} value={kind} onChange={setKind} />
          <TextField value={title} onChange={setTitle} placeholder="Например: убрал склад" />
          {title.trim() && <Sec icon="plus" onClick={add}>Добавить</Sec>}
        </>
      )}
    </Screen>
  )
}
