// Элементы выбора: минимум печати, крупные кнопки.
import { useRef } from 'react'
import { Icon } from './ui.jsx'

/** Переключатель-капсула: [['значение', 'Название', счётчик]] */
export const Segmented = ({ value, onChange, items }) => (
  <div className="seg" role="group">
    {items.map(([v, label, count]) => (
      <button key={v} type="button" className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>
        {label}{count ? <em>{count}</em> : null}
      </button>
    ))}
  </div>
)

export const Chips = ({ value, onChange, items, scroll }) => (
  <div className={`chips ${scroll ? 'scroll' : ''}`}>
    {items.map((it) => {
      const [v, label] = Array.isArray(it) ? it : [it, it]
      return <button key={v} type="button" className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{label}</button>
    })}
  </div>
)

export const Stepper = ({ value, sub, onMinus, onPlus, small }) => (
  <div className={`stp ${small ? 's' : ''}`}>
    <button type="button" className="tap" onClick={onMinus} aria-label="Меньше"><Icon name="minus" /></button>
    <output aria-live="polite">{value}{sub && <small>{sub}</small>}</output>
    <button type="button" className="tap" onClick={onPlus} aria-label="Больше"><Icon name="plus" /></button>
  </div>
)

export const SearchField = ({ value, onChange, placeholder = 'Найти' }) => (
  <label className="fld">
    <Icon name="search" />
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" />
  </label>
)

export const TextField = ({ value, onChange, placeholder, label }) => (
  <label className="fld"><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder} autoComplete="off" /></label>
)

export const Switch = ({ on, onChange, children }) => (
  <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}><span>{children}</span><i /></button>
)

/** Фото сжимается прямо в телефоне, чтобы не занимать много места */
export function compress(file, max = 720) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.6))
    }
    img.onerror = reject
    img.src = url
  })
}

export function PhotoInput({ value, onChange, label = 'Сделать фото' }) {
  const ref = useRef()
  if (value) {
    return (
      <div className="photo">
        <img src={value} alt="Фото" />
        <button type="button" aria-label="Убрать фото" onClick={() => onChange(null)}><Icon name="x" /></button>
      </div>
    )
  }
  return (
    <span className="sec soft filebtn tap">
      <Icon name="cam" />{label}
      <input ref={ref} type="file" accept="image/*" capture="environment" aria-label={label} onChange={async (e) => {
        const f = e.target.files[0]
        if (!f) return
        try { onChange(await compress(f)) } catch { /* не картинка */ }
      }} />
    </span>
  )
}
