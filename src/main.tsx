import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './style.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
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
// 用 IntersectionObserver 量出頁面框實際露在螢幕上的範圍，把被遮住的高度記在 --vb-hide。
;(() => {
  if (typeof IntersectionObserver === 'undefined') return
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:100%;pointer-events:none;visibility:hidden;z-index:-1'
  document.body.appendChild(probe)
  let last = -1
  const apply = (bottom: number) => {
    const hide = Math.max(0, Math.round(window.innerHeight - bottom))
    const v = hide > 2 && hide < window.innerHeight * 0.7 ? hide : 0
    if (v !== last) { last = v; document.documentElement.style.setProperty('--vb-hide', v + 'px') }
  }
  const io = new IntersectionObserver((es) => {
    const e = es[es.length - 1]
    if (e.isIntersecting && e.intersectionRect.height > 0) apply(e.intersectionRect.bottom)
  }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) })
  io.observe(probe)
  const re = () => { io.unobserve(probe); io.observe(probe) }
  window.addEventListener('resize', re)
  window.visualViewport?.addEventListener('resize', re)
})()
