// Графики, понятные без объяснений. Данные: [['подпись', число], ...]
import { rub, rubShort } from '../lib/format.js'

export const Bars = ({ data, value, onChange, format = rub, height }) => {
  const max = Math.max(...data.map((d) => d[1]), 1)
  return (
    <div className="bars" style={height ? { height } : undefined}>
      {data.map((d, i) => (
        <button key={d[0] + i} type="button" className={i === value ? 'on' : ''} aria-pressed={i === value} aria-label={`${d[0]}: ${format(d[1])}`} onClick={() => onChange(i)}>
          <i style={{ height: `${Math.max(6, Math.round((d[1] / max) * 100))}%` }} />
        </button>
      ))}
    </div>
  )
}

export const AxisLabels = ({ data, value }) => (
  <div className="xs">{data.map((d, i) => <span key={d[0] + i} className={i === value ? 'cur' : ''}>{d[0]}</span>)}</div>
)

export function AreaChart({ data, value, onChange }) {
  const W = 300
  const H = 84
  const max = Math.max(...data.map((d) => d[1]), 1) * 1.12
  const n = data.length
  const p = data.map((d, i) => [n > 1 ? 8 + (i * (W - 16)) / (n - 1) : W / 2, H - 6 - (d[1] / max) * (H - 14)])
  let line = `M${p[0][0]} ${p[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const m = (p[i][0] + p[i + 1][0]) / 2
    line += `C${m} ${p[i][1]} ${m} ${p[i + 1][1]} ${p[i + 1][0]} ${p[i + 1][1]}`
  }
  const cur = p[Math.min(value, n - 1)]
  return (
    <>
      <div className="area">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="af" d={`${line}L${p[n - 1][0]} ${H}L${p[0][0]} ${H}Z`} />
          <path className="al" d={line} />
        </svg>
        <i style={{ left: `${(cur[0] / W) * 100}%`, top: `${(cur[1] / H) * 100}%` }} />
        <div className="hit">
          {data.map((d, i) => <button key={d[0] + i} type="button" aria-pressed={i === value} aria-label={`${d[0]}: ${rub(d[1])}`} onClick={() => onChange(i)} />)}
        </div>
      </div>
      <AxisLabels data={data} value={value} />
    </>
  )
}

export function Donut({ data, total }) {
  const R = 44
  const C = 2 * Math.PI * R
  const sum = data.reduce((s, e) => s + e[1], 0) || 1
  const gap = data.length > 1 ? 2.2 : 0
  const pct = data.map((e) => Math.round((e[1] / sum) * 100))
  if (pct.length) pct[0] += 100 - pct.reduce((s, x) => s + x, 0)
  let acc = 0
  return (
    <div className="don">
      <figure>
        <svg viewBox="0 0 110 110" aria-hidden="true">
          {data.map((e, i) => {
            const len = (e[1] / sum) * C
            const off = -acc
            acc += len
            return <circle key={e[0]} cx="55" cy="55" r={R} style={{ stroke: `var(--d${i + 1})` }} strokeDasharray={`${Math.max(1, len - gap)} ${C}`} strokeDashoffset={off} transform="rotate(-90 55 55)" />
          })}
        </svg>
        <b>{rubShort(total)}</b>
      </figure>
      <ul>{data.map((e, i) => <li key={e[0]}><i style={{ background: `var(--d${i + 1})` }} /><span>{e[0]}</span><b>{pct[i]}%</b></li>)}</ul>
    </div>
  )
}

export const Ring = ({ part, light, size }) => (
  <svg className="ring" viewBox="0 0 56 56" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
    <circle cx="28" cy="28" r="23" stroke={light ? 'rgba(255,255,255,.28)' : 'var(--track)'} />
    <circle cx="28" cy="28" r="23" stroke={light ? '#fff' : 'var(--acc)'} strokeLinecap="round" strokeDasharray={`${144.5 * Math.min(1, part || 0)} 144.5`} transform="rotate(-90 28 28)" />
  </svg>
)

/** Горизонтальные полоски: [['название', число, 'подпись']] */
export const Meter = ({ rows }) => {
  const max = Math.max(...rows.map((r) => r[1]), 1)
  return <div className="meter">{rows.map((r) => <div key={r[0]}><span>{r[0]}</span><b>{r[2]}</b><span className="lvl"><i style={{ width: `${Math.max(3, (r[1] / max) * 100)}%` }} /></span></div>)}</div>
}

/** Полоска остатка с чёрточкой минимума */
export const Level = ({ p, thick }) => (
  <span className={`lvl ${thick ? 'thick' : ''} ${p.zero ? 'l' : p.low ? 'w' : ''}`}>
    <i style={{ width: `${Math.min(100, (p.q / p.norm) * 100)}%` }} />
    <s style={{ left: `${Math.min(99, (p.min / p.norm) * 100)}%` }} />
  </span>
)
