import { createRoot } from 'react-dom/client'
import '@fontsource-variable/onest'
import './styles.css'
import { App } from './App.tsx'

const container = document.getElementById('root')
if (!container) throw new Error('В index.html нет элемента #root')
createRoot(container).render(<App />)
