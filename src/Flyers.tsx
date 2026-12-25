import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react'
import { rng } from './daylight'
import { GH, GW, WALLS } from './greenhouse'

/** 三面牆排成一整條的長度；這個檔案裡的座標都是整條圖的像素 */
const LONG = GW * WALLS.length
/** 蝴蝶可以停下來歇腳的地方 */
export interface Perch { id: string; x: number; y: number }
export interface FlyersRef { startle: (x: number, y: number) => void }

/** 花色（圖集裡的第幾隻）、張開翅膀的寬度 */
const BUTTERFLIES: [number, number][] = [[0, 62], [3, 52], [1, 58], [2, 60], [3, 58], [0, 50]]
const TALL = 130 / 220   // 蝴蝶圖的高寬比
const ART = { backgroundImage: 'url(garden/gh-flyers.webp)' }

/** view 是畫面看到整條圖的哪一段，unit 是圖上的一格等於螢幕上幾個像素 */
type Env = { view: () => [number, number]; unit: () => number; perches: () => Perch[]; taken: Set<string> }
type Spot = [x: number, y: number, deg: number]

/** 不停重複的動畫。不寫在 CSS 裡：CSS 動畫每播完一輪瀏覽器都會叫醒程式一次，翅膀一秒拍好幾下，整間花房就會跟著一直重算 */
const loop = (el: Element, frames: Keyframe[], ms: number, delay = 0, direction: PlaybackDirection = 'alternate') =>
  el.animate(frames.map((f) => ({ easing: 'ease-in-out', ...f })), { duration: ms, delay, iterations: Infinity, direction })

/** 拍翅膀：飛的時候快快拍，停著的時候慢慢開合。第一片是左邊的翅膀，用鏡射的 */
const flap = (wing: Element, i: number, slow: boolean) => {
  const at = (x: number, skew: number, offset?: number) => ({ transform: `scaleX(${i ? x : -x}) skewY(${skew}deg)`, offset })
  return slow ? loop(wing, [at(0.96, 0, 0), at(0.96, 0, 0.2), at(0.42, -5, 1)], 1700) : loop(wing, [at(1, 0, 0), at(0.26, -8, 1)], 170)
}

/** 一隻蝴蝶：飛一段、再飛一段，偶爾停在花上歇一下。每一段事先算好路線交給瀏覽器播放，不用每一格都重算 */
function butterfly(el: HTMLElement, size: number, home: Perch | undefined, env: Env) {
  const r = Math.random
  let x = home?.x ?? 0, y = home?.y ?? 0, rot = (r() - 0.5) * 30, vx = 0, vy = 0
  let seat: Perch | null = home ?? null, legs = 0, timer = 0, off = false
  let k = env.unit(), run: { a: Animation; t: number; secs: number; way: Spot[]; to: Perch | null } | null = null
  // 用像素、不用 %：用 % 的話瀏覽器每一格都要重算，沒辦法直接交給顯示晶片
  const pose = ([px, py, d]: Spot) => `translate(${((px - size / 2) * k).toFixed(2)}px, ${((py - (size * TALL) / 2) * k).toFixed(2)}px) rotate(${d.toFixed(1)}deg)`

  let wings: Animation[] = []
  const settle = (slow: boolean) => {
    if (wings.length && el.classList.contains('rest') === slow) return
    el.classList.toggle('rest', slow)
    wings.forEach((a) => a.cancel())
    wings = [...el.querySelectorAll('.wing')].map((w, i) => flap(w, i, slow))
  }

  /** 照著路線飛；t 是什麼時候起飛的 */
  const fly = (way: Spot[], secs: number, to: Perch | null, t = performance.now()) => {
    const end = way[way.length - 1], gone = performance.now() - t
    run?.a.cancel()
    el.style.transform = pose(end)
    const a = el.animate(way.map((p) => ({ transform: pose(p) })), { duration: secs * 1000, easing: 'linear' })
    if (gone > 50) a.currentTime = gone
    run = { a, t, secs, way, to }
    a.onfinish = () => { if (off || run?.a !== a) return; run = null; [x, y, rot] = end; if (to) rest(); else next() }
  }

  const go = (tx: number, ty: number, to: Perch | null, hurry = 1) => {
    if (seat) env.taken.delete(seat.id)
    seat = to; if (to) env.taken.add(to.id)
    settle(false)
    const d = Math.hypot(tx - x, ty - y) || 1, secs = Math.max(1.2, d / (150 * hurry) + 0.45)
    // 順著原本的方向飛出去，繞一點彎；要停下來的話，從上面慢慢落下
    const bend = (r() - 0.5) * d * 0.8, ux = (tx - x) / d, uy = (ty - y) / d
    const ax = x + (vx * secs) / 3, ay = y + (vy * secs) / 3 - (to ? 0 : 20)
    const bx = to ? tx + (r() - 0.5) * 60 : tx - ux * d * 0.3 - uy * bend, by = to ? ty - 46 : ty - uy * d * 0.3 + ux * bend
    const n = Math.ceil(secs * 16), f1 = r() * 6.3, f2 = r() * 6.3, beat = 1.5 + r() * 0.5, tilt = to ? (r() - 0.5) * 44 : 0
    const way: Spot[] = [[x, y, rot]]
    for (let i = 1; i <= n; i++) {
      const u = i / n, v = 1 - u, t = u * secs, calm = Math.min(1, 3.2 * u, 3.2 * v)
      const px = v * v * v * x + 3 * v * v * u * ax + 3 * v * u * u * bx + u * u * u * tx + calm * 9 * Math.sin(t * 3.1 + f2)
      const py = v * v * v * y + 3 * v * v * u * ay + 3 * v * u * u * by + u * u * u * ty + calm * (10 * Math.sin(t * 6.28 * beat + f1) + 7 * Math.sin(t * 2.3 + f2))
      const [qx, qy, q] = way[i - 1], sx = ((px - qx) * n) / secs, sy = ((py - qy) * n) / secs
      const aim = to && u > 0.7 ? tilt : (62 * sx) / (Math.hypot(sx, sy) + 45)   // 頭朝著飛的方向，但不會倒栽蔥
      way.push([px, py, q + (aim - q) * 0.17])
    }
    vx = to ? 0 : (3 * (tx - bx)) / secs; vy = to ? 0 : (3 * (ty - by)) / secs
    fly(way, secs, to)
  }
  const rest = () => { settle(true); timer = window.setTimeout(next, 3200 + r() * 6500) }
  const next = () => {
    const [a, b] = env.view(), w = b - a
    // 離畫面太遠了：從畫面旁邊飛進來，走到哪一面牆都看得到蝴蝶
    if (x < a - w || x > b + w) { x = x < a ? a - 60 : b + 60; y = 160 + r() * 420; vx = vy = 0 }
    if (++legs > 1 && r() < 0.45) {
      const near = env.perches().filter((p) => p.x > a - w * 0.2 && p.x < b + w * 0.2 && !env.taken.has(p.id) && Math.hypot(p.x - x, p.y - y) > 90 && Math.hypot(p.x - x, p.y - y) < 760)
      if (near.length) { const p = near[Math.floor(r() * near.length)]; legs = 0; return go(p.x, p.y, p) }
    }
    let tx = a - w * 0.3 + r() * w * 1.6, ty = 150 + r() * 560
    const d = Math.hypot(tx - x, ty - y), far = 560
    if (d > far) { tx = x + ((tx - x) * far) / d; ty = y + ((ty - y) * far) / d }
    go(Math.max(50, Math.min(LONG - 50, tx)), ty, null)
  }
  /** 現在飛到哪裡 */
  const here = (): Spot => {
    if (!run) return [x, y, rot]
    const p = Math.min(1, (performance.now() - run.t) / 1000 / run.secs) * (run.way.length - 1), i = Math.min(run.way.length - 2, Math.floor(p)), a = run.way[i], b = run.way[i + 1]
    return [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * (p - i)) as Spot
  }

  el.style.transform = pose([x, y, rot])
  if (home) { env.taken.add(home.id); rest(); clearTimeout(timer); timer = window.setTimeout(next, 1500 + r() * 5000) } else {
    const [a, b] = env.view(); x = a + (0.1 + r() * 0.8) * (b - a); y = 170 + r() * 420; next()
  }
  return {
    /** 旁邊有東西被點到：嚇一跳飛走 */
    startle(X: number, Y: number) {
      const p = here()
      if (Math.hypot(p[0] - X, p[1] - Y) > 130) return
      clearTimeout(timer); [x, y, rot] = p; legs = 0
      const side = x < X ? -1 : 1
      vx = side * 160; vy = -190
      go(Math.max(50, Math.min(LONG - 50, x + side * (150 + r() * 160))), Math.max(120, y - 130 - r() * 160), null, 1.7)
    },
    /** 花房的大小變了（手機轉橫）：照新的大小重擺，正在飛的從同一個地方接著飛 */
    refit() {
      const u = env.unit()
      if (!u || Math.abs(u - k) < 1e-4) return
      k = u
      if (run) fly(run.way, run.secs, run.to, run.t); else el.style.transform = pose([x, y, rot])
    },
    stop() { off = true; clearTimeout(timer); run?.a.cancel(); wings.forEach((a) => a.cancel()) },
  }
}

/** 螢火蟲：左右、上下各自慢慢來回（週期不同，看起來就是隨意飄），亮度一明一暗 */
type Fly = { at: CSSProperties; x: number; y: number; ms: [number, number, number]; ago: [number, number, number] }
const FLIES = WALLS.map((w, i) => {
  const r = rng('firefly' + w.id)
  return Array.from({ length: 14 }, (_, j): Fly => {
    const a = 9000 + r() * 9000, b = 6000 + r() * 7000, c = 2800 + r() * 2600
    return {
      at: { left: `${((i * GW + ((j * 0.618 + r() * 0.12) % 1) * GW) / LONG) * 100}%`, top: `${((130 + ((j * 0.382 + r() * 0.1) % 1) * 730) / GH) * 100}%`, scale: (0.7 + r() * 0.5).toFixed(2) },
      x: 26 + r() * 46, y: 14 + r() * 34, ms: [a, b, c], ago: [-r() * a * 2, -r() * b * 2, -r() * c],
    }
  })
})
function Firefly({ f, calm }: { f: Fly; calm: boolean }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (calm) return
    const el = ref.current!, { x, y, ms, ago } = f
    const go = [
      loop(el, [{ translate: `${-x}px 0px` }, { translate: `${x}px 0px` }], ms[0], ago[0]),
      loop(el, [{ transform: `translateY(${-y}px)` }, { transform: `translateY(${y}px)` }], ms[1], ago[1]),
      loop(el, [{ opacity: 0.1 }, { opacity: 1, offset: 0.42 }, { opacity: 1, offset: 0.58 }, { opacity: 0.1 }], ms[2], ago[2], 'normal'),
    ]
    return () => go.forEach((a) => a.cancel())
  }, [f, calm])
  return <i ref={ref} style={f.at} />
}

/** 花房裡飛來飛去的蝴蝶和螢火蟲。near 是畫面附近的牆（看不到的牆不畫螢火蟲），stars 是夜晚的程度 */
export default forwardRef<FlyersRef, { scroller: RefObject<HTMLDivElement | null>; perches: Perch[]; near: boolean[]; stars: number }>(function Flyers({ scroller, perches, near, stars }, ref) {
  const box = useRef<HTMLSpanElement>(null), spots = useRef(perches), fly = useRef<ReturnType<typeof butterfly>[]>([])
  spots.current = perches
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate, [])
  // 不想看到動畫的人：蝴蝶張著翅膀停在花上，不飛
  const still = useMemo(() => { const r = rng('butterfly'), left = [...perches]; return BUTTERFLIES.map(() => left.splice(Math.floor(r() * left.length), 1)[0]) }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (calm) return
    const env: Env = {
      view: () => { const el = scroller.current!, k = LONG / el.scrollWidth; return [el.scrollLeft * k, (el.scrollLeft + el.clientWidth) * k] },
      unit: () => scroller.current!.scrollWidth / LONG, perches: () => spots.current, taken: new Set(),
    }
    const [a, b] = env.view(), free = spots.current.filter((p) => p.x > a + 30 && p.x < b - 30)
    fly.current = ([...box.current!.children] as HTMLElement[]).map((el, i) => butterfly(el, BUTTERFLIES[i][1], i === 1 ? free[Math.floor(Math.random() * free.length)] : undefined, env))
    const watch = window.ResizeObserver && new ResizeObserver(() => fly.current.forEach((f) => f.refit()))
    watch?.observe(box.current!)
    return () => { watch?.disconnect(); fly.current.forEach((f) => f.stop()) }
  }, [calm, scroller])
  useImperativeHandle(ref, () => ({ startle: (x, y) => fly.current.forEach((f) => f.startle(x, y)) }), [])

  const n = Math.round(5 + 9 * stars)
  return (
    <>
      <span className="gh-butterflies" ref={box} aria-hidden="true">
        {BUTTERFLIES.map(([k, size], i) => (
          <span key={i} className={'gh-bf' + (calm ? ' still' : '')} style={{ width: `${(size / LONG) * 100}%`, ['--k' as string]: k, ...(calm && still[i] ? { left: `${(still[i].x / LONG) * 100}%`, top: `${(still[i].y / GH) * 100}%`, transform: `translate(-50%, -50%) rotate(${i * 13 - 30}deg)` } : {}) }}>
            <i className="wing l" style={ART} /><i className="wing" style={ART} /><i className="body" style={ART} />
          </span>
        ))}
      </span>
      <span className={'gh-flies' + (stars > 0.3 ? ' lit' : '')} aria-hidden="true">
        {WALLS.map((w, i) => near[i] && FLIES[i].slice(0, n).map((f, j) => <Firefly key={w.id + j} f={f} calm={calm} />))}
      </span>
    </>
  )
})
