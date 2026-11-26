// Работа с датой и временем. В базе всё хранится строками:
// дата «2026-11-24», время «14:30», момент «2026-11-24T14:30».

export const pad = (n) => String(n).padStart(2, '0')
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const isoDT = (d) => `${isoDate(d)}T${hm(d)}`

export function parseDate(s) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  const [h, mi] = s.length > 10 ? s.slice(11, 16).split(':').map(Number) : [0, 0]
  return new Date(y, m - 1, d, h, mi)
}

export function addDays(s, n) {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return s.length > 10 ? isoDT(d) : isoDate(d)
}

export const daysBetween = (a, b) =>
  Math.round((parseDate(b.slice(0, 10)) - parseDate(a.slice(0, 10))) / 864e5)

export const toMin = (t) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const fromMin = (m) => `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad((((m % 60) + 60) % 60))}`

export const minutesBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 60000)

const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
const WDL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

export const weekday = (s) => parseDate(s).getDay()
export const wdShort = (s) => WD[weekday(s)]
export const wdLong = (s) => WDL[weekday(s)]
export const dm = (s) => `${s.slice(8, 10)}.${s.slice(5, 7)}`
export const dayMonth = (s) => `${Number(s.slice(8, 10))} ${MON[Number(s.slice(5, 7)) - 1]}`
export const timeOf = (s) => s.slice(11, 16)

/** «сегодня в 14:30», «вчера в 22:40», «20.11» */
export function whenText(at, today) {
  const d = daysBetween(at, today)
  if (d === 0) return `сегодня в ${timeOf(at)}`
  if (d === 1) return `вчера в ${timeOf(at)}`
  return dm(at)
}

export function durationText(min) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h && m) return `${h} ч ${m} мин`
  return h ? `${h} ч` : `${m} мин`
}
