// Все функции доступа к данным. Экраны знают только их.
// Каждая функция асинхронная, как настоящий сервер, поэтому замена
// на Supabase не потребует менять экраны.
//
// Функции, которые что-то меняют, возвращают { result, undo }.

import { isoDate, isoDT, hm, toMin, fromMin, addDays, daysBetween, minutesBetween, weekday, wdShort, dm, timeOf } from '../../lib/time.js'
import { firstName, round1, qty, word } from '../../lib/format.js'
import { read, mutate, nowOf, nextId, setClock, resetDemo } from './store.js'
import { notify } from './rules.js'
import { dayShare, hourShare, HOURS } from './seed.js'

export { subscribe, nowDate } from './store.js'
export * from './lists.js'
export * from './more.js'

const BOSS = ['role:manager', 'role:owner']
const copy = (x) => JSON.parse(JSON.stringify(x))
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0)
const view = async (fn) => {
  const db = read()
  return copy(fn(db, nowOf(db)))
}
const within = (at, today, days) => daysBetween(at, today) >= 0 && daysBetween(at, today) < days

/* ==================== кафе ==================== */

export const getCafe = () => view((db) => db.cafe)

/* ==================== сотрудники и смены ==================== */

function statusOf(db, e, now) {
  const today = isoDate(now)
  const time = hm(now)
  const s = db.shifts.find((x) => x.empId === e.id && x.date === today)
  if (!s) return { status: 'off', shift: null }
  if (s.absent) return { status: 'absent', shift: s }
  if (s.out) return { status: 'gone', shift: s }
  if (!s.in) return { status: time < s.start ? 'plan' : 'no', shift: s }
  if (s.lunchStart) return { status: 'lunch', shift: s, lunchNow: toMin(time) - toMin(s.lunchStart), lunchLeft: db.cafe.lunchLimit - (toMin(time) - toMin(s.lunchStart)) }
  return { status: 'on', shift: s }
}

const lateMin = (s) => (s && s.in ? Math.max(0, toMin(s.in) - toMin(s.start)) : 0)

function person(db, e, now) {
  const st = statusOf(db, e, now)
  const today = isoDate(now)
  const pts = sum(db.points.filter((p) => p.empId === e.id && within(p.at, today, 30)), (p) => p.value)
  const station = db.stations.find((s) => s.id === e.station)
  const lunchDue = st.status === 'on' && st.shift.lunchPlan && !st.shift.lunchMin && hm(now) >= st.shift.lunchPlan
  return { ...e, ...st, late: lateMin(st.shift), points: pts, medLeft: daysBetween(today, e.medUntil), stationName: station ? station.name : '', lunchDue, lunchLimit: db.cafe.lunchLimit }
}

function payOf(db, e, pts) {
  const limit = Math.round((e.salary + e.bonus) * db.cafe.cutLimit)
  const raw = pts * db.cafe.pointPrice
  const adj = Math.max(-limit, raw)
  const advance = Math.round(e.salary * db.cafe.advance)
  return { salary: e.salary, bonus: e.bonus, points: pts, adj, limited: raw < -limit, limit, advance, total: e.salary + e.bonus + adj - advance }
}

export const getTeam = () => view((db, now) => db.employees.filter((e) => e.active !== false).map((e) => person(db, e, now)))

export const getPerson = (id) => view((db, now) => {
  const e = db.employees.find((x) => x.id === id)
  return e ? person(db, e, now) : null
})

export const getEmployee = (id) => view((db, now) => {
  const e = db.employees.find((x) => x.id === id)
  if (!e) return null
  const today = isoDate(now)
  const p = person(db, e, now)
  const worked = db.shifts.filter((s) => s.empId === id && s.in && within(s.date, today, 30))
  const minutes = sum(worked, (s) => Math.max(0, toMin(s.out || hm(now)) - toMin(s.in) - s.lunchMin))
  return {
    ...p,
    pay: payOf(db, e, p.points),
    worked: worked.length,
    hours: Math.round(minutes / 60),
    lateCount: worked.filter((s) => lateMin(s) > db.cafe.lateLimit).length,
    lunchCount: worked.filter((s) => s.lunchLong).length,
    marks: db.points.filter((x) => x.empId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    next: db.shifts.filter((s) => s.empId === id && s.date > today).sort((a, b) => (a.date > b.date ? 1 : -1)).slice(0, 4),
  }
})

export const getPayroll = () => view((db, now) => {
  const rows = db.employees.map((e) => {
    const p = person(db, e, now)
    return { id: e.id, name: e.name, position: e.position, points: p.points, pay: payOf(db, e, p.points) }
  })
  return { rows: rows.sort((a, b) => b.points - a.points), total: sum(rows, (r) => r.pay.total) }
})

const todayShift = (db, empId, now) => db.shifts.find((s) => s.empId === empId && s.date === isoDate(now))

export const clockIn = async (empId) => mutate((db, now) => {
  let s = todayShift(db, empId, now)
  const e = db.employees.find((x) => x.id === empId)
  if (!s) {
    s = { id: nextId(db, 's'), empId, date: isoDate(now), start: hm(now), end: e.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false }
    db.shifts.push(s)
  }
  s.in = hm(now)
  s.out = null
  s.absent = null
  s.noShow = true
})

export const clockOut = async (empId, notes = []) => mutate((db, now) => {
  const s = todayShift(db, empId, now)
  const e = db.employees.find((x) => x.id === empId)
  if (s) {
    if (s.lunchStart) s.lunchMin += toMin(hm(now)) - toMin(s.lunchStart)
    s.lunchStart = null
    s.out = hm(now)
  }
  notes.forEach((text) => db.shiftNotes.push({ date: isoDate(now), text, by: firstName(e.name), at: isoDT(now) }))
})

export const startLunch = async (empId) => mutate((db, now) => {
  const s = todayShift(db, empId, now)
  if (s) s.lunchStart = hm(now)
})

export const endLunch = async (empId) => mutate((db, now) => {
  const s = todayShift(db, empId, now)
  if (!s || !s.lunchStart) return
  s.lunchMin += Math.max(0, toMin(hm(now)) - toMin(s.lunchStart))
  s.lunchStart = null
})

/* ---- график и замены ---- */

export const getPlan = (date) => view((db) => {
  const on = []
  const off = []
  db.employees.forEach((e) => {
    const s = db.shifts.find((x) => x.empId === e.id && x.date === date)
    if (s) on.push({ ...e, shift: s })
    else off.push(e)
  })
  return { on: on.sort((a, b) => (a.shift.start > b.shift.start ? 1 : -1)), off }
})

export const toggleShift = async (empId, date) => mutate((db) => {
  const i = db.shifts.findIndex((x) => x.empId === empId && x.date === date)
  const e = db.employees.find((x) => x.id === empId)
  if (i >= 0) db.shifts.splice(i, 1)
  else db.shifts.push({ id: nextId(db, 's'), empId, date, start: e.start, end: e.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false })
})

export const getSwaps = () => view((db) => db.swaps.filter((s) => s.status === 'new').map((s) => ({
  ...s, from: db.employees.find((e) => e.id === s.empId), to: db.employees.find((e) => e.id === s.toId) || null,
})))

/** Просьба о замене на ближайшую смену. Подбираем, кто в этот день свободен. */
export const requestSwap = async (empId, date) => mutate((db, now) => {
  const e = db.employees.find((x) => x.id === empId)
  const free = db.employees.find((x) => x.group === e.group && x.id !== empId && !db.shifts.some((s) => s.empId === x.id && s.date === date))
  db.swaps.push({ id: nextId(db, 'sw'), empId, toId: free ? free.id : null, date, status: 'new', at: isoDT(now) })
  notify(db, { to: BOSS, icon: 'swap', kind: 'info', title: 'Просьба о замене', text: `${firstName(e.name)}, ${dm(date)}`, at: isoDT(now), go: '/staff/plan' })
})

export const answerSwap = async (id, ok) => mutate((db, now) => {
  const w = db.swaps.find((x) => x.id === id)
  if (!w) return
  w.status = ok ? 'ok' : 'no'
  if (ok) {
    const s = db.shifts.find((x) => x.empId === w.empId && x.date === w.date)
    if (s) db.shifts.splice(db.shifts.indexOf(s), 1)
    if (w.toId) {
      const t = db.employees.find((e) => e.id === w.toId)
      if (!db.shifts.some((x) => x.empId === w.toId && x.date === w.date)) db.shifts.push({ id: nextId(db, 's'), empId: w.toId, date: w.date, start: t.start, end: t.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false })
    }
  }
  const to = [`emp:${w.empId}`]
  if (w.toId) to.push(`emp:${w.toId}`)
  notify(db, { to, icon: 'swap', kind: ok ? 'done' : 'info', title: ok ? 'Замена одобрена' : 'Замена не согласована', text: dm(w.date), at: isoDT(now), go: '/shift' })
})

/* ==================== баллы и премии ==================== */

export const getPointTypes = () => view((db) => db.pointTypes)

export const savePointType = async (t) => mutate((db) => {
  const x = db.pointTypes.find((p) => p.id === t.id)
  if (x) Object.assign(x, t)
  else db.pointTypes.push({ ...t, id: nextId(db, 'pt') })
})

export const deletePointType = async (id) => mutate((db) => {
  db.pointTypes = db.pointTypes.filter((p) => p.id !== id)
})

export const addPoint = async ({ empId, typeId, comment, pic, by }) => mutate((db, now) => {
  const t = db.pointTypes.find((x) => x.id === typeId)
  db.points.unshift({ id: nextId(db, 'pn'), empId, title: t.title, value: t.value, at: isoDT(now), by, comment: comment || null, pic: pic || null, explain: null })
  notify(db, { to: [`emp:${empId}`], icon: 'star', kind: t.value > 0 ? 'done' : 'info', title: t.value > 0 ? 'Вас похвалили' : 'Новая отметка', text: t.title, at: isoDT(now), go: '/shift' })
})

export const explainPoint = async (id, text) => mutate((db, now) => {
  const p = db.points.find((x) => x.id === id)
  p.explain = text
  const e = db.employees.find((x) => x.id === p.empId)
  notify(db, { to: BOSS, icon: 'star', kind: 'info', title: `Пояснение: ${firstName(e.name)}`, text: `${p.title}. ${text}`, at: isoDT(now), go: `/emp/${e.id}` })
})

/* ==================== задачи и чек-листы ==================== */

const order = { late: 0, wait: 1, skip: 2, done: 3 }

export const getTasks = ({ empId } = {}) => view((db, now) => {
  const today = isoDate(now)
  return db.tasks
    .filter((t) => t.date === today && (!empId || t.empId === empId || (t.stationId && t.stationId === db.employees.find((e) => e.id === empId)?.station)))
    .map((t) => ({ ...t, who: t.stationId ? `цех «${db.stations.find((s) => s.id === t.stationId)?.name || ''}»` : db.employees.find((e) => e.id === t.empId)?.name || 'Любой' }))
    .sort((a, b) => order[a.status] - order[b.status] || (a.until > b.until ? 1 : -1))
})

export const getTask = (id) => view((db) => {
  const t = db.tasks.find((x) => x.id === id)
  return t ? { ...t, who: t.stationId ? `цех «${db.stations.find((s) => s.id === t.stationId)?.name || ''}»` : db.employees.find((e) => e.id === t.empId)?.name || 'Любой' } : null
})

export const addTask = async ({ title, empId, until, photo, by }) => mutate((db, now) => {
  db.tasks.push({ id: nextId(db, 't'), date: isoDate(now), templateId: null, title, empId, until, photo: !!photo, kind: 'check', status: 'wait', doneAt: null, reason: null, comment: null, pic: null, by })
  notify(db, { to: [`emp:${empId}`], icon: 'list', kind: 'info', title: `Новая задача: ${title.toLowerCase()}`, text: `до ${until}`, at: isoDT(now), go: '/check' })
})

export const completeTask = async (id) => mutate((db, now) => {
  const t = db.tasks.find((x) => x.id === id)
  Object.assign(t, { status: 'done', doneAt: hm(now), reason: null })
})

export const skipTask = async (id, reason, comment) => mutate((db, now) => {
  const t = db.tasks.find((x) => x.id === id)
  Object.assign(t, { status: 'skip', reason, comment: comment || null, doneAt: hm(now) })
})

export const reopenTask = async (id) => mutate((db, now) => {
  const t = db.tasks.find((x) => x.id === id)
  Object.assign(t, { status: t.until < hm(now) ? 'late' : 'wait', doneAt: null, reason: null, comment: null })
})

export const setTaskPhoto = async (id, pic) => mutate((db) => {
  db.tasks.find((x) => x.id === id).pic = pic
})

export const getTemplates = () => view((db) => db.templates)
export const getTemplate = (id) => view((db) => db.templates.find((t) => t.id === id) || null)

export const saveTemplate = async (tpl) => mutate((db) => {
  const i = db.templates.findIndex((t) => t.id === tpl.id)
  if (i >= 0) {
    db.templates[i] = tpl
    return tpl.id
  }
  const id = nextId(db, 'tpl')
  db.templates.push({ ...tpl, id })
  return id
})

export const deleteTemplate = async (id) => mutate((db) => {
  db.templates = db.templates.filter((t) => t.id !== id)
})

/** Напомнить сотруднику одной кнопкой из «Требует внимания» */
export const nudge = async (kind, empId, title, text) => mutate((db, now) => {
  db.cafe.nudged[kind] = true
  notify(db, { to: [`emp:${empId}`], icon: 'bell', kind: 'info', title, text, at: isoDT(now), go: '/shift' })
})

/* ==================== передача смены ==================== */

export const getHandover = () => view((db) => db.handovers[db.handovers.length - 1] || null)

export const acceptHandover = async (who) => mutate((db) => {
  const h = db.handovers[db.handovers.length - 1]
  if (h && !h.acceptedBy.includes(who)) h.acceptedBy.push(who)
})

export const getShiftNotes = () => view((db, now) => db.shiftNotes.filter((n) => n.date === isoDate(now)))

export const addShiftNote = async (text, by) => mutate((db, now) => {
  db.shiftNotes.push({ date: isoDate(now), text, by, at: isoDT(now) })
})

/* ==================== склад ==================== */

const lastsDays = (p) => (p.use ? Math.floor(p.q / p.use) : 99)
const productView = (db, p) => ({
  ...p, low: p.q < p.min, zero: p.q <= 0, soon: p.q > 0 && p.exp <= 2, lasts: lastsDays(p),
  ordered: db.requests.some((r) => r.productId === p.id && r.status === 'open'),
})

export const getProducts = () => view((db) => db.products.map((p) => productView(db, p)))

export const getProduct = (id) => view((db, now) => {
  const p = db.products.find((x) => x.id === id)
  if (!p) return null
  const today = isoDate(now)
  const moves = db.moves.filter((m) => m.productId === id).sort((a, b) => (a.at < b.at ? 1 : -1))
  const week = []
  for (let d = 7; d >= 1; d--) {
    const date = addDays(today, -d)
    week.push([wdShort(date), round1(-sum(moves.filter((m) => m.type === 'sale' && m.at.startsWith(date)), (m) => m.q))])
  }
  return { ...productView(db, p), moves: moves.slice(0, 6), week }
})

const move = (db, p, type, q, reason, by, now) => {
  p.q = round1(Math.max(0, p.q + q))
  db.moves.push({ id: nextId(db, 'm'), productId: p.id, type, q, reason, by, at: isoDT(now) })
}

export const receive = async (id, q, by) => mutate((db, now) => {
  const p = db.products.find((x) => x.id === id)
  move(db, p, 'in', q, 'Приход', by, now)
  if (p.exp < 3) p.exp = 7
  db.requests.forEach((r) => {
    if (r.productId === id && r.status === 'open') Object.assign(r, { status: 'bought', boughtAt: isoDT(now), received: true })
  })
})

export const writeOff = async (id, q, reason, by) => mutate((db, now) => {
  const p = db.products.find((x) => x.id === id)
  move(db, p, 'out', -Math.min(q, p.q), reason, by, now)
})

export const setMinimum = async (id, min) => mutate((db) => {
  const p = db.products.find((x) => x.id === id)
  p.min = Math.max(0, round1(min))
})

export const saveInventory = async (facts, by) => mutate((db, now) => {
  const lines = []
  Object.entries(facts).forEach(([pid, fact]) => {
    const p = db.products.find((x) => x.id === pid)
    if (!p || p.q === fact) return
    lines.push({ productId: pid, was: p.q, fact })
    db.moves.push({ id: nextId(db, 'm'), productId: pid, type: 'count', q: round1(fact - p.q), reason: 'Пересчёт', by, at: isoDT(now) })
    p.q = fact
  })
  db.inventories.push({ id: nextId(db, 'inv'), date: isoDate(now), by, lines })
  return lines.length
})

export const getLosses = () => view((db, now) => {
  const today = isoDate(now)
  const price = (pid) => db.products.find((p) => p.id === pid).price
  const outs = db.moves.filter((m) => m.type === 'out' && within(m.at, today, 30))
  const byReason = {}
  outs.forEach((m) => { byReason[m.reason] = (byReason[m.reason] || 0) - m.q * price(m.productId) })
  const inv = db.inventories.length ? db.inventories[db.inventories.length - 1] : null
  return {
    total: sum(Object.values(byReason), (x) => x),
    reasons: Object.entries(byReason).sort((a, b) => b[1] - a[1]),
    inventory: inv && { ...inv, lines: inv.lines.map((l) => { const p = db.products.find((x) => x.id === l.productId); return { ...l, name: p.name, unit: p.unit, diff: round1(l.fact - l.was), money: (l.fact - l.was) * p.price } }) },
  }
})

export const getSuppliers = () => view((db) => db.suppliers.map((s) => ({ ...s, count: db.products.filter((p) => p.supplier === s.name).length })))

/* ==================== заявки на закупку ==================== */

function purchaseWindow(db, now) {
  const left = toMin(db.cafe.deadline) - toMin(hm(now))
  return { open: left > 0, left: Math.max(0, left), deadline: db.cafe.deadline, forDate: addDays(isoDate(now), 1) }
}

export const getPurchases = () => view((db, now) => {
  const today = isoDate(now)
  const list = db.requests.filter((r) => r.status === 'open' || (r.status === 'bought' && r.boughtAt && r.boughtAt.startsWith(today)))
  const map = {}
  list.forEach((r) => {
    const k = `${r.productId}|${r.status}`
    const p = db.products.find((x) => x.id === r.productId)
    const m = map[k] || (map[k] = { key: k, productId: r.productId, name: p.name, unit: p.unit, supplier: p.supplier, status: r.status, qty: 0, who: [], reasons: [], urgent: false, late: false, received: false, count: 0 })
    const who = r.by === 'owner' ? 'Анна' : firstName(db.employees.find((e) => e.id === r.by)?.name || '')
    m.qty = round1(m.qty + r.qty)
    m.count += 1
    if (!m.who.includes(who)) m.who.push(who)
    const why = r.reason.toLowerCase()
    if (!m.reasons.includes(why)) m.reasons.push(why)
    m.urgent = m.urgent || r.urgent
    m.late = m.late || r.late
    m.received = m.received || !!r.received
  })
  const items = Object.values(map)
  const groups = {}
  items.forEach((i) => (groups[i.supplier] = groups[i.supplier] || []).push(i))
  return {
    window: purchaseWindow(db, now),
    groups: Object.entries(groups).map(([supplier, rows]) => ({ supplier, when: db.suppliers.find((s) => s.name === supplier)?.when, rows: rows.sort((a, b) => (a.status === b.status ? Number(b.urgent) - Number(a.urgent) : a.status === 'open' ? -1 : 1)) })),
    open: items.filter((i) => i.status === 'open').length,
    bought: items.filter((i) => i.status === 'bought').length,
    toReceive: items.filter((i) => i.status === 'bought' && !i.received).length,
  }
})

export const getMyRequests = (empId) => view((db, now) => {
  const today = isoDate(now)
  const row = (r) => { const p = db.products.find((x) => x.id === r.productId); return { ...r, name: p.name, unit: p.unit, who: r.by === 'owner' ? 'Анна' : firstName(db.employees.find((e) => e.id === r.by).name) } }
  const cur = db.requests.filter((r) => r.status === 'open' || (r.boughtAt && r.boughtAt.startsWith(today)))
  return { window: purchaseWindow(db, now), mine: cur.filter((r) => r.by === empId).map(row), others: cur.filter((r) => r.by !== empId).map(row) }
})

export const getFrequentProducts = () => view((db) => {
  const n = {}
  db.requests.forEach((r) => { n[r.productId] = (n[r.productId] || 0) + 1 })
  return db.products.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0)).slice(0, 6).map((p) => productView(db, p))
})

function pushRequest(db, now, { productId, qty: q, reason, by }) {
  const w = purchaseWindow(db, now)
  const urgent = reason === 'Закончилось'
  db.requests.push({ id: nextId(db, 'r'), productId, qty: q, reason, by, at: isoDT(now), urgent, late: !w.open, status: 'open', forDate: w.open ? w.forDate : addDays(w.forDate, 1), boughtAt: null })
  return urgent
}

export const addRequest = async (data) => mutate((db, now) => {
  const urgent = pushRequest(db, now, data)
  if (data.by === 'owner') return
  const p = db.products.find((x) => x.id === data.productId)
  const e = db.employees.find((x) => x.id === data.by)
  const boss = e && e.appRole === 'manager' ? ['role:owner'] : BOSS
  if (urgent || !purchaseWindow(db, now).open) notify(db, { to: boss, icon: 'cart', kind: 'info', title: 'Срочная заявка', text: `${firstName(e.name)}: ${p.name.toLowerCase()}, ${qty(data.qty, p.unit)}`, at: isoDT(now), go: '/stock/buy' })
})

/** Заказать всё, чего мало и что ещё никто не заказал */
export const orderAllLow = async (by) => mutate((db, now) => {
  const list = db.products.filter((p) => p.q < p.min && !db.requests.some((r) => r.productId === p.id && r.status === 'open'))
  list.forEach((p) => pushRequest(db, now, { productId: p.id, qty: suggestQty(p), reason: p.q <= 0 ? 'Закончилось' : 'Скоро закончится', by }))
  return list.length
})

export const repeatLastRequest = async (empId) => mutate((db, now) => {
  const past = db.requests.filter((r) => r.by === empId && !r.urgent && !r.at.startsWith(isoDate(now)))
  if (!past.length) return 0
  const last = past.map((r) => r.at.slice(0, 10)).sort().pop()
  const rows = past.filter((r) => r.at.startsWith(last))
  rows.forEach((r) => pushRequest(db, now, { productId: r.productId, qty: r.qty, reason: 'Скоро закончится', by: empId }))
  return rows.length
})

export const removeRequest = async (id) => mutate((db) => {
  db.requests = db.requests.filter((r) => r.id !== id)
})

export const setBought = async (productId, bought) => mutate((db, now) => {
  const today = isoDate(now)
  db.requests.forEach((r) => {
    if (r.productId !== productId) return
    if (bought && r.status === 'open') Object.assign(r, { status: 'bought', boughtAt: isoDT(now) })
    else if (!bought && r.status === 'bought' && r.boughtAt?.startsWith(today)) Object.assign(r, { status: 'open', boughtAt: null, received: false })
  })
})

/** Всё купленное сегодня — на склад одной кнопкой */
export const receiveBought = async (by) => mutate((db, now) => {
  const today = isoDate(now)
  const map = {}
  db.requests.forEach((r) => {
    if (r.status !== 'bought' || r.received || !r.boughtAt?.startsWith(today)) return
    map[r.productId] = round1((map[r.productId] || 0) + r.qty)
    r.received = true
  })
  Object.entries(map).forEach(([pid, q]) => {
    const p = db.products.find((x) => x.id === pid)
    move(db, p, 'in', q, 'Закупка', by, now)
    if (p.exp < 3) p.exp = 7
  })
  return Object.keys(map).length
})

export const getPurchaseReport = () => view((db, now) => {
  const today = isoDate(now)
  const urgent = db.requests.filter((r) => r.urgent && within(r.at, today, 30))
  const map = {}
  urgent.forEach((r) => (map[r.productId] = map[r.productId] || []).push(r))
  const rows = Object.entries(map).map(([pid, rs]) => {
    const p = db.products.find((x) => x.id === pid)
    const days = {}
    rs.forEach((r) => { const d = weekday(r.at); days[d] = (days[d] || 0) + 1 })
    const top = Object.entries(days).sort((a, b) => b[1] - a[1])[0]
    return { productId: pid, name: p.name, unit: p.unit, min: p.min, norm: p.norm, count: rs.length, late: rs.filter((r) => r.late).length, topDay: Number(top[0]), topCount: top[1] }
  }).sort((a, b) => b.count - a.count)
  return { total: urgent.length, late: urgent.filter((r) => r.late).length, rows }
})

/* ==================== стоп-лист и меню ==================== */

export const getDishes = () => view((db) => db.dishes.map((d) => ({ ...d, stopped: db.stops.some((s) => s.dishId === d.id && !s.to), stops: db.stops.filter((s) => s.dishId === d.id).length })))

export const getStops = () => view((db, now) => db.stops.filter((s) => !s.to).map((s) => {
  const d = db.dishes.find((x) => x.id === s.dishId)
  return { ...s, name: d.name, minutes: minutesBetween(s.from, isoDT(now)), who: s.by === 'owner' ? 'Анна' : firstName(db.employees.find((e) => e.id === s.by)?.name || '') }
}).sort((a, b) => (a.from < b.from ? 1 : -1)))

export const getStopHistory = () => view((db, now) => {
  const today = isoDate(now)
  const map = {}
  db.stops.filter((s) => within(s.from, today, 30)).forEach((s) => (map[s.dishId] = map[s.dishId] || []).push(s))
  return Object.entries(map).map(([did, list]) => {
    const why = {}
    list.forEach((s) => { why[s.why] = (why[s.why] || 0) + 1 })
    return { dishId: did, name: db.dishes.find((d) => d.id === did).name, count: list.length, why: Object.entries(why).sort((a, b) => b[1] - a[1])[0][0], minutes: sum(list, (s) => minutesBetween(s.from, s.to || isoDT(now))) }
  }).sort((a, b) => b.count - a.count)
})

export const addStop = async ({ dishId, why, by }) => mutate((db, now) => {
  const d = db.dishes.find((x) => x.id === dishId)
  db.stops.unshift({ id: nextId(db, 'st'), dishId, why, comment: null, from: isoDT(now), to: null, by })
  notify(db, { to: ['role:waiter', 'role:cook', 'role:manager', 'role:owner'].filter((r) => r !== `role:${by === 'owner' ? 'owner' : ''}`), icon: 'stop', kind: 'wait', title: `На стопе: ${d.name.toLowerCase()}`, text: why.toLowerCase(), at: isoDT(now), go: '/stop' })
})

export const removeStop = async (id) => mutate((db, now) => {
  const s = db.stops.find((x) => x.id === id)
  const d = db.dishes.find((x) => x.id === s.dishId)
  s.to = isoDT(now)
  notify(db, { to: ['role:waiter'], icon: 'okc', kind: 'done', title: `Снова в меню: ${d.name.toLowerCase()}`, text: '', at: isoDT(now), go: '/stop' })
})

/* ==================== финансы ==================== */

function dayMoney(db, date, now) {
  const today = isoDate(now)
  const ops = db.ops.filter((o) => o.date === date)
  let income = sum(ops.filter((o) => o.kind === 'in'), (o) => o.amount)
  if (date === today && db.plan.date === today) income += Math.round(db.plan.total * dayShare(hm(now)))
  return { income, out: sum(ops.filter((o) => o.kind === 'out'), (o) => o.amount), ops }
}

/** Сколько было в прошлый такой же день к этому же времени */
function dayPart(db, date, time) {
  const ops = db.ops.filter((o) => o.date === date)
  const full = sum(ops.filter((o) => o.kind === 'in' && o.cat === 'Выручка'), (o) => o.amount)
  return { income: full * dayShare(time), out: sum(ops.filter((o) => o.kind === 'out' && o.time <= time), (o) => o.amount) }
}

export const getFinance = (period) => view((db, now) => {
  const today = isoDate(now)
  const time = hm(now)
  const n = [1, 7, 30][period]
  let income = 0
  let out = 0
  const cats = {}
  const days = []
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    const m = dayMoney(db, date, now)
    income += m.income
    out += m.out
    m.ops.filter((o) => o.kind === 'out').forEach((o) => { cats[o.cat] = (cats[o.cat] || 0) + o.amount })
    days.push([date, m.income])
  }
  let pIn = 0
  let pOut = 0
  if (n === 1) {
    const p = dayPart(db, addDays(today, -7), time)
    pIn = p.income
    pOut = p.out
  } else {
    for (let i = 2 * n - 1; i >= n; i--) {
      const date = addDays(today, -i)
      const p = i === n ? dayPart(db, date, time) : dayMoney(db, date, now)
      pIn += p.income
      pOut += p.out
    }
  }
  let chart
  if (n === 1) {
    const h = Math.max(9, Math.min(22, Number(time.slice(0, 2))))
    chart = []
    for (let i = 0; i <= h - 9; i++) {
      const full = db.plan.total * hourShare(i)
      const part = 9 + i === Number(time.slice(0, 2)) ? Number(time.slice(3)) / 60 : 1
      chart.push([`${9 + i} ч`, Math.round(full * part)])
    }
    if (chart.length > 8) chart = chart.slice(-8)
  } else if (n === 7) chart = days.map(([d, v]) => [wdShort(d), v])
  else {
    chart = []
    for (let i = 0; i < 30; i += 6) chart.push([dm(days[i][0]), sum(days.slice(i, i + 6), (d) => d[1])])
  }
  let exp = Object.entries(cats).sort((a, b) => b[1] - a[1])
  if (exp.length > 5) exp = [...exp.slice(0, 4), ['Остальное', sum(exp.slice(4), (e) => e[1])]]
  return {
    income, out, profit: income - out, prev: { income: pIn, out: pOut, profit: pIn - pOut },
    food: income ? Math.round(((cats['Продукты'] || 0) / income) * 100) : 0,
    chart, exp, versus: [`к ${dm(addDays(today, -7))}`, 'к прошлой неделе', 'к прошлому месяцу'][period], fixedPending: n === 1,
  }
})

export const getOps = (date) => view((db, now) => db.ops.filter((o) => o.date === (date || isoDate(now))).sort((a, b) => (a.time < b.time ? 1 : -1)))

export const addOp = async ({ kind, cat, amount, by }) => mutate((db, now) => {
  db.ops.push({ id: nextId(db, 'o'), date: isoDate(now), time: hm(now), kind, cat, title: cat, amount, by })
})

export const deleteOp = async (id) => mutate((db) => {
  db.ops = db.ops.filter((o) => o.id !== id)
})

const cashPlan = (db, now) => {
  const r = dayMoney(db, isoDate(now), now).income
  const cash = Math.round((r * 0.26) / 100) * 100
  return { cash, card: Math.round(r - cash) }
}

export const getCash = () => view((db, now) => {
  const today = isoDate(now)
  return { ...cashPlan(db, now), last: db.cash.filter((c) => c.date === today).pop() || null }
})

export const saveCash = async (fact, by) => mutate((db, now) => {
  const plan = cashPlan(db, now)
  db.cash.push({ id: nextId(db, 'c'), date: isoDate(now), time: hm(now), plan: plan.cash, fact, by })
})

/* ==================== главная ==================== */

export const getDashboard = () => view((db, now) => {
  const today = isoDate(now)
  const time = hm(now)
  const m = dayMoney(db, today, now)
  const prev = dayPart(db, addDays(today, -7), time)
  const team = db.employees.map((e) => statusOf(db, e, now))
  const tasks = db.tasks.filter((t) => t.date === today)
  const h = Math.max(9, Math.min(22, Number(time.slice(0, 2))))
  const hours = []
  for (let i = Math.max(0, h - 9 - 5); i <= h - 9; i++) {
    const part = 9 + i === Number(time.slice(0, 2)) ? Number(time.slice(3)) / 60 : 1
    hours.push([`${9 + i} ч`, Math.round(db.plan.total * hourShare(i) * part)])
  }
  return {
    revenue: m.income, prevRevenue: prev.income, versus: dm(addDays(today, -7)), expenses: m.out, hours,
    present: team.filter((t) => t.status === 'on' || t.status === 'lunch').length,
    planned: team.filter((t) => t.shift && t.status !== 'gone' && t.status !== 'absent').length,
    waiting: team.filter((t) => t.status === 'no').length,
    done: tasks.filter((t) => t.status === 'done').length, all: tasks.length, late: tasks.filter((t) => t.status === 'late').length,
    low: db.products.filter((p) => p.q < p.min).length,
    unordered: db.products.filter((p) => p.q < p.min && !db.requests.some((r) => r.productId === p.id && r.status === 'open')).length,
    requests: new Set(db.requests.filter((r) => r.status === 'open').map((r) => r.productId)).size,
    stops: db.stops.filter((s) => !s.to).length,
  }
})

/** Не больше пяти пунктов, у каждого своё решение одной кнопкой */
export const getAttention = () => view((db, now) => {
  const today = isoDate(now)
  const out = []
  const late = db.tasks.filter((t) => t.date === today && t.status === 'late')
  if (late.length) {
    const t = late[0]
    const e = db.employees.find((x) => x.id === t.empId)
    out.push({ key: 'late', icon: 'alert', kind: 'late', title: late.length > 1 ? `Просрочено: ${late.length} ${word(late.length, 'дело', 'дела', 'дел')}` : t.kind === 'temp' ? 'Температура' : t.title, text: late.length > 1 ? 'откройте задачи' : `просрочено, ${e ? firstName(e.name) : ''}`, go: '/tasks', act: 'nudge', empId: t.empId, done: !!db.cafe.nudged.late, short: t.kind === 'temp' ? 'температура' : 'задачи', note: { title: t.title, text: `срок был в ${t.until}` } })
  }
  db.employees.forEach((e) => {
    const st = statusOf(db, e, now)
    if (st.status === 'no') out.push({ key: `no-${e.id}`, icon: 'userx', kind: 'wait', title: e.name, text: 'пока нет отметки', go: `/emp/${e.id}`, act: 'nudge', empId: e.id, done: !!db.cafe.nudged[`no-${e.id}`], short: firstName(e.name), note: { title: 'Отметьтесь, пожалуйста', text: `смена с ${st.shift.start}` } })
    if (st.status === 'lunch' && st.lunchNow > db.cafe.lunchLimit) out.push({ key: `lunch-${e.id}`, icon: 'meal', kind: 'late', title: e.name, text: `задерживается с обеда, ${st.lunchNow} мин`, go: `/emp/${e.id}`, act: 'return', empId: e.id, short: 'обед' })
    if (st.status === 'on' && st.shift.lunchPlan && !st.shift.lunchMin && hm(now) >= st.shift.lunchPlan) out.push({ key: `lunchdue-${e.id}`, icon: 'meal', kind: 'info', title: e.name, text: `обед по графику в ${st.shift.lunchPlan}`, go: `/emp/${e.id}`, act: 'lunch', empId: e.id, short: 'обед' })
  })
  const un = db.products.filter((p) => p.q < p.min && !db.requests.some((r) => r.productId === p.id && r.status === 'open'))
  if (un.length) out.push({ key: 'low', icon: 'box', kind: 'wait', title: un.length < 3 ? un.map((p, i) => { const w = p.name.split(',')[0].split(' ')[0]; return i ? w.toLowerCase() : w }).join(' и ') : `Мало: ${un.length} ${word(un.length, 'продукт', 'продукта', 'продуктов')}`, text: 'мало, не заказано', go: '/stock/rest', act: 'order', short: 'продукты' })
  db.swaps.filter((s) => s.status === 'new').forEach((s) => {
    const e = db.employees.find((x) => x.id === s.empId)
    out.push({ key: `swap-${s.id}`, id: s.id, icon: 'swap', kind: 'info', title: `${firstName(e.name)}, ${dm(s.date)}`, text: 'просит замену', go: '/staff/plan', act: 'swap', short: 'замена' })
  })
  return { total: out.length, items: out.slice(0, 5) }
})

/* ==================== журналы ==================== */

export const getFridges = () => view((db) => db.fridges.map((f) => {
  const list = db.temps.filter((t) => t.fridgeId === f.id).sort((a, b) => (a.at < b.at ? 1 : -1))
  const last = list[0] || null
  return { ...f, last, ok: last ? last.v >= f.lo && last.v <= f.hi : true }
}))

export const saveTemps = async (values, by) => mutate((db, now) => {
  const at = isoDT(now)
  const bad = []
  db.fridges.forEach((f) => {
    const v = values[f.id]
    if (v == null) return
    db.temps.push({ id: nextId(db, 'tm'), fridgeId: f.id, v, at, by })
    if (v < f.lo || v > f.hi) bad.push(f.name)
  })
  // закрываем ближайшее дело «температура»
  const t = db.tasks.filter((x) => x.date === isoDate(now) && x.kind === 'temp' && (x.status === 'late' || x.status === 'wait')).sort((a, b) => (a.until > b.until ? 1 : -1))[0]
  if (t && (t.status === 'late' || toMin(t.until) - toMin(hm(now)) < 180)) Object.assign(t, { status: 'done', doneAt: hm(now) })
  if (bad.length) notify(db, { to: BOSS, icon: 'temp', kind: 'late', title: 'Температура вне нормы', text: bad.join(', ').toLowerCase(), at, go: '/tasks/journal' })
})

export const getJournal = (days = 7) => view((db, now) => {
  const today = isoDate(now)
  const out = []
  for (let i = 0; i < days; i++) {
    const date = addDays(today, -i)
    const marks = {}
    db.temps.filter((t) => t.at.startsWith(date)).forEach((t) => (marks[timeOf(t.at)] = marks[timeOf(t.at)] || {})[t.fridgeId] = t.v)
    const rows = Object.entries(marks).sort()
    if (rows.length) out.push({ date, rows })
  }
  return {
    fridges: db.fridges, days: out,
    expiring: db.products.filter((p) => p.q > 0 && p.exp <= 2),
    med: db.employees.map((e) => ({ id: e.id, name: e.name, until: e.medUntil, left: daysBetween(today, e.medUntil) })).sort((a, b) => a.left - b.left),
  }
})

export const getDiscipline = () => view((db, now) => {
  const today = isoDate(now)
  const late = {}
  const lunch = {}
  db.shifts.filter((s) => s.in && within(s.date, today, 30)).forEach((s) => {
    const n = firstName(db.employees.find((e) => e.id === s.empId).name)
    if (lateMin(s) > db.cafe.lateLimit) late[n] = (late[n] || 0) + 1
    if (s.lunchLong) lunch[n] = (lunch[n] || 0) + 1
  })
  const list = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])
  return { late: list(late), lunch: list(lunch) }
})

export const getTaskStats = () => view((db) => db.taskStats.slice(-30))

/* ==================== уведомления ==================== */

const mine = (n, role, empId) => n.to.includes(`role:${role}`) || (empId && n.to.includes(`emp:${empId}`))
const readKey = (role, empId) => empId || role

export const getNotifications = (role, empId) => view((db, now) => {
  const k = readKey(role, empId)
  const at = isoDT(now)
  return db.notifications.filter((n) => mine(n, role, empId) && n.at <= at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30).map((n) => ({ ...n, read: n.readBy.includes(k) }))
})

export const markRead = async (role, empId, id) => mutate((db) => {
  const k = readKey(role, empId)
  db.notifications.forEach((n) => {
    if (mine(n, role, empId) && (!id || n.id === id) && !n.readBy.includes(k)) n.readBy.push(k)
  })
})

/* ==================== поиск ==================== */

export const search = (text) => view((db, now) => {
  const q = text.trim().toLowerCase()
  if (!q) return null
  const has = (s) => s.toLowerCase().includes(q)
  return {
    products: db.products.filter((p) => has(p.name)).slice(0, 5).map((p) => productView(db, p)),
    people: db.employees.filter((e) => has(e.name) || has(e.position)).slice(0, 5).map((e) => person(db, e, now)),
    dishes: db.dishes.filter((d) => has(d.name)).slice(0, 5).map((d) => ({ ...d, stopped: db.stops.some((s) => s.dishId === d.id && !s.to) })),
  }
})

/* ==================== подсказки ==================== */

export function stepOf(p) {
  if (p.unit === 'шт') return p.norm >= 200 ? 30 : p.norm >= 100 ? 10 : 1
  return p.norm <= 4 ? 0.5 : 1
}
export function suggestQty(p) {
  const s = stepOf(p)
  return Math.max(s, Math.ceil((p.norm - p.q) / s) * s)
}

/* ==================== демо ==================== */

export const demo = {
  async reset() { resetDemo() },
  async forward(minutes) { setClock(new Date(nowOf(read()).getTime() + minutes * 60000)) },
  async to(time) {
    const d = nowOf(read())
    const [h, m] = time.split(':').map(Number)
    d.setHours(h, m, 0, 0)
    setClock(d)
  },
  async nextMorning() {
    const d = nowOf(read())
    d.setDate(d.getDate() + 1)
    d.setHours(8, 45, 0, 0)
    setClock(d)
  },
}

export const hoursCount = HOURS.length
export { fromMin }
