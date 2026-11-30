import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { ensureAdmin } from './lib/store'

ensureAdmin().then(() =>
  ReactDOM.createRoot(document.getElementById('root')).render(<App />))
