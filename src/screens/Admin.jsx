// Панель управления: сотрудники, цеха, меню, продукты, правила, настройки кафе.
import { useState } from 'react'
import {
  DISH_CATS, GROUPS as TEAMS, PRODUCT_CATS, archiveEmployee, deleteDish, deleteProduct, deleteRule, deleteStation, getAllEmployees, getCafe, getDishes,
  getProducts, getRules, getStations, getSuppliers, saveCafe, saveDish, saveEmployee, saveProduct, saveRule, saveStation,
} from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { back, useRoute } from '../app/router.js'
import { useData } from '../hooks/useData.js'
import { fromMin, toMin } from '../lib/time.js'
import { qty, rub } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { Chips, Stepper, TextField } from '../components/controls.jsx'
import { Big, Card, Note, Row, Sec, Section } from '../components/ui.jsx'

export default function Admin() {
  const { nav } = useApp()
  const { parts } = useRoute()
  const sub = parts[1]
  if (sub === 'staff') return <StaffList />
  if (sub === 'emp') return <EmployeeEdit id={parts[2]} />
  if (sub === 'stations') return <StationsEdit />
  if (sub === 'menu') return <MenuList />
  if (sub === 'dish') return <DishEdit id={parts[2]} />
  if (sub === 'products') return <ProductList />
  if (sub === 'product') return <ProductEdit id={parts[2]} />
  if (sub === 'rules') return <RulesEdit />
  if (sub === 'cafe') return <CafeEdit />
  const G = [
    ['Люди', [['/admin/staff', 'Сотрудники', 'users', 'добавить, ставка, смена, обед'], ['/admin/stations', 'Цеха', 'users', 'мангал, салаты, первые блюда']]],
    ['Меню и склад', [['/admin/menu', 'Блюда', 'book', 'название, цена, раздел меню'], ['/admin/products', 'Продукты склада', 'box', 'единицы, минимум, цена']]],
    ['Порядок работы', [['/tasks/lists', 'Чек-листы', 'list', 'пункты и время'], ['/admin/rules', 'Правила кафе', 'book', 'что нельзя и что обязательно'], ['/points', 'Нарушения и похвала', 'star', 'баллы и их цена']]],
    ['Кафе', [['/admin/cafe', 'Настройки', 'home', 'название, обед, приём заявок']]],
  ]
  return (
    <Screen title="Управление" sub="тексты, списки и настройки">
      {G.map(([title, rows]) => (
        <div className="stack" key={title}>
          <Section title={title} />
          <Card>{rows.map(([p, label, icon, hint]) => <Row key={p} icon={icon} title={label} text={hint} onClick={() => nav(p)} />)}</Card>
        </div>
      ))}
    </Screen>
  )
}

/* ---------- сотрудники ---------- */

function StaffList() {
  const { nav, role } = useApp()
  const list = useData(getAllEmployees) || []
  return (
    <Screen title="Сотрудники" sub="управление списком" primary={{ icon: 'plus', text: 'Добавить сотрудника', onClick: () => nav('/admin/emp/new') }}>
      <Card>{list.map((e) => <Row key={e.id} avatar={e.name} title={e.name} text={role === 'owner' ? `${e.position}, ${rub(e.rate)} за смену` : e.position} onClick={() => nav(`/admin/emp/${e.id}`)} />)}</Card>
    </Screen>
  )
}

const ROLES_APP = [['cook', 'Кухня'], ['waiter', 'Зал и бар'], ['manager', 'Управляющий'], ['other', 'Без приложения']]

function EmployeeEdit({ id }) {
  const list = useData(getAllEmployees)
  const stations = useData(getStations) || []
  if (!list) return <Screen title="Сотрудник" />
  const found = list.find((e) => e.id === id)
  const blank = { id: null, name: '', position: '', group: 'Зал', appRole: 'waiter', station: null, rate: 3300, bonus: 10000, start: '10:00', end: '22:00', lunch: '15:00' }
  return <EmployeeForm key={id} source={found || blank} stations={stations} />
}

function EmployeeForm({ source, stations }) {
  const { run, role } = useApp()
  const [e, setE] = useState(source)
  const set = (p) => setE((x) => ({ ...x, ...p }))
  const t = (k, d) => set({ [k]: fromMin(Math.max(0, Math.min(23 * 60 + 30, toMin(e[k]) + d))) })
  const ok = e.name.trim().split(' ').length >= 1 && e.name.trim() && e.position.trim()
  const save = async () => { await run(saveEmployee({ ...e, name: e.name.trim(), position: e.position.trim() }), 'Сохранено'); back('/admin/staff') }
  return (
    <Screen title={source.id ? source.name : 'Новый сотрудник'} primary={{ icon: 'check', text: 'Сохранить', onClick: save, disabled: !ok }}>
      <TextField value={e.name} onChange={(name) => set({ name })} placeholder="Имя и фамилия" />
      <TextField value={e.position} onChange={(position) => set({ position })} placeholder="Должность: повар, официант…" />
      <Section title="Где работает" />
      <Chips items={TEAMS} value={e.group} onChange={(group) => set({ group })} />
      <Chips items={[[null, 'Без цеха'], ...stations.map((s) => [s.id, s.name])]} value={e.station} onChange={(station) => set({ station })} />
      <Section title="Приложение" />
      <Chips items={ROLES_APP} value={e.appRole} onChange={(appRole) => set({ appRole })} />
      <Section title={role === 'owner' ? 'Деньги и время' : 'Время'} />
      <Card>
        {role === 'owner' && <div className="row"><span className="t">За смену</span><Stepper small value={rub(e.rate)} onMinus={() => set({ rate: Math.max(500, e.rate - 100) })} onPlus={() => set({ rate: e.rate + 100 })} /></div>}
        {role === 'owner' && <div className="row"><span className="t">Премия в месяц</span><Stepper small value={rub(e.bonus)} onMinus={() => set({ bonus: Math.max(0, e.bonus - 1000) })} onPlus={() => set({ bonus: e.bonus + 1000 })} /></div>}
        <div className="row"><span className="t">Смена с</span><Stepper small value={e.start} onMinus={() => t('start', -30)} onPlus={() => t('start', 30)} /></div>
        <div className="row"><span className="t">Смена до</span><Stepper small value={e.end} onMinus={() => t('end', -30)} onPlus={() => t('end', 30)} /></div>
        <div className="row"><span className="t">Обед в</span><Stepper small value={e.lunch} onMinus={() => t('lunch', -30)} onPlus={() => t('lunch', 30)} /></div>
      </Card>
      {source.id && <Sec className="danger" icon="trash" onClick={async () => { await run(archiveEmployee(source.id), 'Сотрудник убран из списка'); back('/admin/staff') }}>Убрать из списка</Sec>}
    </Screen>
  )
}

/* ---------- цеха ---------- */

function StationsEdit() {
  const { run, open, close } = useApp()
  const list = useData(getStations) || []
  const edit = (s) => open(<NameSheet title={s ? 'Цех' : 'Новый цех'} value={s ? s.name : ''} onSave={(name) => run(saveStation({ ...(s || {}), name }), 'Сохранено')} onDelete={s ? () => run(deleteStation(s.id), 'Цех удалён') : null} />)
  return (
    <Screen title="Цеха" primary={{ icon: 'plus', text: 'Добавить цех', onClick: () => edit(null) }}>
      <Card>{list.map((s) => <Row key={s.id} icon="users" title={s.name} text={s.members.join(', ') || 'никого'} onClick={() => edit(s)} />)}</Card>
      <Note>Людей в цех добавляют в карточке сотрудника.</Note>
    </Screen>
  )
}

function NameSheet({ title, value, onSave, onDelete, placeholder = 'Название' }) {
  const [v, setV] = useState(value)
  return (
    <>
      <h2>{title}</h2>
      <TextField value={v} onChange={setV} placeholder={placeholder} />
      <Big icon="check" disabled={!v.trim()} onClick={() => onSave(v.trim())}>Сохранить</Big>
      {onDelete && <Sec className="danger" icon="trash" onClick={onDelete}>Удалить</Sec>}
    </>
  )
}

/* ---------- блюда ---------- */

function MenuList() {
  const { nav } = useApp()
  const list = useData(getDishes) || []
  return (
    <Screen title="Блюда" sub={`${list.length} в меню`} primary={{ icon: 'plus', text: 'Добавить блюдо', onClick: () => nav('/admin/dish/new') }}>
      {DISH_CATS.map((c) => (
        <div className="stack" key={c}>
          <Section title={c} />
          <Card>{list.filter((d) => d.cat === c).map((d) => <Row key={d.id} title={d.name} end={rub(d.price)} onClick={() => nav(`/admin/dish/${d.id}`)} />)}</Card>
        </div>
      ))}
    </Screen>
  )
}

function DishEdit({ id }) {
  const list = useData(getDishes)
  const products = useData(getProducts)
  if (!list || !products) return <Screen title="Блюдо" />
  const found = list.find((d) => d.id === id)
  return <DishForm key={id} source={found || { id: null, name: '', cat: DISH_CATS[0], price: 400, productId: null }} products={products} />
}

function DishForm({ source, products }) {
  const { run } = useApp()
  const [d, setD] = useState(source)
  const set = (p) => setD((x) => ({ ...x, ...p }))
  const [q, setQ] = useState('')
  const linked = products.find((p) => p.id === d.productId)
  const found = q.trim() ? products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 4) : []
  const save = async () => { await run(saveDish({ ...d, name: d.name.trim() }), 'Сохранено'); back('/admin/menu') }
  return (
    <Screen title={source.id ? source.name : 'Новое блюдо'} primary={{ icon: 'check', text: 'Сохранить', onClick: save, disabled: !d.name.trim() }}>
      <TextField value={d.name} onChange={(name) => set({ name })} placeholder="Название блюда" />
      <Section title="Раздел меню" />
      <Chips items={DISH_CATS} value={d.cat} onChange={(cat) => set({ cat })} />
      <Card><div className="row"><span className="t">Цена</span><Stepper small value={rub(d.price)} onMinus={() => set({ price: Math.max(10, d.price - 10) })} onPlus={() => set({ price: d.price + 10 })} /></div></Card>
      <Section title="Главный продукт" count={linked ? linked.name : 'не выбран'} />
      <TextField value={q} onChange={setQ} placeholder="Найти продукт: при стопе предложим его заказать" />
      {found.length > 0 && <Chips items={found.map((p) => [p.id, p.name])} value={d.productId} onChange={(productId) => { set({ productId }); setQ('') }} />}
      {source.id && <Sec className="danger" icon="trash" onClick={async () => { await run(deleteDish(source.id), 'Блюдо удалено'); back('/admin/menu') }}>Удалить блюдо</Sec>}
    </Screen>
  )
}

/* ---------- продукты ---------- */

function ProductList() {
  const { nav } = useApp()
  const list = useData(getProducts) || []
  return (
    <Screen title="Продукты склада" sub={`${list.length} позиций`} primary={{ icon: 'plus', text: 'Добавить продукт', onClick: () => nav('/admin/product/new') }}>
      {PRODUCT_CATS.map((c) => (
        <div className="stack" key={c}>
          <Section title={c} />
          <Card>{list.filter((p) => p.cat === c).map((p) => <Row key={p.id} title={p.name} text={`минимум ${qty(p.min, p.unit)}, ${p.supplier}`} end={rub(p.price)} onClick={() => nav(`/admin/product/${p.id}`)} />)}</Card>
        </div>
      ))}
    </Screen>
  )
}

function ProductEdit({ id }) {
  const list = useData(getProducts)
  const sups = useData(getSuppliers)
  if (!list || !sups) return <Screen title="Продукт" />
  const found = list.find((p) => p.id === id)
  return <ProductForm key={id} source={found || { id: null, name: '', cat: PRODUCT_CATS[0], unit: 'кг', min: 2, norm: 6, price: 300, supplier: sups[0].name }} sups={sups} />
}

function ProductForm({ source, sups }) {
  const { run } = useApp()
  const [p, setP] = useState(source)
  const set = (x) => setP((y) => ({ ...y, ...x }))
  const st = p.unit === 'шт' ? 10 : 1
  const save = async () => { await run(saveProduct({ ...p, name: p.name.trim() }), 'Сохранено'); back('/admin/products') }
  return (
    <Screen title={source.id ? source.name : 'Новый продукт'} primary={{ icon: 'check', text: 'Сохранить', onClick: save, disabled: !p.name.trim() }}>
      <TextField value={p.name} onChange={(name) => set({ name })} placeholder="Название продукта" />
      <Section title="Группа" />
      <Chips items={PRODUCT_CATS} value={p.cat} onChange={(cat) => set({ cat })} />
      <Section title="Единица" />
      <Chips items={['кг', 'л', 'шт']} value={p.unit} onChange={(unit) => set({ unit })} />
      <Card>
        <div className="row"><span className="t">Минимум</span><Stepper small value={qty(p.min, p.unit)} onMinus={() => set({ min: Math.max(0, p.min - st) })} onPlus={() => set({ min: p.min + st })} /></div>
        <div className="row"><span className="t">Обычно держим</span><Stepper small value={qty(p.norm, p.unit)} onMinus={() => set({ norm: Math.max(p.min, p.norm - st) })} onPlus={() => set({ norm: p.norm + st })} /></div>
        <div className="row"><span className="t">Цена</span><Stepper small value={rub(p.price)} onMinus={() => set({ price: Math.max(1, p.price - 10) })} onPlus={() => set({ price: p.price + 10 })} /></div>
      </Card>
      <Section title="Поставщик" />
      <Chips items={sups.map((s) => s.name)} value={p.supplier} onChange={(supplier) => set({ supplier })} />
      {source.id && <Sec className="danger" icon="trash" onClick={async () => { await run(deleteProduct(source.id), 'Продукт удалён'); back('/admin/products') }}>Удалить продукт</Sec>}
    </Screen>
  )
}

/* ---------- правила ---------- */

const RULE_CATS = ['Время', 'Внешний вид', 'Зал', 'Кухня', 'Общие']

function RulesEdit() {
  const { run, open } = useApp()
  const r = useData(() => getRules(null))
  if (!r) return <Screen title="Правила кафе" />
  const edit = (x) => open(<RuleSheet rule={x} onSave={(v) => run(saveRule(v), 'Правила обновлены, команда получит уведомление')} onDelete={x ? () => run(deleteRule(x.id), 'Правило удалено') : null} />)
  return (
    <Screen title="Правила кафе" sub="после изменения все снова отметят «Ознакомился»" primary={{ icon: 'plus', text: 'Добавить правило', onClick: () => edit(null) }}>
      {r.cats.map(([cat, list]) => (
        <div className="stack" key={cat}>
          <Section title={cat} />
          <Card>{list.map((x) => <Row key={x.id} title={x.text} onClick={() => edit(x)} />)}</Card>
        </div>
      ))}
    </Screen>
  )
}

function RuleSheet({ rule, onSave, onDelete }) {
  const [v, setV] = useState(rule || { id: null, cat: 'Общие', text: '' })
  return (
    <>
      <h2>{rule ? 'Правило' : 'Новое правило'}</h2>
      <Chips items={RULE_CATS} value={v.cat} onChange={(cat) => setV({ ...v, cat })} />
      <textarea className="ta" rows="3" placeholder="Например: телефон в зале не доставать" value={v.text} onChange={(e) => setV({ ...v, text: e.target.value })} />
      <Big icon="check" disabled={!v.text.trim()} onClick={() => onSave({ ...v, text: v.text.trim() })}>Сохранить</Big>
      {onDelete && <Sec className="danger" icon="trash" onClick={onDelete}>Удалить</Sec>}
    </>
  )
}

/* ---------- настройки кафе ---------- */

function CafeEdit() {
  const cafe = useData(getCafe)
  if (!cafe) return <Screen title="Настройки" />
  return <CafeForm source={cafe} />
}

function CafeForm({ source }) {
  const { run } = useApp()
  const [c, setC] = useState(source)
  const set = (p) => setC((x) => ({ ...x, ...p }))
  const save = async () => { await run(saveCafe({ name: c.name.trim() || source.name, deadline: c.deadline, lunchLimit: c.lunchLimit, pointPrice: c.pointPrice, lunchRemind: c.lunchRemind }), 'Настройки сохранены'); back('/admin') }
  return (
    <Screen title="Настройки" primary={{ icon: 'check', text: 'Сохранить', onClick: save }}>
      <TextField value={c.name} onChange={(name) => set({ name })} placeholder="Название кафе" />
      <Card>
        <div className="row"><span className="t">Приём заявок до</span><Stepper small value={c.deadline} onMinus={() => set({ deadline: fromMin(Math.max(10 * 60, toMin(c.deadline) - 30)) })} onPlus={() => set({ deadline: fromMin(Math.min(23 * 60, toMin(c.deadline) + 30)) })} /></div>
        <div className="row"><span className="t">Обед, минут</span><Stepper small value={c.lunchLimit} onMinus={() => set({ lunchLimit: Math.max(30, c.lunchLimit - 5) })} onPlus={() => set({ lunchLimit: Math.min(120, c.lunchLimit + 5) })} /></div>
        <div className="row"><span className="t">Напоминать каждые</span><Stepper small value={`${c.lunchRemind || 5} мин`} onMinus={() => set({ lunchRemind: Math.max(1, (c.lunchRemind || 5) - 1) })} onPlus={() => set({ lunchRemind: (c.lunchRemind || 5) + 1 })} /></div>
        <div className="row"><span className="t">1 балл</span><Stepper small value={rub(c.pointPrice)} onMinus={() => set({ pointPrice: Math.max(100, c.pointPrice - 100) })} onPlus={() => set({ pointPrice: c.pointPrice + 100 })} /></div>
      </Card>
      <Note icon="shield">Обед не меньше 30 минут: так требует ст. 108 ТК. Премию нельзя снизить больше чем на 20% заработка, это правило изменить нельзя.</Note>
    </Screen>
  )
}
