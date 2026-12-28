import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app.jsx'
import './style.css'

const root = document.getElementById('root')
const data = document.getElementById('rota-bootstrap')
if (data) hydrateRoot(root, <App initial={JSON.parse(data.textContent)} />)
else createRoot(root).render(<App />)
