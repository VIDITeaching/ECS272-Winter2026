import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import HW2 from './HW2.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HW2 />
  </StrictMode>,
)
