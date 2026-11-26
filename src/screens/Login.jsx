import { useApp } from '../app/AppContext.jsx'
import { ROLES } from '../app/roles.js'
import { Icon, Leaf } from '../components/ui.jsx'

export default function Login() {
  const { login } = useApp()
  return (
    <div className="login">
      <Leaf />
      <span className="logo"><Icon name="logo" /></span>
      <h1>Порядок</h1>
      <p>Управляйте кафе с телефона: кто вышел, что сделано, что закончилось и сколько заработали.</p>
      <h2 className="sect">Войти как</h2>
      {Object.entries(ROLES).map(([key, r]) => (
        <button key={key} type="button" className="who tap" onClick={() => login(key)}>
          <span className="tile"><Icon name={r.icon} /></span>
          <span><b>{r.title}</b><span className="d">{r.person.split(' ')[0]}, {r.hint}</span></span>
          <Icon name="chev" className="chv" />
        </button>
      ))}
      <p style={{ fontSize: 15, textAlign: 'center', marginTop: 6 }}>Демо на тестовых данных, пароль не нужен</p>
    </div>
  )
}
