import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import App from './App.jsx'
import { getInitialTheme, applyTheme } from './useTheme'

// Set the saved/preferred theme on <html> before React renders anything,
// so a returning dark-mode user doesn't see a flash of the light theme
// while the app mounts.
applyTheme(getInitialTheme())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)