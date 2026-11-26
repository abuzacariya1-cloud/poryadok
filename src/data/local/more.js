// Второй набор функций: обед по графику, зарплата по сменам, расходы по статьям,
// банкеты, «продать срочно», дела руководства, цеха, правила, панель управления.

import { isoDate, isoDT, hm, toMin, fromMin, addDays, daysBetween, parseDate, dm } from '../../lib/time.js'
import { firstName } from '../../lib/format.js'
import { read, mutate, nowOf, nextId } from './store.js'
import { notify } from './rules.js'
import { monthStart } from './seed2.js'

const BOSS = ['role:manager', 'role:owner']
const copy = (x) => JSON.parse(JSON.stringify(x))
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0)
const view = async (fn) => { const db = read(); return copy(fn(db, nowOf(db))) }
const emp = (db, id) => db.employees.find((e) => e.id === id)
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const MSHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
export const monthName = (date) => MONTHS[parseDate(date).getMonth()]

/* ==================== обед по графику ==================== */

const shiftOf = (db, empId, now) => db.shifts.find((s) => s.empId === empId && s.date === isoDate(now))

export const startLunchBy = async (empId, by) => mutate((db, now) => {
  const s = shiftOf(db, empId, now)
  if (!s || s.lunchStart) return
  Object.assign(s, { lunchStart: hm(now), lunchBy: by, lunchCalled: true, lunchEnded: false, lunchReminded: 0 })
  const e = emp(db, empId)
  notify(db, { to: [`emp:${empId}`, ...BOSS], icon: 'meal', kind: 'info', title: `Обед начат: ${firstName(e.name)}`, text: `до ${fromMin(toMin(hm(now)) + db.cafe.lunchLimit)}`, at: isoDT(now), go: '/shift' })
})

export const endLunchBy = async (empId, by) => mutate((db, now) => {
  const s = shiftOf(db, empId, now)
  if (!s || !s.lunchStart) return
  s.lunchMin += Math.max(0, toMin(hm(now)) - toMin(s.lunchStart))
  if (toMin(hm(now)) - toMin(s.lunchStart) > db.cafe.lunchLimit) s.lunchLong = true
  Object.assign(s, { lunchStart: null, lunchEndBy: by, lunchEnded: false, lunchReminded: 0 })
})

export const setLunchPlan = async (empId, date, time) => mutate((db) => {
  const s = db.shifts.find((x) => x.empId === empId && x.date === date)
  if (s) Object.assign(s, { lunchPlan: time, lunchCalled: false })
})

/** Отметить приход и уход вручную: «был с 09:00 до 21:00» */
export const setManualTime = async (empId, from, to, by) => mutate((db, now) => {
  let s = shiftOf(db, empId, now)
  const e = emp(db, empId)
  if (!s) {
    s = { id: nextId(db, 's'), empId, date: isoDate(now), start: e.start, end: e.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false, lunchPlan: e.lunch }
    db.shifts.push(s)
  }
  Object.assign(s, { in: from, out: to && to <= hm(now) ? to : null, end: to || s.end, manual: true, absent: null, noShow: true })
  if (by !== firstName(e.name)) return
  notify(db, { to: BOSS, icon: 'clock', kind: 'info', title: `${firstName(e.name)} отметил(а) время вручную`, text: `${from}–${to || s.end}`, at: isoDT(now), go: `/emp/${empId}` })
})

export const markAbsent = async (empId, reason) => mutate((db, now) => {
  const s = shiftOf(db, empId, now)
  if (s) Object.assign(s, { absent: reason, in: null, out: null, noShow: true })
})

/* ==================== зарплата по отработанным сменам ==================== */

export const getPayrollMonth = (offset = 0) => view((db, now) => {
  const today = isoDate(now)
  const from = monthStart(today, offset)
  const to = offset === 0 ? today : addDays(monthStart(today, offset + 1), -1)
  const inMonth = (d) => d >= from && d <= to
  const rows = db.employees.filter((e) => e.active !== false).map((e) => {
    const sh = db.shifts.filter((s) => s.empId === e.id && inMonth(s.date))
    const worked = sh.filter((s) => s.in).length
    const missed = sh.filter((s) => s.absent).length
    const planned = sh.length
    const pts = sum(db.points.filter((p) => p.empId === e.id && inMonth(p.at.slice(0, 10))), (p) => p.value)
    const earned = worked * e.rate
    const bonus = planned ? Math.round((e.bonus * worked) / Math.max(planned, 1) / 100) * 100 : 0
    const limit = Math.round((earned + bonus) * db.cafe.cutLimit)
    const raw = pts * db.cafe.pointPrice
    const adj = Math.max(-limit, raw)
    const advance = parseDate(to).getDate() >= 20 && worked >= 5 ? 15000 : 0
    return { id: e.id, name: e.name, position: e.position, rate: e.rate, worked, missed, planned, earned, bonus, points: pts, adj, limited: raw < -limit, limit, advance, total: Math.max(0, earned + bonus + adj - advance) }
  })
  return { month: monthName(from), from, to, rows: rows.sort((a, b) => b.total - a.total), total: sum(rows, (r) => r.total), earned: sum(rows, (r) => r.earned + r.bonus + r.adj), advance: sum(rows, (r) => r.advance) }
})

/* ==================== расходы по статьям, год ==================== */

function monthTotals(db, ms) {
  const me = addDays(monthStart(ms, 1), -1)
  const ops = db.ops.filter((o) => o.date >= ms && o.date <= me)
  return ops
}

export const getYear = () => view((db, now) => {
  const today = isoDate(now)
  const months = []
  for (let m = -11; m <= 0; m++) {
    const ms = monthStart(today, m)
    const ops = monthTotals(db, ms)
    const inc = sum(ops.filter((o) => o.kind === 'in'), (o) => o.amount)
    const out = sum(ops.filter((o) => o.kind === 'out'), (o) => o.amount)
    months.push({ ms, label: MSHORT[parseDate(ms).getMonth()], inc, out })
  }
  return months
})

export const getExpenseCats = (period) => view((db, now) => {
  const today = isoDate(now)
  const cur = period === 'year' ? [monthStart(today, -11), today] : [monthStart(today, 0), today]
  const prev = period === 'year' ? [monthStart(today, -23), addDays(monthStart(today, -11), -1)] : [monthStart(today, -1), addDays(monthStart(today, -1), parseDate(today).getDate() - 1)]
  const cats = {}
  const put = (r, k) => db.ops.forEach((o) => { if (o.kind === 'out' && o.date >= r[0] && o.date <= r[1]) (cats[o.cat] = cats[o.cat] || [0, 0])[k] += o.amount })
  put(cur, 0)
  put(prev, 1)
  const rows = Object.entries(cats).map(([cat, [v, p]]) => ({ cat, value: v, prev: p })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  return { rows, total: sum(rows, (r) => r.value), from: cur[0] }
})

export const getCategory = (cat) => view((db, now) => {
  const today = isoDate(now)
  const months = []
  for (let m = -11; m <= 0; m++) {
    const ms = monthStart(today, m)
    months.push([MSHORT[parseDate(ms).getMonth()], sum(monthTotals(db, ms).filter((o) => o.kind === 'out' && o.cat === cat), (o) => o.amount)])
  }
  const ops = db.ops.filter((o) => o.kind === 'out' && o.cat === cat && !/за день$/.test(o.title)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12)
  return { cat, months, year: sum(months, (m) => m[1]), month: months[11][1], ops }
})

/* ==================== банкеты ==================== */

const banquetView = (db, b) => {
  const items = b.items.map((i) => { const d = db.dishes.find((x) => x.id === i.dishId); return { ...i, name: d ? d.name : 'Блюдо удалено', price: d ? d.price : 0 } })
  return { ...b, items, sum: sum(items, (i) => i.price * i.qty), portions: sum(items, (i) => i.qty) }
}

export const getBanquets = (period) => view((db, now) => {
  const today = isoDate(now)
  const end = { today: today, week: addDays(today, 6), month: addDays(today, 30), year: addDays(today, 365) }[period] || today
  return db.banquets.filter((b) => b.date >= today && b.date <= end && b.status !== 'cancel').sort((a, b) => (a.date + a.time > b.date + b.time ? 1 : -1)).map((b) => banquetView(db, b))
})

export const getBanquetsToday = () => view((db, now) => db.banquets.filter((b) => b.date === isoDate(now) && b.status !== 'cancel').map((b) => banquetView(db, b)))
export const getBanquet = (id) => view((db) => { const b = db.banquets.find((x) => x.id === id); return b ? banquetView(db, b) : null })

export const saveBanquet = async (b) => mutate((db, now) => {
  const i = db.banquets.findIndex((x) => x.id === b.id)
  if (i >= 0) { db.banquets[i] = b; return b.id }
  const id = nextId(db, 'bq')
  db.banquets.push({ ...b, id })
  if (b.date === isoDate(now)) notify(db, { to: ['role:cook', 'role:waiter', ...BOSS], icon: 'cal', kind: 'info', title: `Банкет сегодня в ${b.time}`, text: `${b.title}, ${b.guests} гостей`, at: isoDT(now), go: '/shift' })
  return id
})

export const deleteBanquet = async (id) => mutate((db) => { db.banquets = db.banquets.filter((b) => b.id !== id) })

/* ==================== продать срочно ==================== */

export const getSells = () => view((db, now) => db.sells.filter((s) => s.until > isoDT(now)).map((s) => ({ ...s, name: db.dishes.find((d) => d.id === s.dishId)?.name || '' })).sort((a, b) => (a.until > b.until ? 1 : -1)))

/** Подсказки: блюда из продуктов, у которых скоро выходит срок */
export const getSellIdeas = () => view((db, now) => {
  const busy = new Set(db.sells.filter((s) => s.until > isoDT(now)).map((s) => s.dishId))
  return db.dishes.filter((d) => !busy.has(d.id)).map((d) => ({ d, p: db.products.find((p) => p.id === d.productId) })).filter(({ p }) => p && p.q > 0 && p.exp <= 3).slice(0, 4).map(({ d, p }) => ({ dishId: d.id, name: d.name, why: `${p.name.toLowerCase()}: срок ${p.exp} дн.` }))
})

export const addSell = async ({ dishId, until, note, by }) => mutate((db, now) => {
  const d = db.dishes.find((x) => x.id === dishId)
  db.sells.push({ id: nextId(db, 'sl'), dishId, until, note: note || '', by, at: isoDT(now) })
  notify(db, { to: ['role:cook', 'role:waiter'], icon: 'flag', kind: 'info', title: `Продать срочно: ${d.name.toLowerCase()}`, text: `до ${until.slice(11)}${until.slice(0, 10) !== isoDate(now) ? `, ${dm(until)}` : ''}`, at: isoDT(now), go: '/stop' })
})

export const removeSell = async (id) => mutate((db) => { db.sells = db.sells.filter((s) => s.id !== id) })

/* ==================== дела руководства ==================== */

export const getTodos = () => view((db) => db.todos.slice().sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || ((a.due || '9') > (b.due || '9') ? 1 : -1)))

export const addTodo = async ({ kind, text, who, due }) => mutate((db, now) => {
  db.todos.push({ id: nextId(db, 'td'), kind, text, who, due, done: null, at: isoDT(now) })
  notify(db, { to: [`role:${who}`], icon: 'list', kind: 'info', title: 'Новое дело для руководства', text, at: isoDT(now), go: '/todos' })
})

export const toggleTodo = async (id) => mutate((db, now) => {
  const t = db.todos.find((x) => x.id === id)
  t.done = t.done ? null : isoDT(now)
})

export const deleteTodo = async (id) => mutate((db) => { db.todos = db.todos.filter((t) => t.id !== id) })

/* ==================== цеха ==================== */

export const getStations = () => view((db, now) => {
  const today = isoDate(now)
  return db.stations.map((s) => ({
    ...s,
    members: db.employees.filter((e) => e.station === s.id && e.active !== false).map((e) => e.name),
    notes: db.stationNotes.filter((n) => n.stationId === s.id && n.at.startsWith(today)),
    tasks: db.tasks.filter((t) => t.stationId === s.id && t.date === today),
  }))
})

export const getStation = (id) => view((db, now) => {
  const s = db.stations.find((x) => x.id === id)
  if (!s) return null
  const today = isoDate(now)
  return {
    ...s,
    members: db.employees.filter((e) => e.station === id && e.active !== false),
    notes: db.stationNotes.filter((n) => n.stationId === id).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12),
    tasks: db.tasks.filter((t) => t.stationId === id && t.date === today).map((t) => ({ ...t, who: s.name })),
    today,
  }
})

/** Цех сотрудника и сегодняшние замечания для него */
export const getMyStation = (empId) => view((db, now) => {
  const e = emp(db, empId)
  const s = e && db.stations.find((x) => x.id === e.station)
  if (!s) return null
  return { ...s, notes: db.stationNotes.filter((n) => n.stationId === s.id && n.at.startsWith(isoDate(now))).sort((a, b) => (a.at < b.at ? 1 : -1)) }
})

export const addStationNote = async ({ stationId, kind, text, pic, by }) => mutate((db, now) => {
  db.stationNotes.push({ id: nextId(db, 'sn'), stationId, kind, text, pic: pic || null, by, at: isoDT(now) })
  const s = db.stations.find((x) => x.id === stationId)
  const people = db.employees.filter((e) => e.station === stationId).map((e) => `emp:${e.id}`)
  notify(db, { to: people, icon: kind === 'good' ? 'star' : 'info', kind: kind === 'good' ? 'done' : 'wait', title: kind === 'good' ? `${s.name}: хорошо` : `${s.name}: что не так`, text, at: isoDT(now), go: '/shift' })
})

export const addStationTask = async ({ stationId, title, until, by }) => mutate((db, now) => {
  db.tasks.push({ id: nextId(db, 't'), date: isoDate(now), templateId: null, stationId, title, empId: null, until, photo: false, kind: 'check', status: 'wait', doneAt: null, reason: null, comment: null, pic: null, by })
  const s = db.stations.find((x) => x.id === stationId)
  notify(db, { to: db.employees.filter((e) => e.station === stationId).map((e) => `emp:${e.id}`), icon: 'list', kind: 'info', title: `Задача цеху «${s.name}»`, text: `${title}, до ${until}`, at: isoDT(now), go: '/check' })
})

/* ==================== правила ==================== */

export const getRules = (empId) => view((db) => {
  const cats = {}
  db.rules.forEach((r) => (cats[r.cat] = cats[r.cat] || []).push(r))
  const acked = db.rulesAck.filter((a) => a.version === db.rulesVersion)
  return {
    cats: Object.entries(cats), version: db.rulesVersion, count: db.rules.length,
    mine: empId ? acked.some((a) => a.empId === empId) : true,
    acked: acked.length,
    team: db.employees.filter((e) => e.active !== false).map((e) => ({ id: e.id, name: e.name, ok: acked.some((a) => a.empId === e.id) })),
  }
})

export const ackRules = async (empId) => mutate((db, now) => {
  db.rulesAck = db.rulesAck.filter((a) => a.empId !== empId)
  db.rulesAck.push({ empId, version: db.rulesVersion, at: isoDT(now) })
})

export const saveRule = async (rule) => mutate((db, now) => {
  const i = db.rules.findIndex((r) => r.id === rule.id)
  if (i >= 0) db.rules[i] = rule
  else db.rules.push({ ...rule, id: nextId(db, 'rl') })
  db.rulesVersion += 1
  notify(db, { to: ['role:cook', 'role:waiter', 'role:manager'], icon: 'book', kind: 'info', title: 'Правила обновились', text: 'прочитайте и отметьте «Ознакомился»', at: isoDT(now), go: '/rules' })
})

export const deleteRule = async (id) => mutate((db) => { db.rules = db.rules.filter((r) => r.id !== id) })

/* ==================== панель управления ==================== */

export const saveEmployee = async (e) => mutate((db, now) => {
  const i = db.employees.findIndex((x) => x.id === e.id)
  if (i >= 0) { db.employees[i] = { ...db.employees[i], ...e }; return e.id }
  const id = nextId(db, 'e')
  db.employees.push({ medUntil: addDays(isoDate(now), 365), medFlag: false, appRole: 'other', bonus: 10000, active: true, salary: Math.round((e.rate * 15) / 1000) * 1000, ...e, id })
  // смены на неделю вперёд через день
  for (let d = 0; d < 8; d += 2) db.shifts.push({ id: nextId(db, 's'), empId: id, date: addDays(isoDate(now), d), start: e.start, end: e.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false, lunchPlan: e.lunch })
  return id
})

export const archiveEmployee = async (id) => mutate((db, now) => {
  const e = db.employees.find((x) => x.id === id)
  e.active = false
  db.shifts = db.shifts.filter((s) => !(s.empId === id && s.date > isoDate(now)))
})

export const saveDish = async (d) => mutate((db) => {
  const i = db.dishes.findIndex((x) => x.id === d.id)
  if (i >= 0) db.dishes[i] = { ...db.dishes[i], ...d }
  else db.dishes.push({ ...d, id: nextId(db, 'd') })
})

export const deleteDish = async (id) => mutate((db) => { db.dishes = db.dishes.filter((d) => d.id !== id) })

export const saveProduct = async (p) => mutate((db) => {
  const i = db.products.findIndex((x) => x.id === p.id)
  if (i >= 0) db.products[i] = { ...db.products[i], ...p }
  else db.products.push({ q: 0, use: 1, exp: 7, lowFlag: false, ...p, id: nextId(db, 'p') })
})

export const deleteProduct = async (id) => mutate((db) => { db.products = db.products.filter((p) => p.id !== id) })

export const saveStation = async (s) => mutate((db) => {
  const i = db.stations.findIndex((x) => x.id === s.id)
  if (i >= 0) db.stations[i] = s
  else db.stations.push({ ...s, id: nextId(db, 'st') })
})

export const deleteStation = async (id) => mutate((db) => {
  db.stations = db.stations.filter((s) => s.id !== id)
  db.employees.forEach((e) => { if (e.station === id) e.station = null })
})

export const saveCafe = async (patch) => mutate((db) => { Object.assign(db.cafe, patch) })

export const getAllEmployees = () => view((db) => db.employees.filter((e) => e.active !== false))
