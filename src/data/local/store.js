// Хранилище демо: вся «база» лежит в localStorage браузера.
// Когда появится Supabase, этот файл просто перестанет использоваться.

import { isoDate, addDays, daysBetween } from '../../lib/time.js'
import { seed } from './seed.js'
import { runRules } from './rules.js'

const KEY = 'poryadok.db'
const VERSION = 4
const IDLE_MS = 3 * 3600 * 1000 // столько простоя не считаем прошедшим временем

const listeners = new Set()
let memory = null

/* ---------- чтение и запись ---------- */
function load() {
  try {
    const s = localStorage.getItem(KEY)
    if (s) {
      const o = JSON.parse(s)
      if (o.meta && o.meta.version === VERSION) return o
    }
  } catch { /* приватный режим: работаем из памяти */ }
  return memory
}

function commit(db) {
  memory = db
  db.meta.real = Date.now()
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch { /* места нет или запись запрещена: данные останутся до закрытия вкладки */ }
  emit()
}

function emit() {
  listeners.forEach((f) => f())
}

export function subscribe(f) {
  listeners.add(f)
  return () => listeners.delete(f)
}

/* ---------- время демо ---------- */
export const nowOf = (db) => new Date(db.meta.clock.virtual + (Date.now() - db.meta.clock.real))
export function nowDate() {
  return nowOf(read())
}

/** Сдвиг всех дат базы, чтобы демо всегда показывало «сегодня» */
function shiftDates(value, n) {
  if (typeof value === 'string') return /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) ? addDays(value, n) : value
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, n))
  if (value && typeof value === 'object') {
    const o = {}
    for (const k in value) o[k] = shiftDates(value[k], n)
    return o
  }
  return value
}

function open() {
  const today = isoDate(new Date())
  let db = load()
  if (!db) db = seed(today)
  // долго не открывали: время демо на это время останавливается
  const last = db.meta.real || db.meta.clock.real
  if (Date.now() - last > IDLE_MS) {
    db.meta.clock = { virtual: db.meta.clock.virtual + (last - db.meta.clock.real), real: Date.now() }
  }
  // наступил другой день: переносим все даты, чтобы данные оставались свежими
  const diff = daysBetween(db.meta.realDay, today)
  if (diff !== 0) {
    const clock = new Date(nowOf(db))
    clock.setDate(clock.getDate() + diff)
    db = shiftDates(db, diff)
    db.meta.clock = { virtual: clock.getTime(), real: Date.now() }
    db.meta.realDay = today
  }
  runRules(db, nowOf(db))
  commit(db)
  return db
}

export function read() {
  if (!memory) open()
  return memory
}

/**
 * Любое изменение базы. Возвращает { result, undo }:
 * undo() вернёт всё как было (кнопка «Отменить»).
 */
export function mutate(fn) {
  if (!memory) open()
  const db = load()
  const before = JSON.stringify(db)
  const result = fn(db, nowOf(db))
  runRules(db, nowOf(db))
  commit(db)
  return {
    result,
    undo: async () => {
      const current = load()
      const prev = JSON.parse(before)
      prev.meta.clock = current.meta.clock
      runRules(prev, nowOf(prev))
      commit(prev)
    },
  }
}

export function nextId(db, prefix) {
  db.meta.seq += 1
  return `${prefix}${db.meta.seq}`
}

/* ---------- управление демо ---------- */
export function setClock(date) {
  mutate((db) => {
    db.meta.clock = { virtual: date.getTime(), real: Date.now() }
  })
}

export function resetDemo() {
  const db = seed(isoDate(new Date()))
  runRules(db, nowOf(db))
  commit(db)
}

/* ---------- связь окон и ход времени ---------- */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return
    try {
      memory = JSON.parse(e.newValue)
      emit()
    } catch { /* чужая или повреждённая запись */ }
  })
  setInterval(() => {
    if (!memory) return
    const db = load()
    if (runRules(db, nowOf(db))) commit(db)
    else emit()
  }, 15000)
}
