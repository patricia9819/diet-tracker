import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './style.css'

// React 會替每一種事件掛監聽，連我們沒用到的「動畫又播完一輪」也有。只要有人在聽，花每搖一輪瀏覽器就得叫醒程式一次，
// 花園和花房會因此一直重算、耗電，所以這一種不掛（對話框是掛在 body 上）
const root = document.getElementById('root')!
for (const el of [root, document.body]) {
  const add = el.addEventListener
  el.addEventListener = function (this: HTMLElement, type: string, ...rest: [EventListener, AddEventListenerOptions?]) { if (type !== 'animationiteration') add.call(this, type, ...rest) } as typeof add
}

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// 標題字型等畫面出來後再載入，不擋住第一次顯示
const font = document.createElement('link')
font.rel = 'stylesheet'
font.href = 'https://fonts.googleapis.com/css2?family=Huninn&display=swap'
document.head.appendChild(font)

// Claude App 的檢視器有時會讓頁面框比螢幕高，固定在底部的功能列會被切到螢幕外。
// 用 IntersectionObserver 量出頁面框實際露在螢幕上的範圍；量不到時，可在 App 裡手動把功能列往上移。
;(() => {
  const w = window as unknown as { __navAuto: number; __navInfo: Record<string, unknown>; __navApply: () => void }
  w.__navAuto = 0
  w.__navInfo = {}
  w.__navApply = () => {
    let manual = 0
    try { manual = Number(localStorage.getItem('nav-lift') || 0) || 0 } catch { /* 無法讀取 */ }
    document.documentElement.style.setProperty('--vb-hide', Math.max(w.__navAuto, manual) + 'px')
  }
  w.__navApply()
  if (typeof IntersectionObserver === 'undefined') return
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:100%;pointer-events:none;visibility:hidden;z-index:-1'
  document.body.appendChild(probe)
  let timer: ReturnType<typeof setTimeout> | undefined
  const io = new IntersectionObserver((es) => {
    const e = es[es.length - 1]
    w.__navInfo = { ioTop: Math.round(e.intersectionRect.top), ioBottom: Math.round(e.intersectionRect.bottom), ioRoot: e.rootBounds ? Math.round(e.rootBounds.height) : null }
    if (!e.isIntersecting || e.intersectionRect.height <= 0) return
    const hide = Math.max(0, Math.round(window.innerHeight - e.intersectionRect.bottom))
    // 等數值穩定再套用，避免捲動中功能列跟著跳
    clearTimeout(timer)
    timer = setTimeout(() => {
      w.__navAuto = hide > 2 && hide < window.innerHeight * 0.7 ? hide : 0
      w.__navApply()
    }, 350)
  }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) })
  io.observe(probe)
  const re = () => { io.unobserve(probe); io.observe(probe) }
  window.addEventListener('resize', re)
  window.visualViewport?.addEventListener('resize', re)
})()
