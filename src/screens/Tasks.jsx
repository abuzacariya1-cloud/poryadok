// Задачи, чек-листы и журналы.
import { useState } from 'react'
import {
  ITEM_PRESETS, GROUPS as TEAMS, SKIP_REASONS, TASK_PRESETS, addTask, completeTask, deleteTemplate, getFridges, getJournal, getTasks, getTeam, getTemplates,
  reopenTask, saveTemplate, saveTemps, setTaskPhoto, skipTask,
} from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { back, swap, useRoute } from '../app/router.js'
import { useData, useNow } from '../hooks/useData.js'
import { dm, fromMin, hm, toMin, wdLong } from '../lib/time.js'
import { firstName, plural, qty, signed } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, PhotoInput, Segmented, Stepper, Switch, TextField } from '../components/controls.jsx'
import { Badge, Big, Card, Empty, Icon, Note, Row, Sec, Section } from '../components/ui.jsx'

/* ---------- одно дело ---------- */

function due(t, now) {
  if (t.status === 'done') return <Badge kind="done" icon="check">в {t.doneAt}</Badge>
  if (t.status === 'skip') return <Badge kind="off" icon="minusc">не сделано</Badge>
  if (t.status === 'late') return <Badge kind="late" icon="alert">просрочено</Badge>
  const left = toMin(t.until) - toMin(hm(now))
  return <Badge kind={left <= 120 ? 'wait' : 'done'} icon="clock">до {t.until}</Badge>
}

export function TaskCard({ t, showWho = true }) {
  const { run, open } = useApp()
  const now = useNow()
  const closed = t.status === 'done' || t.status === 'skip'
  const onCircle = () => {
    if (closed) return run(reopenTask(t.id), 'Вернули в работу')
    if (t.kind === 'temp') return open(<TempSheet />)
    if (t.photo && !t.pic) return open(<TaskSheet t={t} />)
    return run(completeTask(t.id), 'Сделано')
  }
  return (
    <div className={`tc ${closed ? 'dim' : ''}`}>
      <button type="button" className={`ck ${t.status === 'late' ? 'late-ring' : ''} ${t.status === 'skip' ? 'minus' : ''}`} aria-pressed={t.status === 'done'} aria-label={`${closed ? 'Вернуть в работу' : 'Сделано'}: ${t.title}`} onClick={onCircle}>
        <i><Icon name={t.status === 'skip' ? 'minus' : 'check'} className={t.status === 'done' ? 'pop' : ''} /></i>
      </button>
      <button type="button" className="body" onClick={() => open(<TaskSheet t={t} />)}>
        <span className="t">{t.title}</span>
        <span className="tags">
          {due(t, now)}
          <span>{showWho && firstName(t.who)}{t.status === 'skip' ? `${showWho ? ', ' : ''}${t.reason.toLowerCase()}` : t.photo && !closed ? `${showWho ? ', ' : ''}нужно фото` : ''}</span>
        </span>
      </button>
      <Icon name="chev" className="chv" />
    </div>
  )
}

export function TaskSheet({ t }) {
  const { run } = useApp()
  const [pic, setPic] = useState(t.pic)
  const [comment, setComment] = useState('')
  const [why, setWhy] = useState(false)
  const closed = t.status === 'done' || t.status === 'skip'
  const savePic = (p) => { setPic(p); setTaskPhoto(t.id, p) }
  return (
    <>
      <div className="shh">
        <div><h2>{t.title}</h2><p>{t.who}, до {t.until}</p></div>
        {t.status === 'late' && <Badge kind="late" icon="alert">просрочено</Badge>}
      </div>
      {t.status === 'skip' && <Note>Не сделано: {t.reason.toLowerCase()}{t.comment ? `. ${t.comment}` : ''}</Note>}
      {(t.photo || pic) && (closed ? pic && <div className="photo"><img src={pic} alt="Фото выполнения" /></div> : <PhotoInput value={pic} onChange={savePic} />)}
      {closed ? (
        <Sec icon="redo" onClick={() => run(reopenTask(t.id), 'Вернули в работу')}>Вернуть в работу</Sec>
      ) : why ? (
        <>
          <h3 className="sect">Почему не сделано</h3>
          <Chips items={SKIP_REASONS} value={null} onChange={(r) => run(skipTask(t.id, r, comment), 'Отметили причину')} />
          <textarea className="ta" rows="1" placeholder="Комментарий, если нужно" value={comment} onChange={(e) => setComment(e.target.value)} />
        </>
      ) : (
        <>
          {t.photo && !pic && <Note kind="wait" icon="cam">Сначала сделайте фото: так виднее, что всё готово.</Note>}
          <Big icon="check" disabled={t.photo && !pic} onClick={() => run(completeTask(t.id), 'Сделано')}>Сделано</Big>
          <Sec onClick={() => setWhy(true)}>Не получилось</Sec>
        </>
      )}
    </>
  )
}

/** Дела по группам: сначала срочное, остальное свёрнуто */
export function TaskGroups({ tasks, showWho }) {
  const now = useNow()
  const [openGroup, setOpenGroup] = useState({})
  const near = (t) => t.status === 'late' || (t.status === 'wait' && toMin(t.until) - toMin(hm(now)) <= 240)
  const main = tasks.filter(near)
  const groups = [
    ['later', 'Позже', tasks.filter((t) => t.status === 'wait' && !near(t))],
    ['skip', 'Не сделано', tasks.filter((t) => t.status === 'skip')],
    ['done', 'Сделано', tasks.filter((t) => t.status === 'done')],
  ]
  return (
    <>
      <div className="tl">{main.map((t) => <TaskCard key={t.id} t={t} showWho={showWho} />)}</div>
      {!main.length && <Empty title="Сейчас всё сделано">Ближайшие дела появятся здесь сами.</Empty>}
      {groups.map(([k, title, list]) => list.length > 0 && (
        <div key={k} className="stack">
          <Section title={`${title} · ${list.length}`} action={openGroup[k] ? 'Скрыть' : 'Показать'} onAction={() => setOpenGroup({ ...openGroup, [k]: !openGroup[k] })} />
          {openGroup[k] && <div className="tl">{list.map((t) => <TaskCard key={t.id} t={t} showWho={showWho} />)}</div>}
        </div>
      ))}
    </>
  )
}

/* ---------- раздел «Задачи» ---------- */

export default function Tasks() {
  const { open, nav } = useApp()
  const { parts } = useRoute()
  const tab = parts[1] || 'today'
  const tasks = useData(() => getTasks()) || []
  const left = tasks.filter((t) => t.status === 'late' || t.status === 'wait').length
  const primary = {
    today: { icon: 'plus', text: 'Новая задача', onClick: () => open(<NewTaskSheet />) },
    lists: { icon: 'plus', text: 'Новый чек-лист', onClick: () => nav('/template/new') },
    journal: { icon: 'temp', text: 'Записать температуру', onClick: () => open(<TempSheet />) },
  }[tab]
  return (
    <Screen title="Задачи" primary={primary}>
      <Segmented value={tab} onChange={(v) => swap(v === 'today' ? '/tasks' : `/tasks/${v}`)} items={[['today', 'Сегодня', left], ['lists', 'Чек-листы'], ['journal', 'Журналы']]} />
      {tab === 'today' && <TaskGroups tasks={tasks} showWho />}
      {tab === 'lists' && <Templates />}
      {tab === 'journal' && <Journal />}
    </Screen>
  )
}

function NewTaskSheet() {
  const { run, byName } = useApp()
  const now = useNow()
  const team = (useData(getTeam) || []).filter((e) => e.status !== 'off' && e.status !== 'gone')
  const [title, setTitle] = useState(TASK_PRESETS[0])
  const [own, setOwn] = useState('')
  const [who, setWho] = useState(null)
  const [photo, setPhoto] = useState(false)
  const start = Math.ceil((toMin(hm(now)) + 30) / 30) * 30
  const times = [0, 60, 120, 240].map((x) => Math.min(start + x, 23 * 60)).map(fromMin).filter((x, i, a) => a.indexOf(x) === i)
  const [until, setUntil] = useState(times[1] || times[0])
  const name = own.trim() || title
  const person = team.find((e) => e.id === who) || team[0]
  return (
    <>
      <h2>Новая задача</h2>
      <h3 className="sect">Что сделать</h3>
      <Chips items={TASK_PRESETS} value={own ? null : title} onChange={(v) => { setTitle(v); setOwn('') }} />
      <TextField value={own} onChange={setOwn} placeholder="Или напишите своё" />
      <h3 className="sect">Кому</h3>
      <Chips items={team.map((e) => [e.id, firstName(e.name)])} value={person?.id} onChange={setWho} />
      <h3 className="sect">До какого времени</h3>
      <Chips items={times} value={until} onChange={setUntil} />
      <div className="inset"><Switch on={photo} onChange={setPhoto}>Нужно фото</Switch></div>
      <Big icon="check" disabled={!person} onClick={() => run(addTask({ title: name, empId: person.id, until, photo, by: byName }), `Задача у ${firstName(person.name)} до ${until}`)}>
        Поставить{person ? `: ${firstName(person.name)}, до ${until}` : ''}
      </Big>
    </>
  )
}

/* ---------- чек-листы ---------- */

function Templates() {
  const { nav } = useApp()
  const list = useData(getTemplates)
  if (!list) return null
  return (
    <>
      <Card>{list.map((t) => <Row key={t.id} icon={t.icon} title={t.name} text={`${plural(t.items.length, 'пункт', 'пункта', 'пунктов')}, ${t.days.length ? t.days.map((d) => WD[d]).join(', ') : 'каждый день'}`} onClick={() => nav(`/template/${t.id}`)} />)}</Card>
      <Note>Дела на день появляются из чек-листов сами и достаются тем, кто на смене.</Note>
    </>
  )
}

const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

export function TemplateEditor() {
  const { parts } = useRoute()
  const list = useData(getTemplates)
  if (!list) return <Screen title="Чек-лист" />
  const found = list.find((t) => t.id === parts[1])
  return <Editor key={parts[1]} source={found || { id: null, name: '', icon: 'list', days: [], items: [] }} />
}

function Editor({ source }) {
  const { run, open, close } = useApp()
  const [tpl, setTpl] = useState(source)
  const changed = JSON.stringify(tpl) !== JSON.stringify(source)
  const setItem = (i, it) => setTpl((t) => ({ ...t, items: it ? t.items.map((x, k) => (k === i ? it : x)) : t.items.filter((_, k) => k !== i) }))
  const add = (text) => setTpl((t) => ({ ...t, items: [...t.items, { id: `new${Math.random()}`, text, group: 'Зал', until: '12:00', photo: false, kind: 'check' }] }))
  const toggleDay = (d) => setTpl((t) => ({ ...t, days: t.days.includes(d) ? t.days.filter((x) => x !== d) : [...t.days, d].sort() }))
  const save = async () => { await run(saveTemplate({ ...tpl, name: tpl.name.trim() || 'Мой чек-лист' }), 'Чек-лист сохранён'); back('/tasks/lists') }
  return (
    <Screen title={source.id ? source.name : 'Новый чек-лист'} primary={{ icon: 'check', text: 'Сохранить', onClick: save, disabled: !changed || !tpl.items.length }}>
      <TextField value={tpl.name} onChange={(name) => setTpl({ ...tpl, name })} placeholder="Название чек-листа" />
      <Section title="Когда" />
      <div className="chips">
        <button type="button" className={tpl.days.length ? '' : 'on'} onClick={() => setTpl({ ...tpl, days: [] })}>Каждый день</button>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className={tpl.days.includes(d) ? 'on' : ''} aria-pressed={tpl.days.includes(d)} onClick={() => toggleDay(d)}>{WD[d]}</button>)}
      </div>
      <Section title="Пункты" count={tpl.items.length} />
      {tpl.items.length > 0 && (
        <Card>{tpl.items.map((it, i) => (
          <Row key={it.id} title={it.text} text={`${it.group}, до ${it.until}${it.photo ? ', фото' : ''}`} onClick={() => open(<ItemSheet item={it} onSave={(x) => { setItem(i, x); close() }} />)} />
        ))}</Card>
      )}
      <Section title="Добавить" />
      <div className="chips">
        {ITEM_PRESETS.filter((x) => !tpl.items.some((i) => i.text === x)).map((x) => <button key={x} type="button" onClick={() => add(x)}><Icon name="plus" />{x}</button>)}
        <button type="button" onClick={() => open(<ItemSheet item={{ id: `new${Math.random()}`, text: '', group: 'Зал', until: '12:00', photo: false, kind: 'check' }} isNew onSave={(x) => { setTpl((t) => ({ ...t, items: [...t.items, x] })); close() }} />)}><Icon name="edit" />Свой пункт</button>
      </div>
      {source.id && <Sec className="danger" icon="trash" onClick={async () => { await run(deleteTemplate(source.id), 'Чек-лист удалён'); back('/tasks/lists') }}>Удалить чек-лист</Sec>}
    </Screen>
  )
}

function ItemSheet({ item, onSave, isNew }) {
  const [it, setIt] = useState(item)
  const shift = (d) => setIt({ ...it, until: fromMin(Math.max(0, Math.min(1410, toMin(it.until) + d))) })
  return (
    <>
      <h2>{isNew ? 'Новый пункт' : 'Пункт'}</h2>
      <TextField value={it.text} onChange={(text) => setIt({ ...it, text })} placeholder="Что сделать" />
      <h3 className="sect">Кто</h3>
      <Chips items={TEAMS} value={it.group} onChange={(group) => setIt({ ...it, group })} />
      <h3 className="sect">До какого времени</h3>
      <Stepper value={it.until} onMinus={() => shift(-30)} onPlus={() => shift(30)} />
      <div className="inset"><Switch on={it.photo} onChange={(photo) => setIt({ ...it, photo })}>Нужно фото</Switch></div>
      <Big icon="check" disabled={!it.text.trim()} onClick={() => onSave({ ...it, text: it.text.trim() })}>Готово</Big>
      {!isNew && <Sec className="danger" icon="trash" onClick={() => onSave(null)}>Убрать пункт</Sec>}
    </>
  )
}

/* ---------- журналы ---------- */

function Journal() {
  const { nav } = useApp()
  const fr = useData(getFridges)
  const j = useData(() => getJournal(1))
  if (!fr || !j) return null
  return (
    <>
      <Section title="Температура" />
      <Card>{fr.map((f) => <Row key={f.id} icon="temp" kind={f.ok ? 'done' : 'late'} title={f.name} text={`норма от ${signed(f.lo)} до ${signed(f.hi)}°`} end={f.last ? `${signed(f.last.v)}°` : '—'}>{!f.ok && <span className="tags"><Badge kind="late" icon="alert">вне нормы</Badge></span>}</Row>)}</Card>
      <Section title="Срок годности" count="2 дня и меньше" />
      {j.expiring.length ? <Card>{j.expiring.map((p) => <Row key={p.id} icon="clock" kind="wait" title={p.name} text={`осталось ${qty(p.q, p.unit)}`} end={plural(p.exp, 'день', 'дня', 'дней')} onClick={() => nav(`/product/${p.id}`)} />)}</Card> : <Empty title="Всё свежее">Скоропортящегося на исходе нет.</Empty>}
      <Card><Row icon="doc" title="Показать проверяющему" text="температура, сроки, медкнижки за 7 дней" onClick={() => nav('/inspector')} /></Card>
    </>
  )
}

export function TempSheet() {
  const { run, byName } = useApp()
  const fr = useData(getFridges)
  const [v, setV] = useState({})
  if (!fr) return null
  const val = (f) => (v[f.id] == null ? f.last?.v ?? f.lo : v[f.id])
  return (
    <>
      <div className="shh"><div><h2>Температура</h2><p>плюс и минус, если изменилась</p></div></div>
      <div className="card">{fr.map((f) => {
        const x = val(f)
        const ok = x >= f.lo && x <= f.hi
        return (
          <div className="row" key={f.id}>
            <span style={{ minWidth: 0 }}><span className="t">{f.name}</span><span className="tags">{ok ? <Badge kind="done" icon="check">в норме</Badge> : <Badge kind="late" icon="alert">норма {signed(f.lo)}…{signed(f.hi)}</Badge>}</span></span>
            <Stepper small value={`${signed(x)}°`} onMinus={() => setV({ ...v, [f.id]: x - 1 })} onPlus={() => setV({ ...v, [f.id]: x + 1 })} />
          </div>
        )
      })}</div>
      {fr.some((f) => { const x = val(f); return x < f.lo || x > f.hi }) && <Note kind="wait">Проверьте дверцу и предупредите управляющего: он получит уведомление.</Note>}
      <Big icon="check" onClick={() => run(saveTemps(Object.fromEntries(fr.map((f) => [f.id, val(f)])), byName), 'Температура записана')}>Записать</Big>
    </>
  )
}

export function Inspector() {
  const { say } = useApp()
  const j = useData(() => getJournal(7))
  if (!j) return <Screen title="Журнал" />
  const share = async () => {
    const text = `Журнал температур\n${j.days.map((d) => `${dm(d.date)}: ${d.rows.map(([t, r]) => `${t} ${j.fridges.map((f) => `${f.name} ${signed(r[f.id])}°`).join(', ')}`).join('; ')}`).join('\n')}`
    try {
      if (navigator.share) await navigator.share({ title: 'Журнал температур', text })
      else { await navigator.clipboard.writeText(text); say('Журнал скопирован') }
    } catch { /* человек передумал */ }
  }
  return (
    <Screen title="Журнал" sub="для проверки, 7 дней" primary={{ icon: 'share', text: 'Поделиться', onClick: share }} wide>
      <Section title="Температура, °C" />
      {j.days.map((d) => (
        <Card key={d.date}>
          <div className="pad" style={{ paddingBottom: 4, fontWeight: 600 }}>{dm(d.date)}, {wdLong(d.date)}</div>
          <div className="tblw">
            <table>
              <thead><tr><th>Время</th>{j.fridges.map((f) => <th key={f.id}>{f.name.split(' ')[0]}</th>)}</tr></thead>
              <tbody>{d.rows.map(([t, r]) => <tr key={t}><td>{t}</td>{j.fridges.map((f) => <td key={f.id} className={r[f.id] < f.lo || r[f.id] > f.hi ? 'bad' : ''}>{r[f.id] == null ? '—' : signed(r[f.id])}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Card>
      ))}
      <Section title="Медкнижки" />
      <Card>{j.med.map((e) => <Row key={e.id} icon="med" kind={e.left <= 30 ? 'wait' : ''} title={e.name} text={`до ${dm(e.until)}.${e.until.slice(0, 4)}`} end={plural(e.left, 'день', 'дня', 'дней')} />)}</Card>
      <Note>Журнал собирается сам из отметок сотрудников.</Note>
    </Screen>
  )
}

/** Чек-лист повара и задачи официанта */
export function Check() {
  const { empId, role, open } = useApp()
  const tasks = useData(() => getTasks({ empId }), [empId])
  if (!tasks) return <Screen title="Задачи" />
  return (
    <Screen title={role === 'cook' ? 'Чек-лист' : 'Задачи'} sub={`сделано ${tasks.filter((t) => t.status === 'done').length} из ${tasks.length}`}>
      <TaskGroups tasks={tasks} showWho={false} />
      {role === 'cook' && <Card><Row icon="temp" title="Записать температуру" text="все холодильники сразу" onClick={() => open(<TempSheet />)} /></Card>}
    </Screen>
  )
}
