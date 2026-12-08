import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './admin.css'
import AdminApp from './AdminApp'

// 後台不能被別的網站用 iframe 嵌入（避免點擊劫持）
if (window.top !== window.self) {
  document.body.textContent = ''
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AdminApp />
    </StrictMode>,
  )
}
