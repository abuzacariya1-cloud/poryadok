// Общий вид экрана: шапка, содержимое, главная кнопка внизу, меню.
import { useApp } from '../app/AppContext.jsx'
import { back, useRoute } from '../app/router.js'
import { TABS, home } from '../app/roles.js'
import { getNotifications } from '../data/index.js'
import { useData, useScrolled } from '../hooks/useData.js'
import { Icon } from './ui.jsx'

export function HeaderButtons() {
  const { role, empId, nav } = useApp()
  const list = useData(() => getNotifications(role, empId), [role]) || []
  const n = list.filter((x) => !x.read).length
  return (
    <div className="ibs">
      <button type="button" className="ib tap" onClick={() => nav('/notes')} aria-label={`Уведомления: ${n}`}><Icon name="bell" />{n > 0 && <em>{n}</em>}</button>
      <button type="button" className="ib tap" onClick={() => nav('/profile')} aria-label="Профиль"><Icon name="user" /></button>
    </div>
  )
}

/**
 * title, sub — заголовок; head — своя шапка вместо обычной;
 * primary — { icon, text, onClick, disabled } главная кнопка.
 */
export default function Screen({ title, sub, head, primary, wide, children }) {
  const { role } = useApp()
  const { path } = useRoute()
  const scrolled = useScrolled(head ? 30 : 44)
  const tabs = TABS[role]
  const section = `/${path.split('/')[1]}`
  const isTab = tabs.some((t) => t[0] === section)
  const withTabs = isTab || ['/staff', '/stock'].includes(section)
  // «Назад» есть на каждом экране, кроме главного экрана роли
  const root = path === home(role)
  const deep = !isTab

  return (
    <>
      <div className={`nbar ${scrolled ? 'on' : ''}`} aria-hidden={!scrolled}>
        <div>
          {!root && <button type="button" onClick={() => back(home(role))} tabIndex={scrolled ? 0 : -1} aria-label="Назад"><Icon name="left" /></button>}
          <b>{title}</b>
        </div>
      </div>
      <main className={`main ${primary ? 'has-pb' : ''} ${withTabs ? '' : 'no-tabs'} ${wide ? 'wide' : ''}`}>
        {head || (
          <header className={`head ${root ? '' : 'deep'}`}>
            {!root && <button type="button" className="ib tap" onClick={() => back(home(role))} aria-label="Назад"><Icon name="left" /></button>}
            <div>
              <h1>{title}</h1>
              {sub && <p>{sub}</p>}
            </div>
            {!deep && <HeaderButtons />}
          </header>
        )}
        <div className="stack enter" key={section}>{children}</div>
        {primary && (
          <div className="pb">
            <button type="button" className="big tint tap" onClick={primary.onClick} disabled={primary.disabled}><Icon name={primary.icon} /><span>{primary.text}</span></button>
          </div>
        )}
      </main>
      <div className="fadeb" />
      {withTabs && <TabBar active={section} />}
    </>
  )
}

function TabBar({ active }) {
  const { role, nav } = useApp()
  const tabs = TABS[role]
  const cur = tabs.some((t) => t[0] === active) ? active : '/more'
  return (
    <nav className="tabs frost" aria-label="Меню">
      {tabs.map(([p, label, icon]) => (
        <button key={p} type="button" className={p === cur ? 'on' : ''} aria-current={p === cur ? 'page' : undefined} onClick={() => nav(p)}><Icon name={icon} />{label}</button>
      ))}
    </nav>
  )
}
