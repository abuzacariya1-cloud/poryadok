import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/app.css'
import App from './App.jsx'
import { AppProvider } from './app/AppContext.jsx'

createRoot(document.getElementById('root')).render(<AppProvider><App /></AppProvider>)

// Работа без интернета и установка на главный экран
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
