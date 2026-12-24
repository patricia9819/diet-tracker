// 把 vite 的 artifact 打包結果合併成一個可發布的 Claude 頁面 HTML（不含 html/head/body 標籤）
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const dir = 'dist-artifact/assets'
const files = readdirSync(dir)
const js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n')
const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n')
const safeJs = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')

const html = `<title>減重紀錄</title>
<meta name="claude:search" content="減重與飲食紀錄 App：記錄每日三餐、熱量與三大營養素、喝水、體重體態和活動，並提供整體建議。喝水會讓當天抽到的花從種子長到盛開，隨機種進花園的花圃或花房的盆栽，也收進圖鑑。手機版介面，底部分頁切換。Diet and weight tracker with a water-powered flower garden.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<style>${css}</style>
<div id="root"></div>
<script type="module">${safeJs}</script>
`
writeFileSync('dist-artifact/diet-tracker.html', html)
console.log('dist-artifact/diet-tracker.html', (html.length / 1024).toFixed(0), 'KB')
