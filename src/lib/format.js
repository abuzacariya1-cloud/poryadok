// Единые правила показа сумм, количества и слов во всём приложении.

const NB = ' ' // неразрывный пробел, чтобы «12 500 ₽» не рвалось по строкам

export const rub = (n) =>
  `${n < 0 ? '−' : ''}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, NB)}${NB}₽`

/** Крупные суммы коротко: «988 тыс», «4,1 млн» */
export const rubShort = (n) => {
  const a = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (a >= 1e6) return `${sign}${(a / 1e6).toFixed(1).replace('.', ',')}${NB}млн`
  if (a >= 1e5) return `${sign}${Math.round(a / 1e3)}${NB}тыс`
  return rub(n)
}

export const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',')
export const qty = (n, unit) => `${num(n)}${NB}${unit}`
export const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))}`

/** plural(5, 'заявка', 'заявки', 'заявок') → «5 заявок» */
export function plural(n, one, few, many) {
  return `${n} ${word(n, one, few, many)}`
}
export function word(n, one, few, many) {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return many
  if (b === 1) return one
  if (b > 1 && b < 5) return few
  return many
}

export const firstName = (full) => full.split(' ')[0]
export const initials = (full) => full.split(' ').map((w) => w[0]).join('')
export const round1 = (n) => Math.round(n * 10) / 10

/** Процент изменения: { up: true, text: '8%' } */
export function change(cur, prev) {
  if (!prev) return { up: true, same: true, text: '0%', value: 0 }
  const v = Math.round(((cur - prev) / Math.abs(prev)) * 100)
  return { up: v >= 0, same: v === 0, text: `${Math.abs(v)}%`, value: v }
}
