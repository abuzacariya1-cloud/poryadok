// «Ещё»: все разделы и один поиск на всё.
import { useState } from 'react'
import { search } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { groupsFor } from '../app/roles.js'
import { useData } from '../hooks/useData.js'
import { qty, rub } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { SearchField } from '../components/controls.jsx'
import { Card, Empty, Row, STATUS, Section } from '../components/ui.jsx'

export default function More() {
  const { nav, role } = useApp()
  const [q, setQ] = useState('')
  const found = useData(() => search(q), [q])
  const text = q.trim().toLowerCase()
  const GROUPS = groupsFor(role)

  let body
  if (!text) {
    body = GROUPS.map(([title, rows]) => (
      <div className="stack" key={title}>
        <Section title={title} />
        <Card>{rows.map(([p, label, icon, hint]) => <Row key={p} icon={icon} title={label} text={hint} onClick={() => nav(p)} />)}</Card>
      </div>
    ))
  } else {
    const all = [...GROUPS.flatMap((g) => g[1]), ['/tasks', 'Задачи', 'list', ''], ['/tasks/lists', 'Чек-листы', 'list', ''], ['/staff/plan', 'График и замены', 'cal', ''], ['/count', 'Пересчёт склада', 'redo', ''], ...(role === 'owner' ? [['/money', 'Финансы', 'wal', ''], ['/money/cash', 'Сверка кассы', 'wal', '']] : [])]
    const sections = all.filter((x) => x[1].toLowerCase().includes(text)).slice(0, 5)
    const f = found || { products: [], people: [], dishes: [] }
    const none = !sections.length && !f.products.length && !f.people.length && !f.dishes.length
    body = (
      <>
        {sections.length > 0 && <><Section title="Разделы" /><Card>{sections.map(([p, label, icon]) => <Row key={p} icon={icon} title={label} onClick={() => nav(p)} />)}</Card></>}
        {f.products.length > 0 && <><Section title="Продукты" /><Card>{f.products.map((p) => <Row key={p.id} icon="box" title={p.name} text={p.zero ? 'закончилось' : p.low ? 'мало' : 'хватает'} end={qty(p.q, p.unit)} onClick={() => nav(`/product/${p.id}`)} />)}</Card></>}
        {f.people.length > 0 && <><Section title="Сотрудники" /><Card>{f.people.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={`${e.position}, ${STATUS[e.status][2].toLowerCase()}`} onClick={() => nav(`/emp/${e.id}`)} />)}</Card></>}
        {f.dishes.length > 0 && <><Section title="Блюда" /><Card>{f.dishes.map((x) => <Row key={x.id} icon="book" title={x.name} text={x.stopped ? 'на стопе' : 'доступно'} end={rub(x.price)} onClick={() => nav(x.stopped ? '/stock/stop' : '/menu')} />)}</Card></>}
        {none && found !== undefined && <Empty icon="search" title="Ничего не нашли">Попробуйте: лосось, Кирилл, касса</Empty>}
      </>
    )
  }

  return (
    <Screen title="Ещё">
      <SearchField value={q} onChange={setQ} placeholder="Продукт, сотрудник, раздел" />
      {body}
    </Screen>
  )
}
