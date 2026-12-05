import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { installDemoMode } from './demo'

// ChakraProvider + theme live in App.jsx. In demo mode the fake API is installed before first render.
installDemoMode().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
