// Дела руководства, цеха (задачи и замечания), правила кафе.
import { useState } from 'react'
import { ackRules, addStationNote, addStationTask, addTodo, deleteTodo, getRules, getStation, getStations, getTodos, toggleTodo } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { isBoss } from '../app/roles.js'
import { useRoute } from '../app/router.js'
import { useData, useNow } from '../hooks/useData.js'
import { addDays, dm, fromMin, hm, isoDate, toMin, whenText } from '../lib/time.js'
import { firstName, plural } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, PhotoInput, Segmented, TextField } from '../components/controls.jsx'
import { Badge, Big, Card, Empty, Icon, Note, Row, Sec, Section, Tile } from '../components/ui.jsx'
import { TaskCard } from './Tasks.jsx'

/* ==================== дела руководства ==================== */

const KINDS = { buy: ['Купить', 'cart', 'info'], fix: ['Починить', 'redo', 'wait'], do: ['Сделать', 'check', 'done'], issue: ['Недостаток', 'alert', 'late'] }
const PRESETS = { buy: ['Подносы', 'Салфетки', 'Моющее средство', 'Лампочки'], fix: ['Кофемашина', 'Холодильник', 'Кран на кухне', 'Терминал оплаты'], do: ['Обновить меню', 'Провести собрание', 'Позвонить поставщику'], issue: ['Сквозняк в зале', 'Шумит вытяжка', 'Мало посадочных мест'] }

export function Todos() {
  const { run, open, role } = useApp()
  const now = useNow()
  const list = useData(getTodos)
  const [tab, setTab] = useState('open')
  if (!list) return <Screen title="Дела руководства" />
  const today = isoDate(now)
  const shown = list.filter((t) => (tab === 'open' ? !t.done : t.done))
  const whoText = (w) => (w === role ? 'мне' : w === 'owner' ? 'владельцу' : 'управляющему')
  return (
    <Screen title="Дела руководства" sub="купить, починить, недостатки" primary={{ icon: 'plus', text: 'Новое дело', onClick: () => open(<TodoSheet />) }}>
      <Segmented value={tab} onChange={setTab} items={[['open', 'Открытые', list.filter((t) => !t.done).length], ['done', 'Сделано']]} />
      <div className="tl">
        {shown.map((t) => (
          <div key={t.id} className={`tc ${t.done ? 'dim' : ''}`}>
            <button type="button" className={`ck ${t.due && t.due < today && !t.done ? 'late-ring' : ''}`} aria-pressed={!!t.done} aria-label={`${t.done ? 'Вернуть' : 'Сделано'}: ${t.text}`} onClick={() => run(toggleTodo(t.id), t.done ? 'Вернули в работу' : 'Сделано')}><i><Icon name="check" /></i></button>
            <div className="body">
              <span className="t">{t.text}</span>
              <span className="tags"><Badge kind={KINDS[t.kind][2]} icon={KINDS[t.kind][1]}>{KINDS[t.kind][0]}</Badge><span>{whoText(t.who)}{t.due ? `, ${t.due === today ? 'сегодня' : t.due < today ? `просрочено с ${dm(t.due)}` : `до ${dm(t.due)}`}` : ''}</span></span>
            </div>
            <button type="button" className="ck" aria-label={`Удалить: ${t.text}`} onClick={() => run(deleteTodo(t.id), 'Удалено')}><Icon name="trash" /></button>
          </div>
        ))}
      </div>
      {!shown.length && <Empty title={tab === 'open' ? 'Все дела сделаны' : 'Пока ничего не сделано'}>{tab === 'open' ? 'Запишите, что нужно купить или починить.' : ''}</Empty>}
    </Screen>
  )
}

function TodoSheet() {
  const { run, role } = useApp()
  const now = useNow()
  const today = isoDate(now)
  const [kind, setKind] = useState('buy')
  const [text, setText] = useState('')
  const [who, setWho] = useState(role === 'owner' ? 'manager' : 'manager')
  const [due, setDue] = useState(addDays(today, 1))
  return (
    <>
      <h2>Новое дело</h2>
      <Chips items={Object.entries(KINDS).map(([k, v]) => [k, v[0]])} value={kind} onChange={(k) => { setKind(k); setText('') }} />
      <div className="chips">{PRESETS[kind].map((p) => <button key={p} type="button" className={text === p ? 'on' : ''} onClick={() => setText(p)}>{p}</button>)}</div>
      <TextField value={text} onChange={setText} placeholder="Что именно" />
      <h3 className="sect">Кто сделает</h3>
      <Chips items={role === 'owner' ? [['manager', 'Управляющий'], ['owner', 'Я сам']] : [['manager', 'Я сам'], ['owner', 'Владелец']]} value={who} onChange={setWho} />
      <h3 className="sect">Срок</h3>
      <Chips items={[[today, 'Сегодня'], [addDays(today, 1), 'Завтра'], [addDays(today, 7), 'За неделю'], [null, 'Без срока']]} value={due} onChange={setDue} />
      <Big icon="check" disabled={!text.trim()} onClick={() => run(addTodo({ kind, text: text.trim(), who, due }), 'Дело записано')}>Записать</Big>
    </>
  )
}

/* ==================== цеха ==================== */

export function Stations() {
  const { nav } = useApp()
  const list = useData(getStations)
  if (!list) return <Screen title="Цеха" />
  return (
    <Screen title="Цеха" sub="задачи и замечания на сегодня">
      <Card>{list.map((s) => {
        const bad = s.notes.filter((n) => n.kind === 'bad').length
        const good = s.notes.filter((n) => n.kind === 'good').length
        return (
          <Row key={s.id} icon="users" title={s.name} text={s.members.map(firstName).join(', ') || 'никого'} onClick={() => nav(`/station/${s.id}`)}>
            {(bad || good || s.tasks.length) > 0 && <span className="tags">{bad > 0 && <Badge kind="wait" icon="alert">{bad}</Badge>}{good > 0 && <Badge kind="done" icon="star">{good}</Badge>}{s.tasks.length > 0 && <span>{plural(s.tasks.length, 'задача', 'задачи', 'задач')}</span>}</span>}
          </Row>
        )
      })}</Card>
      <Note>Замечания и задачи видят все сотрудники цеха на экране «Смена».</Note>
    </Screen>
  )
}

export function Station() {
  const { parts } = useRoute()
  const { open } = useApp()
  const now = useNow()
  const s = useData(() => getStation(parts[1]), [parts[1]])
  if (!s) return <Screen title="Цех" />
  return (
    <Screen title={s.name} sub={s.members.map((e) => firstName(e.name)).join(', ')} primary={{ icon: 'plus', text: 'Замечание или задача', onClick: () => open(<NoteSheet stationId={s.id} />) }}>
      <Section title="Задачи цеху" count={s.tasks.length || null} />
      {s.tasks.length ? <div className="tl">{s.tasks.map((t) => <TaskCard key={t.id} t={t} showWho={false} />)}</div> : <Card className="pad mut">Задач на сегодня нет</Card>}
      <Section title="Замечания" />
      {s.notes.length ? <Card>{s.notes.map((n) => <NoteRow key={n.id} n={n} today={isoDate(now)} />)}</Card> : <Empty icon="star" title="Замечаний нет">Похвалите или подскажите, что исправить.</Empty>}
    </Screen>
  )
}

export const NoteRow = ({ n, today }) => (
  <Row icon={n.kind === 'good' ? 'star' : 'alert'} kind={n.kind === 'good' ? 'done' : 'wait'} title={n.text} text={`${n.by}, ${whenText(n.at, today)}`}>
    {n.pic && <img className="thumb" src={n.pic} alt="Фото к замечанию" style={{ marginTop: 6 }} />}
  </Row>
)

function NoteSheet({ stationId }) {
  const { run, byName } = useApp()
  const now = useNow()
  const [kind, setKind] = useState('bad')
  const [text, setText] = useState('')
  const [pic, setPic] = useState(null)
  const base = Math.ceil((toMin(hm(now)) + 30) / 30) * 30
  const times = [0, 60, 120, 240].map((x) => fromMin(Math.min(base + x, 23 * 60)))
  const [until, setUntil] = useState(times[1])
  const presets = { good: ['Отличная подача', 'Гости хвалили', 'Быстро и чисто'], bad: ['Долго отдавали блюдо', 'Грязно на рабочем месте', 'Блюдо вернули'], task: ['Сделать заготовки к банкету', 'Генеральная уборка цеха', 'Проверить сроки годности'] }[kind]
  const save = () => (kind === 'task'
    ? run(addStationTask({ stationId, title: text.trim(), until, by: byName }), 'Задача отправлена цеху')
    : run(addStationNote({ stationId, kind, text: text.trim(), pic, by: byName }), 'Замечание отправлено цеху'))
  return (
    <>
      <h2>Цеху</h2>
      <Segmented value={kind} onChange={(k) => { setKind(k); setText('') }} items={[['good', 'Хорошо'], ['bad', 'Что не так'], ['task', 'Задача']]} />
      <div className="chips">{presets.map((p) => <button key={p} type="button" className={text === p ? 'on' : ''} onClick={() => setText(p)}>{p}</button>)}</div>
      <TextField value={text} onChange={setText} placeholder="Своими словами" />
      {kind === 'task' ? <><h3 className="sect">До какого времени</h3><Chips items={times} value={until} onChange={setUntil} /></> : <PhotoInput value={pic} onChange={setPic} label="Добавить фото" />}
      <Big icon="send" disabled={!text.trim()} onClick={save}>Отправить цеху</Big>
    </>
  )
}

/* ==================== правила кафе ==================== */

export function Rules() {
  const { role, empId, run, nav } = useApp()
  const r = useData(() => getRules(empId), [empId])
  if (!r) return <Screen title="Правила кафе" />
  const boss = isBoss(role)
  const primary = !boss && !r.mine ? { icon: 'check', text: 'Ознакомился', onClick: () => run(ackRules(empId), 'Спасибо! Отметили') } : boss ? { icon: 'edit', text: 'Изменить правила', onClick: () => nav('/admin/rules') } : null
  return (
    <Screen title="Правила кафе" sub={plural(r.count, 'правило', 'правила', 'правил')} primary={primary}>
      {!boss && (r.mine ? <Note kind="done" icon="okc">Вы ознакомились с правилами.</Note> : <Note kind="wait" icon="book">Прочитайте правила и нажмите «Ознакомился» внизу.</Note>)}
      {boss && <Card><Row icon="users" title={`Ознакомились: ${r.acked} из ${r.team.length}`} text={r.team.filter((t) => !t.ok).map((t) => firstName(t.name)).join(', ') ? `ещё не прочитали: ${r.team.filter((t) => !t.ok).map((t) => firstName(t.name)).join(', ')}` : 'все прочитали'} /></Card>}
      {r.cats.map(([cat, list]) => (
        <div className="stack" key={cat}>
          <Section title={cat} />
          <Card>{list.map((x, i) => <div className="row has-ic rule" key={x.id}><Tile icon="check" /><span className="t" style={{ fontWeight: 500 }}>{x.text}</span><span /></div>)}</Card>
        </div>
      ))}
    </Screen>
  )
}
