// Правила, которые срабатывают сами: просрочка, долгий обед, «не отметился»,
// мало на складе, закрытие приёма заявок, смена дня и передача смены.
// В настоящей версии это делает сервер по расписанию.

import { isoDate, isoDT, hm, toMin, addDays, daysBetween, weekday } from '../../lib/time.js'
import { firstName, qty, round1, word } from '../../lib/format.js'

const BOSS = ['role:manager', 'role:owner']

function newId(db, p) {
  db.meta.seq += 1
  return `${p}${db.meta.seq}`
}

export function notify(db, n) {
  db.notifications.unshift({ id: newId(db, 'n'), readBy: [], ...n })
}

const emp = (db, id) => db.employees.find((e) => e.id === id)

/** Возвращает true, если что-то изменилось */
export function runRules(db, now) {
  let changed = false
  const today = isoDate(now)
  const time = hm(now)
  const at = isoDT(now)

  while (db.meta.lastDay < today) {
    closeDay(db, db.meta.lastDay)
    db.meta.lastDay = addDays(db.meta.lastDay, 1)
    openDay(db, db.meta.lastDay)
    changed = true
  }

  // дела: срок прошёл
  db.tasks.forEach((t) => {
    if (t.date !== today || t.status !== 'wait' || t.until >= time) return
    t.status = 'late'
    changed = true
    const e = emp(db, t.empId)
    notify(db, { to: BOSS, icon: 'alert', kind: 'late', title: `Просрочено: ${t.title.toLowerCase()}`, text: `${e ? firstName(e.name) : 'никто не назначен'}, срок был в ${t.until}`, at, go: '/tasks' })
    if (e) notify(db, { to: [`emp:${e.id}`], icon: 'alert', kind: 'late', title: t.title, text: `срок был в ${t.until}`, at, go: '/check' })
  })

  // смены: долгий обед и «ещё не отметился»
  db.shifts.forEach((s) => {
    if (s.date !== today || s.out) return
    const e = emp(db, s.empId)
    // время обеда по графику
    if (s.in && !s.lunchStart && !s.lunchMin && !s.lunchCalled && s.lunchPlan && time >= s.lunchPlan) {
      s.lunchCalled = true
      changed = true
      notify(db, { to: [`emp:${e.id}`], icon: 'meal', kind: 'info', title: 'Время обеда', text: `по графику в ${s.lunchPlan}, ${db.cafe.lunchLimit} минут. Нажмите «Начать обед»`, at, go: '/shift', sound: true })
      notify(db, { to: BOSS, icon: 'meal', kind: 'info', title: `Время обеда: ${firstName(e.name)}`, text: `по графику в ${s.lunchPlan}`, at, go: `/emp/${e.id}`, sound: true })
    }
    // обед закончился: отметиться должны и сотрудник, и управляющий
    const over = s.lunchStart ? toMin(time) - toMin(s.lunchStart) - db.cafe.lunchLimit : -1
    if (s.lunchStart && over >= 0 && !s.lunchEnded) {
      s.lunchEnded = true
      changed = true
      notify(db, { to: [`emp:${e.id}`], icon: 'meal', kind: 'wait', title: 'Обед закончился', text: 'вернитесь и нажмите «Я вернулся с обеда»', at, go: '/shift', sound: true })
      notify(db, { to: BOSS, icon: 'meal', kind: 'wait', title: `Обед закончился: ${firstName(e.name)}`, text: 'отметьте возвращение', at, go: `/emp/${e.id}`, sound: true })
    }
    // задерживается: напоминание каждые 5 минут
    const step = db.cafe.lunchRemind || 5
    if (s.lunchStart && over >= step && Math.floor(over / step) > (s.lunchReminded || 0)) {
      s.lunchReminded = Math.floor(over / step)
      s.lunchLong = true
      changed = true
      notify(db, { to: [`emp:${e.id}`], icon: 'alert', kind: 'late', title: 'Вы задерживаетесь с обеда', text: `уже ${db.cafe.lunchLimit + over} минут`, at, go: '/shift', sound: true })
      notify(db, { to: BOSS, icon: 'alert', kind: 'late', title: `${firstName(e.name)} задерживается с обеда`, text: `уже ${db.cafe.lunchLimit + over} минут`, at, go: `/emp/${e.id}`, sound: true })
    }
    if (!s.in && !s.noShow && !s.absent && toMin(time) >= toMin(s.start) + 10) {
      s.noShow = true
      changed = true
      notify(db, { to: BOSS, icon: 'userx', kind: 'wait', title: `${firstName(e.name)}: пока нет отметки`, text: `смена с ${s.start}`, at, go: '/staff' })
    }
  })

  // банкет: напомнить кухне и залу за 2 часа
  ;(db.banquets || []).forEach((b) => {
    if (b.date !== today || b.reminded || b.status === 'cancel' || toMin(b.time) - toMin(time) > 120) return
    b.reminded = true
    changed = true
    notify(db, { to: ['role:cook', 'role:waiter', ...BOSS], icon: 'cal', kind: 'info', title: `Банкет в ${b.time}`, text: `${b.title}, ${b.guests} гостей`, at, go: '/shift', sound: true })
  })

  // склад: стало меньше минимума
  db.products.forEach((p) => {
    if (p.q < p.min && !p.lowFlag) {
      p.lowFlag = true
      changed = true
      notify(db, { to: BOSS, icon: 'box', kind: 'wait', title: `Мало: ${p.name.toLowerCase()}`, text: `осталось ${qty(p.q, p.unit)}, минимум ${qty(p.min, p.unit)}`, at, go: '/stock/rest' })
    } else if (p.q >= p.min && p.lowFlag) {
      p.lowFlag = false
      changed = true
    }
  })

  // медкнижки: напоминание за 30 дней
  db.employees.forEach((e) => {
    const left = daysBetween(today, e.medUntil)
    if (left <= 30 && !e.medFlag) {
      e.medFlag = true
      changed = true
      if (left !== 12) notify(db, { to: BOSS, icon: 'med', kind: 'wait', title: `Медкнижка: ${firstName(e.name)}`, text: `осталось ${left} ${word(left, 'день', 'дня', 'дней')}`, at, go: `/emp/${e.id}` })
    }
  })

  // срок приёма заявок
  const left = toMin(db.cafe.deadline) - toMin(time)
  if (left > 0 && left <= 30 && db.meta.deadlineWarn !== today) {
    db.meta.deadlineWarn = today
    changed = true
    notify(db, { to: ['role:cook'], icon: 'cart', kind: 'info', title: 'Скоро закроется приём заявок', text: `до ${db.cafe.deadline}`, at, go: '/buy' })
  }
  if (left <= 0 && db.meta.deadlineDone !== today) {
    db.meta.deadlineDone = today
    changed = true
    notify(db, { to: BOSS, icon: 'cart', kind: 'info', title: 'Список закупки готов', text: 'приём заявок на завтра закрыт', at, go: '/stock/buy' })
  }
  return changed
}

/* ---------- смена дня ---------- */

function closeDay(db, date) {
  const tasks = db.tasks.filter((t) => t.date === date)
  const done = tasks.filter((t) => t.status === 'done').length
  db.taskStats.push({ date, all: tasks.length, done })

  // передача смены собирается сама из чек-листов
  const onShift = db.shifts.filter((s) => s.date === date && s.in).sort((a, b) => (a.end < b.end ? 1 : -1))
  const last = onShift[0] && emp(db, onShift[0].empId)
  db.handovers.push({
    id: newId(db, 'h'), date, by: last ? last.name : 'Вечерняя смена', all: tasks.length, done,
    skipped: tasks.filter((t) => t.status !== 'done').map((t) => ({ title: t.title, reason: t.reason || 'Без отметки' })),
    notes: db.shiftNotes.filter((n) => n.date === date).map(({ text, by, at }) => ({ text, by, at })),
    acceptedBy: [],
  })
  db.shiftNotes = db.shiftNotes.filter((n) => n.date !== date)

  // смены, которые забыли закрыть
  db.shifts.forEach((s) => {
    if (s.date === date && !s.in && !s.absent) s.absent = 'Не отмечен'
    if (s.date !== date || !s.in || s.out) return
    s.out = s.end
    if (s.lunchStart) {
      s.lunchMin += 30
      s.lunchStart = null
    }
  })

  // деньги: выручка и постоянные расходы за день
  const op = (time, kind, cat, title, amount) => db.ops.push({ id: newId(db, 'o'), date, time, kind, cat, title, amount, by: '' })
  op('23:10', 'in', 'Выручка', 'Выручка за день', db.plan.date === date ? db.plan.total : 120000)
  const eaten = db.plan.date === date ? db.plan.total * 0.31 : 37000
  const paid = db.ops.filter((o) => o.date === date && o.cat === 'Продукты').reduce((s, o) => s + o.amount, 0)
  if (eaten > paid) op('19:10', 'out', 'Продукты', 'Вечерняя закупка', Math.round(eaten - paid))
  op('23:20', 'out', 'Зарплаты', 'Зарплаты за день', 36000)
  op('23:20', 'out', 'Аренда', 'Аренда за день', 14000)
  op('23:20', 'out', 'Свет', 'Электричество за день', 3600)
  op('23:20', 'out', 'Вода', 'Вода за день', 1400)

  // склад: продукты, которые ушли за день, и сроки годности
  db.products.forEach((p) => {
    const q = Math.min(p.q, round1(p.use))
    if (q > 0) {
      p.q = round1(p.q - q)
      db.moves.push({ id: newId(db, 'm'), productId: p.id, type: 'sale', q: -q, reason: 'Продажи', by: '', at: `${date}T23:00` })
    }
    p.exp = Math.max(0, p.exp - 1)
  })
}

function openDay(db, date) {
  const prev = db.ops.find((o) => o.date === addDays(date, -7) && o.cat === 'Выручка' && o.kind === 'in')
  db.plan = { date, total: Math.round(((prev ? prev.amount : 130000) * 1.06) / 100) * 100 }
  db.cafe.nudged = {}

  // график всегда есть на неделю вперёд
  const ahead = addDays(date, 7)
  db.employees.forEach((e, i) => {
    if (db.shifts.some((s) => s.empId === e.id && s.date === ahead)) return
    if ((i * 2 + daysBetween('2026-01-01', ahead) + 600) % 3 === 0) return
    if (e.active === false) return
    db.shifts.push({ id: newId(db, 's'), empId: e.id, date: ahead, start: e.start, end: e.end, in: null, out: null, lunchStart: null, lunchMin: 0, lunchLong: false, lunchPlan: e.lunch, absent: null })
  })

  db.tasks = db.tasks.filter((t) => daysBetween(t.date, date) <= 2)
  db.notifications = db.notifications.filter((n) => daysBetween(n.at, date) <= 2)
  db.sells = (db.sells || []).filter((s) => s.until.slice(0, 10) >= date)
  generateTasks(db, date)
}

/** Дела на день из шаблонов: на кого смена, тому и дело */
export function generateTasks(db, date) {
  const wd = weekday(date)
  const turn = {}
  db.templates.forEach((tpl) => {
    if (tpl.days.length && !tpl.days.includes(wd)) return
    tpl.items.forEach((it) => {
      const people = db.shifts
        .filter((s) => s.date === date)
        .map((s) => ({ s, e: emp(db, s.empId) }))
        .filter(({ s, e }) => e.group === it.group && s.start <= it.until && s.end >= it.until)
      const any = people.length ? people : db.shifts.filter((s) => s.date === date).map((s) => ({ s, e: emp(db, s.empId) })).filter(({ e }) => e.group === it.group)
      const k = it.group
      turn[k] = (turn[k] || 0) + 1
      const who = any.length ? any[turn[k] % any.length].e.id : null
      db.tasks.push({ id: newId(db, 't'), date, templateId: tpl.id, title: it.text, empId: who, until: it.until, photo: it.photo, kind: it.kind, status: 'wait', doneAt: null, reason: null, comment: null, pic: null })
    })
  })
}
