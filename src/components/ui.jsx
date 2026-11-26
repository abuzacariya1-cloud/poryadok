// Кирпичики интерфейса: значок, карточка, строка, плашка, пустое состояние.
import { ICONS } from './icons.js'
import { initials } from '../lib/format.js'

export const Icon = ({ name, className = '' }) => (
  <svg className={`ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] || '' }} />
)

export const Card = ({ children, className = '', ...p }) => <div className={`card ${className}`} {...p}>{children}</div>

export const Section = ({ title, count, action, onAction }) => (
  <h2 className="sect">
    {title}
    {action ? <button type="button" onClick={onAction}>{action}</button> : count != null && <span>{count}</span>}
  </h2>
)

export const Tile = ({ icon, kind = '' }) => <span className={`tile ${kind}`}><Icon name={icon} /></span>
export const Avatar = ({ name, xl }) => <span className={`av ${xl ? 'xl' : ''}`}>{initials(name)}</span>
export const Badge = ({ kind, icon, children }) => <span className={`bdg ${kind}`}>{icon && <Icon name={icon} />}{children}</span>

/** Строка списка. С onClick становится кнопкой со стрелкой. */
export function Row({ icon, kind, avatar, title, text, end, onClick, noChevron, children }) {
  const El = onClick ? 'button' : 'div'
  return (
    <El className={`row ${icon || avatar ? 'has-ic' : ''}`} {...(onClick ? { type: 'button', onClick } : {})}>
      {icon && <Tile icon={icon} kind={kind} />}
      {avatar && <Avatar name={avatar} />}
      <span style={{ minWidth: 0 }}>
        <span className="t">{title}</span>
        {text && <span className="d">{text}</span>}
        {children}
      </span>
      <span className="e">{end}{onClick && !noChevron && <Icon name="chev" className="chv" />}</span>
    </El>
  )
}

export const Empty = ({ icon = 'okc', title, children }) => (
  <Card><div className="empty"><Icon name={icon} /><b>{title}</b><span>{children}</span></div></Card>
)

export const Note = ({ kind = 'off', icon = 'info', children }) => <div className={`note ${kind}`}><Icon name={icon} /><span>{children}</span></div>

export const Big = ({ icon, children, className = '', ...p }) => (
  <button type="button" className={`big tint tap ${className}`} {...p}>{icon && <Icon name={icon} />}<span>{children}</span></button>
)
export const Sec = ({ icon, children, className = '', ...p }) => (
  <button type="button" className={`sec tap ${className}`} {...p}>{icon && <Icon name={icon} />}{children}</button>
)

export const Kv = ({ k, children, total }) => <div className={`kv ${total ? 'tot' : ''}`}><span>{k}</span><b>{children}</b></div>

export const Points = ({ n }) => (
  <Badge kind={n > 0 ? 'done' : n < 0 ? 'wait' : 'off'} icon={n > 0 ? 'up' : n < 0 ? 'down' : 'minus'}>{n > 0 ? '+' : n < 0 ? '−' : ''}{Math.abs(n)}</Badge>
)

export const STATUS = {
  on: ['done', 'okc', 'На смене'], lunch: ['wait', 'meal', 'Обед'], no: ['late', 'userx', 'Нет отметки'],
  plan: ['info', 'clock', 'Позже'], gone: ['off', 'moon', 'Смена закончена'], off: ['off', 'moon', 'Выходной'],
  absent: ['late', 'userx', 'Не вышел'],
}
export const StatusBadge = ({ status }) => <Badge kind={STATUS[status][0]} icon={STATUS[status][1]}>{STATUS[status][2]}</Badge>

export const Leaf = () => (
  <svg className="leaf" viewBox="0 0 170 160" aria-hidden="true">
    <defs>
      <linearGradient id="lf1" x1="1" x2="0"><stop offset="0" stopColor="#1F5B3C" /><stop offset=".55" stopColor="#3E8A57" /><stop offset="1" stopColor="#7DB27C" /></linearGradient>
      <linearGradient id="lf2" x1="1" x2="0"><stop offset="0" stopColor="#2C6E49" /><stop offset="1" stopColor="#9CC58F" /></linearGradient>
    </defs>
    {[[172, 52, 24, 1, 1], [176, 66, -8, 1.12, 2], [178, 92, -30, 1, 1], [176, 112, 4, 0.82, 2], [178, 138, -22, 0.78, 1]].map(([x, y, r, s, g]) => (
      <g key={y} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
        <path d="M0 0C-26-27-78-31-118-5-92 17-34 21 0 0z" fill={`url(#lf${g})`} />
        <path d="M0 0C-40-5-80-9-116-5M-28-4l-14-12M-52-7l-15-11M-76-8l-13-8M-30-3l-18 10M-56-6l-17 10M-80-7l-13 7" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1.1" />
      </g>
    ))}
  </svg>
)
