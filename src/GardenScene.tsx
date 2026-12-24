import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { useStore } from './store'
import type { AppData } from './types'
import { atlasSrc, collection, dayFlower, flowerOf, spriteStyle, stageStyle, STAGES, stageOf, type Flower } from './garden'
import { fmtDate, todayISO } from './util'
import { clock, lightAt, phaseName, rng } from './daylight'
import { greenhouseAssets } from './greenhouse'
import Greenhouse from './Greenhouse'
import layout from '../public/garden/spots.json'
import propsMeta from '../public/garden/props.json'

type Store = ReturnType<typeof useStore>

// 場景座標＝插畫像素（1536 × 1024）
const W = layout.w, H = layout.h
type Spot = { x: number; y: number; s: number; pool?: boolean }
const SPOTS = layout.spots as Spot[]
/** 噴水池的水面：只種白睡蓮 */
const POOL = (layout.pool as Spot[]).map((p) => ({ ...p, pool: true }))
const POOL_FLOWER = 'f78'
const px = (x: number) => `${(x / W) * 100}%`
const py = (y: number) => `${(y / H) * 100}%`

/** 一小叢花：盛開的花 2–4 朵左右排開、前後交錯，後面襯綠葉，偶爾一個花苞。
 *  朵數依花的外形決定：大朵圓花（牡丹、繡球）2–3 朵、一般 3 朵、細長花（鬱金香、鈴蘭）4 朵 */
const BIG_BLOOM = new Set(['f00', 'f12', 'f13', 'f18', 'f22', 'f30', 'f46', 'f55', 'f60', 'f41', 'f62'])   // 大朵圓花
const SLENDER = new Set(['f01', 'f02', 'f08', 'f10', 'f16', 'f25', 'f26', 'f27', 'f29', 'f31', 'f32', 'f33', 'f34', 'f47'])   // 細長或小花
const WIDE = new Set(['f14', 'f05', 'f43', 'f53', 'f57', 'f64'])   // 本身就是一大串的花（倒掛金鐘、櫻花…），靠得更緊
function clump(date: string, id: string, bw: number) {
  const r = rng(date)
  const stems: { dx: number; dy: number; k: number; rot: number; flip: boolean; st: 2 | 3 | 4 }[] = []
  const put = (st: 2 | 3 | 4, dx: number, dy: number, k: number) =>
    stems.push({ dx, dy, k, rot: (r() - 0.5) * 12, flip: r() < 0.5, st })
  const n = BIG_BLOOM.has(id) ? (r() < 0.5 ? 2 : 3) : SLENDER.has(id) ? 4 : 3
  const size = n === 4 ? 0.66 : 0.72
  const gap = bw * size * (WIDE.has(id) ? 0.24 : n === 4 ? 0.3 : 0.36)   // 相鄰兩朵至少重疊一半，看起來是一小叢
  // 後面兩片綠葉、偶爾一個花苞
  put(2, -gap * (n - 1) / 2 - 8 + r() * 6, -10, 0.56 + r() * 0.06)
  put(2, gap * (n - 1) / 2 + 8 - r() * 6, -9, 0.56 + r() * 0.06)
  if (r() < 0.45) put(3, (r() - 0.5) * gap, -14, 0.6)
  // 盛開的花：左右排開、互相重疊，中間在前、兩側在後，看起來像一小叢
  for (let i = 0; i < n; i++) {
    const t = i - (n - 1) / 2
    const dy = (Math.abs(t) < 0.6 ? 5 : -12) + (r() - 0.5) * 3   // 中間的在前、兩側稍後稍高，每一朵的花頭都看得到
    put(4, t * gap + (r() - 0.5) * gap * 0.25, dy, size * (0.9 + r() * 0.18))
  }
  return stems
}

/** 點一下會動的物件（座標是背景圖 1536×1024 的像素） */
type Fx = 'sun' | 'moon' | 'lampL' | 'lampR' | 'door' | 'vinesL' | 'vinesR'
const inEllipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
const inRect = (x: number, y: number, l: number, t: number, r: number, b: number) => x >= l && x <= r && y >= t && y <= b
/** 花房門口（鏡頭推近的中心），和點了會走進去的範圍：正面的山牆與門 */
const ENTRANCE = { x: 912, y: 452 }
const DOORWAY: [number, number, number, number][] = [[765, 150, 1012, 604], [962, 295, 1056, 604]]
const PROPS = propsMeta.props as Record<string, { x: number; y: number; w: number; h: number; ax: number }>

/** 開花後會長到溫室藤蔓上的花：紫藤花 f05、玫瑰 f04、白玫瑰 f21 */
const VINE_FLOWERS = new Set(['f05', 'f04', 'f21'])

export default function GardenScene({ store }: { store: Store }) {
  const { data } = store
  const goal = data.profile!.waterGoal ?? 2000
  const today = todayISO()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  const m = now.getHours() * 60 + now.getMinutes()
  const light = lightAt(m)
  const night = light.stars > 0.3

  // 開過花的日子依序種成一小叢；種滿之後顯示最近的
  // 紫藤、玫瑰、白玫瑰開花後會爬到溫室兩側的藤蔓上，不再佔花圃的位置
  const blooms = useMemo(() => Object.keys(data.water).filter((d) => d < today && stageOf(data.water[d], goal) === 4 && !VINE_FLOWERS.has(dayFlower(data, d) ?? '')).sort(), [data, goal, today])
  const shown = blooms.slice(-SPOTS.length)
  // 依序分配位置；白睡蓮種在噴水池水面（水面滿了才種到花圃）
  let ni = 0, pi = 0
  const spotFor = (id?: string): Spot => (id === POOL_FLOWER && pi < POOL.length ? POOL[pi++] : SPOTS[Math.min(ni++, SPOTS.length - 1)])
  const planted = shown.map((d) => ({ date: d, f: flowerOf(dayFlower(data, d)) })).filter((p): p is { date: string; f: Flower } => !!p.f).map((p) => ({ ...p, spot: spotFor(p.f.id) }))
  // 溫室兩側的藤蔓：種過紫藤花就長出紫藤，種過玫瑰／白玫瑰就爬滿玫瑰
  const got = useMemo(() => collection(data), [data])
  const hasWisteria = got.has('f05')
  const hasRose = got.has('f04') || got.has('f21')  // 對應 VINE_FLOWERS
  const todayStage = stageOf(data.water[today] ?? 0, goal)
  const todayFlower = flowerOf(dayFlower(data, today))
  const todaySpot = spotFor(todayFlower?.id)

  const [poke, setPoke] = useState<{ key: string; n: number } | null>(null)
  const n = useRef(0)
  const tap = (key: string) => setPoke({ key, n: ++n.current })

  // 點花園裡的物件：輕輕震動一下（每個物件各自記次數，用 key 重播動畫）
  const [fx, setFx] = useState<Partial<Record<Fx, number>>>({})
  const sceneRef = useRef<HTMLDivElement>(null)
  const jig = (k: Fx) => {
    setFx((o) => ({ ...o, [k]: (o[k] ?? 0) + 1 }))
    try { navigator.vibrate?.(12) } catch { /* 不支援震動也沒關係 */ }
  }
  const fxKey = (k: Fx) => `${k}-${fx[k] ?? 0}`
  // 換成另一組相同的動畫名稱，就能重播動畫又不用重建元素（藤蔓不會重新淡入）
  const fxCls = (k: Fx) => (fx[k] ? ` jig${fx[k]! % 2}` : '')
  // 手機上場景比螢幕寬：一開始捲到中間（溫室和步道），可以左右滑動看整座花園
  const scroller = useRef<HTMLDivElement>(null)
  const [hint, setHint] = useState(true)
  const [bgReady, setBgReady] = useState(false)
  const ready = useRef(false)
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.55
    const t = setTimeout(() => { ready.current = true }, 400)   // 忽略一開始自動捲到中間的那一次
    return () => clearTimeout(t)
  }, [])

  // 走進花房：門動一下、鏡頭往門口推近，再換成花房裡面。花園留著不拆掉，回來時還在原本的位置
  const [inside, setInside] = useState(false)
  const [moving, setMoving] = useState<'in' | 'out' | ''>('')
  const left = useRef(0)
  const wrap = useRef<HTMLDivElement>(null)
  const enter = () => {
    const el = scroller.current, sc = sceneRef.current
    if (moving || !el || !sc) return
    jig('door'); setHint(false)
    left.current = el.scrollLeft
    wrap.current!.style.setProperty('--gx', `${(ENTRANCE.x / W) * sc.offsetWidth - el.scrollLeft}px`)
    wrap.current!.style.setProperty('--gy', `${(ENTRANCE.y / H) * 100}%`)
    setMoving('in')
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(() => { setInside(true); setMoving('') }, calm ? 60 : 720)
  }
  const exit = () => { setInside(false); setMoving('out'); setTimeout(() => setMoving(''), 520) }
  // 花房比花園的圖高一點：進來時把頁面捲到整間花房都看得到（下面的按鈕不被功能列擋住），出去時捲回原本的位置
  const pageTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    const page = document.getElementById('root'), box = wrap.current
    if (!page || !box) return
    if (!inside) {
      if (scroller.current && left.current) scroller.current.scrollLeft = left.current
      if (pageTop.current !== null) { page.scrollTop = pageTop.current; pageTop.current = null }
      return
    }
    pageTop.current = page.scrollTop
    const r = box.getBoundingClientRect(), floor = document.querySelector('.tabs')?.getBoundingClientRect().top ?? innerHeight
    const dy = r.top < 0 ? r.top : Math.min(Math.max(0, r.bottom + 6 - floor), r.top)
    if (dy) page.scrollTop += dy
  }, [inside])
  // 花園的圖載好之後，趁空檔先把花房的圖載進來
  const stars = useRef(0); stars.current = light.stars
  useEffect(() => {
    if (!bgReady) return
    const t = setTimeout(() => greenhouseAssets(stars.current).forEach((u) => { new Image().src = u }), 1800)
    return () => clearTimeout(t)
  }, [bgReady])

  // 太陽 06:00–18:30 從花房屋頂後方升起、劃過右上方天空、落到右邊樹後；月亮 18:00–06:00（在右上方的天空）
  const sunP = (m - 360) / 750
  const moonP = ((m - 1080 + 1440) % 1440) / 720
  const sun = sunP >= 0 && sunP <= 1 ? { x: 1080 + 360 * sunP, y: 255 - Math.sin(Math.PI * sunP) * 185 } : null
  const moon = moonP >= 0 && moonP <= 1 ? { x: 1250 + 190 * moonP, y: 150 - Math.sin(Math.PI * moonP) * 62 } : null   // 留在右上方的夜空，不壓到溫室屋頂

  const onSceneTap = (e: React.MouseEvent) => {
    if ((e.target as Element).closest('.plant, button')) return
    const r = sceneRef.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H
    const hit = (): Fx | null => {
      if (sun && inEllipse(x, y, sun.x, sun.y, 85, 85)) return 'sun'
      if (moon && light.stars > 0.2 && inEllipse(x, y, moon.x, moon.y, 75, 75)) return 'moon'
      if (inRect(x, y, 276, 212, 366, 350)) return 'lampL'
      if (inRect(x, y, 1392, 326, 1462, 426)) return 'lampR'
      if (DOORWAY.some((b) => inRect(x, y, ...b))) return 'door'
      if (inRect(x, y, 480, 170, 760, 480)) return 'vinesL'
      if (inRect(x, y, 1020, 150, 1300, 520)) return 'vinesR'
      if (inRect(x, y, 580, 300, 1335, 600)) return 'door'   // 花房其他玻璃的地方
      return null
    }
    const k = hit()
    if (k === 'door') enter()
    else if (k) jig(k)
  }

  type Item = { key: string; group: string; f: Flower; part: string; w: number; h: number; x: number; y: number; rot: number; flip: boolean; label: string; delay: number; back?: boolean; lead?: boolean; today?: boolean }
  const items: Item[] = []
  const shadows: { key: string; x: number; y: number; s: number }[] = []
  planted.forEach((p, i) => {
    const label = `${p.f.name}・${fmtDate(p.date).replace(/（.）/, '')} 開花`
    const g = p.f.gsizes
    if (!p.spot.pool) shadows.push({ key: p.date, x: p.spot.x, y: p.spot.y + 4, s: p.spot.s * 0.9 })
    const cl = clump(p.date, p.f.id, (g ? g[2] : p.f.sizes[4])[0])
    cl.forEach((c, j) => {
      const st = c.st
      const [w, h] = g ? g[st - 2] : p.f.sizes[st]
      const depth = 1 + c.dy / 160
      const k = p.spot.s * c.k * depth
      items.push({
        key: `${p.date}-${j}`, group: p.date, f: p.f, part: g ? `g${st}` : String(st),
        w: w * k, h: h * k, x: p.spot.x + c.dx * p.spot.s, y: p.spot.y + c.dy * p.spot.s + 6, rot: c.rot, flip: c.flip,
        label, delay: (i * 530 + j * 370) % 4200, back: st < 4, lead: j === cl.length - 1
      })
    })
  })
  if (todayFlower && todayStage >= 0) {
    const tg = todayFlower.gsizes
    const label = `今天的${todayFlower.name}・${STAGES[todayStage]}`
    if (todayStage >= 2 && tg) {
      // 長到花苗以上：跟花圃裡其他花一樣，以一小叢呈現（還沒開的就是一小叢花苞）
      if (!todaySpot.pool) shadows.push({ key: 'today', x: todaySpot.x, y: todaySpot.y + 4, s: todaySpot.s * 0.9 })
      const cl = clump(today, todayFlower.id, tg[2][0])
      cl.forEach((c, j) => {
        const st = c.st === 4 ? todayStage : Math.min(c.st, todayStage)
        const [w, h] = tg[st - 2]
        const k = todaySpot.s * c.k * (1 + c.dy / 160)
        items.push({ key: `today-${j}`, group: 'today', f: todayFlower, part: `g${st}`, w: w * k, h: h * k, x: todaySpot.x + c.dx * todaySpot.s, y: todaySpot.y + c.dy * todaySpot.s + 6, rot: c.rot, flip: c.flip, label, delay: j * 370, back: c.st < 4, lead: j === cl.length - 1, today: j === cl.length - 1 })
      })
    } else {
      const [w, h] = todayFlower.sizes[todayStage]
      const k = todaySpot.s * (todayStage === 0 ? 1.4 : 0.85)
      if (todayStage >= 1) shadows.push({ key: 'today', x: todaySpot.x, y: todaySpot.y + 8, s: todaySpot.s * 0.6 })
      items.push({ key: 'today', group: 'today', f: todayFlower, part: String(todayStage), w: w * k, h: h * k, x: todaySpot.x, y: todaySpot.y + 10, rot: 0, flip: false, label, delay: 0, lead: true, today: true })
    }
  }
  items.sort((a, b) => a.y - b.y)

  return (
    <div className={'scene-wrap' + (moving ? ` going-${moving}` : '')} ref={wrap}>
      <div className="scene-scroll" hidden={inside} ref={scroller} onScroll={() => { if (ready.current && hint) setHint(false) }}>
        <div ref={sceneRef} onClick={onSceneTap} className={'scene' + (night ? ' night' : '')} style={{ backgroundImage: `url(${BACKDROP_LQIP})` }} role="group" aria-label={`我的花園，${phaseName(m)}，種了 ${planted.length} 叢花`}>
          <img className={'scene-bg backdrop' + (bgReady ? ' ready' : '')} src="garden/backdrop.webp" alt="" draggable={false} fetchPriority="high"
            ref={(el) => { if (el?.complete && el.naturalWidth && !bgReady) setBgReady(true) }} onLoad={() => setBgReady(true)} />
          {light.stars > 0 && <img className="scene-bg night-sky" src="garden/night-sky.webp" alt="" draggable={false} style={{ opacity: light.stars }} />}
          {/* 大樹的樹冠分成 4 叢，各自隨風擺動 */}
          {[0, 1, 2, 3].map((k) => (
            <img key={k} className={`scene-tree t${k}`} src={`garden/tree-${k}.webp`} alt="" draggable={false} style={{ left: 0, top: 0, width: px(860), height: py(360) }} />
          ))}
          {/* 從背景切出來、點了會動的物件：花房的門、燈籠 */}
          {(['lampLbg', 'lampRbg', 'door', 'lampL', 'lampR'] as const).map((k) => {
            const p = PROPS[k]
            const isBg = k.endsWith('bg')
            return (
              <span key={k} className={isBg ? 'prop' : `prop prop-${k.startsWith('lamp') ? 'lamp' : k}` + fxCls(k as Fx)} aria-hidden="true"
                style={{ left: px(p.x), top: py(p.y), width: px(p.w), height: py(p.h), zIndex: 4,
                  backgroundImage: 'url(garden/props.webp)', backgroundSize: `${(propsMeta.w / p.w) * 100}% ${(propsMeta.h / p.h) * 100}%`,
                  backgroundPosition: `${(p.ax / (propsMeta.w - p.w)) * 100}% 0%` }} />
            )
          })}
          {(['lampL', 'lampR'] as const).map((k) => fx[k] ? (
            <span key={fxKey(k) + 'f'} className="lamp-flash" style={{ left: px(k === 'lampL' ? 322 : 1428), top: py(k === 'lampL' ? 292 : 386) }} aria-hidden="true" />
          ) : null)}
          <img key={hasWisteria ? 'w1' : 'w0'} className={'scene-vines' + (hasWisteria ? ' bloomed' : '') + fxCls('vinesL')} src={hasWisteria ? 'garden/vines-wisteria.webp' : 'garden/vines.webp'} alt="" draggable={false} style={{ left: px(480), top: py(170), width: px(280), height: py(310) }} />
          <img key={hasRose ? 'r1' : 'r0'} className={'scene-vines right' + (hasRose ? ' bloomed' : '') + fxCls('vinesR')} src={hasRose ? 'garden/vines-rose.webp' : 'garden/vines-right.webp'} alt="" draggable={false} style={{ left: px(1020), top: py(150), width: px(280), height: py(370) }} />
          {sun && <img className={'sun-img' + fxCls('sun')} src="garden/sun.webp" alt="" draggable={false} style={{ left: px(sun.x), top: py(sun.y), opacity: 1 - light.stars }} />}
          {/* 天空前景：花房與樹叢蓋在太陽前面，讓太陽看起來在花房後方的天空 */}
          {sun && <img className="scene-sky-front" src="garden/sky-front.webp" alt="" draggable={false} style={{ height: py(440) }} />}
          {moon && light.stars > 0.2 && <img className={'moon-img' + fxCls('moon')} src="garden/moon.webp" alt="" draggable={false} style={{ left: px(moon.x), top: py(moon.y), opacity: Math.min(1, light.stars * 1.3) }} />}
          <span className="fountain" style={{ left: px(1250), top: py(700) }} aria-hidden="true"><i /><i /><i /></span>
          {/* 噴水池往下流的水：上層碗邊→下層碗、下層碗邊→水池 */}
          {[[1200, 548, 42], [1222, 552, 38], [1278, 552, 38], [1300, 548, 42], [1156, 598, 92], [1180, 604, 86], [1322, 604, 86], [1346, 598, 92]].map(([x, y, h], i) => (
            <span key={i} className="water-fall" style={{ left: px(x), top: py(y), height: py(h), animationDelay: `${-i * 0.23}s` }} aria-hidden="true" />
          ))}

          {shadows.map((sh) => (
            <span key={'sh' + sh.key} className="clump-shadow" style={{ left: px(sh.x), top: py(sh.y), width: px(130 * sh.s), height: py(34 * sh.s), zIndex: Math.round(sh.y) - 40 }} aria-hidden="true" />
          ))}
          {items.map((it) => {
            const active = poke?.key === it.group
            return (
              <button key={it.key} className={'plant' + (active ? ' poked' : '') + (it.today ? ' is-today' : '') + (it.back ? ' back' : '')}
                style={{ left: px(it.x), top: py(it.y), width: px(it.w), height: py(it.h), animationDelay: `${it.delay}ms`, zIndex: Math.round(it.y) }}
                onClick={() => tap(it.group)} aria-label={it.label}>
                <span key={active ? poke!.n : 0} className="pimg" style={{ ...(it.f.pond && !it.part.startsWith('g') ? stageStyle(it.f, Number(it.part)) : spriteStyle(it.f, it.part)), ['--r' as string]: `${it.rot}deg`, ...(it.flip ? { scale: '-1 1' } : {}) }} />
                <span className="hit" aria-hidden="true" />
                {active && it.lead && <span className="bubble" key={'b' + poke!.n}>{it.label}</span>}
                {it.today && <span className="today-tag">今天</span>}
              </button>
            )
          })}

          <button className="go-in" style={{ left: px(908), top: py(612) }} onClick={enter}>進花房</button>
          <span className="tint" style={{ background: light.tint, opacity: light.alpha }} />
          <span className="lamps" style={{ opacity: light.lamps }}>
            <i style={{ left: px(320), top: py(268) }} /><i style={{ left: px(942), top: py(318) }} /><i style={{ left: px(1428), top: py(372) }} />
            <b style={{ left: px(590), top: py(190), width: px(760), height: py(380) }} />
            <i className="low" style={{ left: px(370), top: py(900) }} /><i className="low" style={{ left: px(1300), top: py(900) }} />
          </span>
          {light.stars > 0 && (
            <span className="stars" style={{ opacity: light.stars }}>
              {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ left: px(880 + ((i * 197) % 640)), top: py(15 + ((i * 73) % 210)), animationDelay: `${i * 0.37}s` }} />)}
              {Array.from({ length: 10 }, (_, i) => <em key={i} style={{ left: px(100 + ((i * 263) % 1340)), top: py(620 + ((i * 151) % 360)), animationDelay: `${i * 0.6}s` }} />)}
            </span>
          )}
          {!night && (
            <span className="breeze" aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => <i key={i} style={{ top: py(560 + i * 90), animationDelay: `${i * 2.3}s` }} />)}
            </span>
          )}
        </div>
      </div>
      {inside && <Greenhouse store={store} minutes={m} onExit={exit} />}
      {!inside && <span className="scene-time">{phaseName(m)} {clock(m)}</span>}
      {hint && !inside && <span className="scene-hint" aria-hidden="true">‹ 左右滑動看整座花園 ›</span>}
    </div>
  )
}

/** 花園背景的極小預覽（48×32），大圖載入前先模糊顯示 */
const BACKDROP_LQIP = 'data:image/webp;base64,UklGRigCAABXRUJQVlA4IBwCAABQCwCdASowACAAPqlImUmmJKIhNVv4AMAVCWgAnTK8QeCZ8/M41Ng5lSyh5AjgVyUqV7pH1Q3QURFMPPL+EBiAj2Eekjicn/EtqO6zHQ9hQlh3vYCPqB+QqJ1bKmW4veoTdgAA/qs4Nlv9fj6N/T8eEO4Q8xdkuIss+lH1YAuNZ0u1VlMy9Uth5CYNAHaznTJv9Wfi0a793UUztivVudsTsiFt0AXLybPr1dleVxXJ6RlQDZJTlU34w1RvTEQGFPeWWFHrEIpm98iBEnkb333sPZkf7QRUuYhk9BvyysWGkMeSbW7nfiuJfDC6VfeaxhiWcTFMhNMcCvh0IJ5nX16fGTT3HhIDYEVhniFjOTNxOx3zEc3WqtLo/+wEQOoCFrmQQ1ZA7KZYVF/gNguuVvieYjA2keG4owO9KN5mpI0BzngYQ3hIRmD+dTa9qG2DqXZcS5CqnU8Uipz3s7l/e+PX/SMinyEwbYqCKBJfiesc1T3QWN6kV8fDZbpQRuZo5fL6PqsyPUwSJzPnzcZBoXFj8b9fhj16qk++jufI3AFCP0rA+3NxVO3TBfo7cW+zU1+kQFB+Z0fPDxKfdnJTHQal3rsfNIlsmllYMvGFsyEZIXTs5tG7+SAK66dZApHHVHSnkTDLvXJIcA1RFGGaG2Z1tr/oT033F/hr7iJifDKG2fRTBmErwARQzBn1VwZEJAlrZYyx7hiDIt6AAAA='

/** 花園主圖會用到的圖片：在其他分頁閒置時先預先下載，切到花園就不用等 */
export function gardenAssets(d: AppData): string[] {
  const ids = [...new Set(Object.values(d.garden ?? {}))]
  return [
    'garden/backdrop.webp', 'garden/sun.webp', 'garden/sky-front.webp', 'garden/moon.webp', 'garden/tree-0.webp', 'garden/tree-1.webp', 'garden/tree-2.webp', 'garden/tree-3.webp',
    'garden/vines.webp', 'garden/vines-right.webp',
    ...ids.map((id) => atlasSrc(id, true)),
  ]
}
