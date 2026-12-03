import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installChunkErrorReload } from './lib/appUpdate'

installChunkErrorReload()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 離線快取只在正式版註冊；?v= 讓每次新版都換一個新的 service worker 和新的快取
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(import.meta.env.VITE_APP_VERSION ?? 'dev')}`)
      .catch((error) => console.warn('Service worker 註冊失敗', error))
  })
} else if ('serviceWorker' in navigator) {
  // 開發模式：清掉之前留下的 service worker，免得拿到舊檔案
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const reg of registrations) {
      reg.unregister()
    }
  })
}
