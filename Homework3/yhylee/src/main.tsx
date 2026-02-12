import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import HW3 from './HW3.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HW3 />
  </StrictMode>,
)
