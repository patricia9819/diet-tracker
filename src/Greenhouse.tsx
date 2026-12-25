import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { useStore } from './store'
import { dayFlower, flowerOf, spriteStyle, STAGES, stageOf, type Flower } from './garden'
import { clock, lightAt, phaseName, rng } from './daylight'
import { fxOf, GH, GW, potOf, wallOf, WALLS, type Pot, type WallId } from './greenhouse'
import { basketOf, Fixtures, Hanging, nudge, pieceAt, pieceOf } from './Fixtures'
import Flyers, { type FlyersRef, type Perch } from './Flyers'
import { fmtDate, todayISO } from './util'
import { Icon } from './icons'

type Store = ReturnType<typeof useStore>
const px = (x: number) => `${(x / GW) * 100}%`
const py = (y: number) => `${(y / GH) * 100}%`

/** 盆子裡的花：stage 是生長階段（0 種子 … 4 成花） */
type Grown = { f: Flower; stage: number; today: boolean; label: string }
type Stem = { part: string; x: number; y: number; w: number; h: number; rot: number; flip: boolean; back?: boolean; delay: number; cut?: number }
/** 平視的盆子看不到盆口，土要高出盆緣一點 */
const heap = (p: Pot) => (p.ry < 1 ? Math.max(3, p.rx * 0.15) : p.ry * 1.02 + p.rx * 0.05)

/** 一個盆子裡怎麼種：小盆 1 株加襯葉；大盆 3 株，中間高、兩旁往外斜；長條盆排成一排。
 *  大小以成花為準，還在長的階段用同樣的比例，所以會一天比一天高 */
function arrange(p: Pot, { f, stage }: Pick<Grown, 'f' | 'stage'>): Stem[] {
  const r = rng(p.id + f.id), cx = p.x + (p.at ?? 0), n = p.n ?? 1
  const out: Stem[] = []
  const inRow = (i: number) => (i - (n - 1) / 2) * ((p.rx * 2) / n) + (r() - 0.5) * ((p.rx * 2) / n) * 0.16
  if (stage < 2) {
    // 種子、花苗：圖案裡插進土裡的那一點（pivot）對齊土面，前緣的土蓋不到的部分（cut 以下）裁掉
    const [w, h] = f.sizes[stage], pivot = f.pivot?.[stage] ?? 0
    const k = stage
      ? Math.min(1.1, (p.h * 0.46) / (h * (1 - pivot)), (p.rx * 2.1) / w)
      : Math.min(20, Math.max(9, p.rx * 0.6), p.row ? (p.rx * 1.4) / n : 20) / (f.seed ?? Math.max(w, h))
    const y = (p.ry < 1 ? p.y - heap(p) * 0.4 : p.y + p.ry * 0.2) + h * k * pivot
    const front = p.tray ? p.y + 4 : p.ry < 1 ? p.y - 0.5 : p.y + p.ry * 0.6
    const cut = Math.max(0, (y - front) / (h * k)) * 100
    for (const dx of p.row ? Array.from({ length: n }, (_, i) => inRow(i)) : [0]) out.push({ part: String(stage), x: cx + dx, y, w: w * k, h: h * k, rot: 0, flip: r() < 0.5, delay: -Math.round(r() * 4000), cut })
    return out
  }
  const g = f.gsizes ?? f.sizes.slice(2), name = (st: number) => (f.gsizes ? `g${st}` : String(st))
  const [gw, gh] = g[2], [lw, lh] = g[0]
  const put = (st: number, dx: number, dy: number, k: number, rot: number, back?: boolean) => {
    const [w, h] = g[st - 2]
    // 花莖最底下的 6% 是淡出的，種深一點讓它落在土裡，但不超過盆口前緣
    out.push({ part: name(st), x: cx + dx, y: p.y + Math.min(p.ry * 0.62, dy + h * k * 0.06), w: w * k, h: h * k, rot, flip: r() < 0.5, back, delay: -Math.round(r() * 4000) })
  }
  const leaf = (k: number, kl: number) => (stage < 4 ? Math.min(kl, k * 0.85) : kl)   // 花還小的時候，襯葉不能比花高
  if (p.row) {
    const k = Math.min(p.h / gh, ((p.w / n) * 1.32) / gw)
    for (let i = 0; i < n; i++) put(stage, inRow(i), p.ry * 0.7, k * (0.9 + r() * 0.14), (r() - 0.5) * 7)
    return out
  }
  if (n > 1) {
    const dx = p.rx * 0.46, rad = (12 * Math.PI) / 180
    const k = Math.min(p.h / gh, p.w / gw, (p.w / 2 - dx) / (0.84 * (gw * 0.46 + gh * Math.sin(rad))))
    const kl = leaf(k, Math.min((k * gh * 0.62) / lh, (p.rx * 1.1) / lw))
    put(2, -p.rx * 0.62, -p.ry * 0.1, kl, -20, true)
    put(2, p.rx * 0.62, -p.ry * 0.1, kl, 20, true)
    put(stage, 0, -p.ry * 0.3, k, (r() - 0.5) * 4)
    put(stage, -dx, p.ry * 0.2, k * 0.84, -12 + r() * 3)
    put(stage, dx, p.ry * 0.25, k * 0.8, 12 - r() * 3)
    return out
  }
  const k = Math.min(p.h / gh, p.w / gw)
  if (p.rx > 16) {
    const kl = leaf(k, Math.min((k * gh * 0.6) / lh, (p.rx * 1.15) / lw))
    put(2, -p.rx * 0.5, 0, kl, -14, true)
    put(2, p.rx * 0.5, 0, kl, 14, true)
  }
  put(stage, 0, p.ry * 0.2, k, (r() - 0.5) * 5)
  return out
}

/** 盆口的土：後半圈微微隆起、前半圈貼著盆口內緣 */
function mound(x: number, y: number, rx: number, up: number, down: number) {
  const h = up + down, a = (up / h) * 100
  return { backgroundImage: 'url(garden/gh-soil.webp)', left: px(x - rx), top: py(y - up), width: px(rx * 2), height: py(h), borderRadius: `50% / ${a}% ${a}% ${100 - a}% ${100 - a}%` }
}

function PotPlant({ pot, g, poke, fresh }: { pot: Pot; g: Grown; poke: number; fresh: boolean }) {
  const stems = useMemo(() => arrange(pot, g), [pot, g])
  const eye = pot.ry < 1, up = heap(pot)
  return (
    <span className={'gh-plant' + (poke ? ' poked' : '') + (fresh ? ' fresh' : '')} aria-hidden="true"
      style={{ zIndex: 10 + Math.round(pot.y), ...(pot.clip ? { clipPath: `polygon(${pot.clip.map(([x, y]) => `${px(x)} ${py(y)}`).join(', ')})` } : {}) }}>
      {!pot.tray && <i className="gh-soil" style={mound(pot.x, pot.y, pot.rx * 0.985, up, pot.ry * 0.94)} />}
      {stems.map((s, i) => (
        <span key={i} className={'gh-stem' + (s.back ? ' back' : '')} style={{ left: px(s.x), top: py(s.y), width: px(s.w), height: py(s.h), animationDelay: `${i * 70}ms`, ...(s.cut ? { clipPath: `inset(-60% -60% ${s.cut}% -60%)` } : {}) }}>
          <span key={poke} className="pimg" style={{ ...spriteStyle(g.f, s.part), animationDelay: poke ? `${i * 40}ms, ${1500 + i * 40}ms` : `${s.delay}ms`, ['--r' as string]: `${s.rot}deg`, ...(s.flip ? { scale: '-1 1' } : {}) }} />
        </span>
      ))}
      {pot.tray
        ? <i className="gh-soil lip" style={{ ...mound(pot.x, pot.y + 5, pot.rx * 1.02, 6, 0.6), borderRadius: '30% 34% 0 0 / 70% 60% 0 0' }} />
        : <i className="gh-soil lip" style={eye ? mound(pot.x + (pot.at ?? 0), pot.y, pot.rx * 0.62, up * 0.8, 0) : mound(pot.x + (pot.at ?? 0), pot.y + pot.ry * 0.46, pot.rx * 0.66, pot.ry * 0.42 + 1.4, pot.ry * 0.42)} />}
    </span>
  )
}

/** 點到的盆子上方冒出的名牌；靠近畫面邊緣時往內移，字才不會被切掉 */
function Tip({ x, y, text }: { x: number; y: number; text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!, r = el.getBoundingClientRect(), box = el.closest('.gh-scroll')!.getBoundingClientRect()
    const dx = Math.max(box.left + 8 - r.left, Math.min(0, box.right - 8 - r.right))
    if (dx) el.style.marginLeft = `${dx}px`
  }, [])
  return <span className="gh-tip" style={{ left: px(x), top: py(y) }} aria-hidden="true"><span ref={ref} className="bubble">{text}</span></span>
}

/** 花房裡面。每天喝水種的花會隨機種進花園的花圃或這裡的空盆（places.ts），at 是每一天的花種在哪裡 */
export default function Greenhouse({ store, at, minutes: m, onExit }: { store: Store; at: Map<string, string>; minutes: number; onExit: () => void }) {
  const { data } = store
  const light = lightAt(m), today = todayISO(), goal = data.profile!.waterGoal ?? 2000
  const planted = useMemo(() => {
    const out = new Map<string, Grown>()
    for (const [date, id] of at) {
      const f = flowerOf(dayFlower(data, date)), stage = stageOf(data.water[date], goal)
      if (f && potOf(id)) out.set(id, { f, stage, today: date === today, label: date === today ? `今天的${f.name}・${STAGES[stage]}` : `${f.name}・${fmtDate(date).replace(/（.）/, '')} 開花` })
    }
    return out
  }, [at, data, goal, today])
  const home = potOf(at.get(today) ?? '')   // 今天的花種在哪一盆（種在花圃的話就沒有）

  const scroller = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const flyers = useRef<FlyersRef>(null)
  // 蝴蝶歇腳的地方：牆上的花、椅背，還有種下去已經開花的盆子
  const perches = useMemo(() => [...PERCHES, ...[...planted].filter(([, g]) => g.stage > 2).map(([id, g]): Perch => {
    const pot = potOf(id)!, i = WALLS.indexOf(wallOf(id)!), top = arrange(pot, g).filter((s) => !s.back).reduce((a, b) => (b.y - b.h < a.y - a.h ? b : a))
    return { id, x: i * GW + top.x + top.h * Math.sin((top.rot * Math.PI) / 180), y: top.y - top.h * 0.9 }
  })], [planted])
  // 今天的花在花房裡的話，一進來就走到那一盆前面，不然先看正面
  const [entry] = useState(() => ({ wall: home ? wallOf(home.id)!.id : 'front' as WallId, x: home?.x, stage: home ? planted.get(home.id)!.stage : -1 }))
  const [view, setView] = useState<WallId>(entry.wall)
  const [poke, setPoke] = useState<{ id: string; n: number } | null>(null)
  const [hint, setHint] = useState(true)
  const [flash, setFlash] = useState<{ k: 'lamp' | 'post'; n: number } | null>(null)
  const [ready, setReady] = useState<Record<string, boolean>>({})
  const [rest, setRest] = useState(false)     // 眼前這面牆載好，再載另外兩面
  const [seen, setSeen] = useState(() => WALLS.map((w) => (w.id === entry.wall ? '1' : '0')).join(''))   // 畫面上看得到哪幾面牆（看不到的不畫螢火蟲）
  const count = useRef(0)

  const show = useCallback((id: WallId, x = GW / 2, smooth = true) => {
    const el = scroller.current, st = strip.current
    if (!el || !st) return
    el.scrollTo({ left: ((WALLS.findIndex((w) => w.id === id) * GW + x) / (GW * WALLS.length)) * st.offsetWidth - el.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' })
  }, [])
  useLayoutEffect(() => { show(entry.wall, entry.x, false) }, [show, entry])
  useEffect(() => { const t = setTimeout(() => setRest(true), 1500); return () => clearTimeout(t) }, [])
  // 牆上會動的零件是另一張圖：等它也載好，牆才一起出現，不會先看到少了紫藤和燈的牆
  useEffect(() => {
    let off = false
    for (const w of WALLS) if (w.id === entry.wall || rest) {
      const im = new Image(), done = () => { if (!off) setReady((r) => (r[fxOf(w.id)] ? r : { ...r, [fxOf(w.id)]: true })) }
      im.src = fxOf(w.id)
      if (im.decode) im.decode().then(done, done); else im.onload = im.onerror = done
    }
    return () => { off = true }
  }, [entry, rest])
  // 人在花房裡時喝了第一杯：帶到剛種下的那一盆
  const homeWas = useRef(home?.id)
  useEffect(() => {
    if (!home || home.id === homeWas.current) return
    homeWas.current = home.id
    show(wallOf(home.id)!.id, home.x)
  }, [home, show])

  const moved = useRef(false)
  useEffect(() => { const t = setTimeout(() => { moved.current = true }, 500); return () => clearTimeout(t) }, [])
  const onScroll = () => {
    const el = scroller.current, st = strip.current
    if (!el || !st) return
    const w = st.offsetWidth / WALLS.length, i = Math.floor((el.scrollLeft + el.clientWidth / 2) / w)
    setView(WALLS[Math.max(0, Math.min(WALLS.length - 1, i))].id)
    setSeen(WALLS.map((_, i) => (el.scrollLeft < (i + 1) * w + 60 && el.scrollLeft + el.clientWidth > i * w - 60 ? '1' : '0')).join(''))
    if (moved.current && hint) setHint(false)
  }

  /** 點到的位置：整條圖上的座標 */
  const spotAt = (e: React.MouseEvent) => {
    const box = strip.current!.getBoundingClientRect()
    return { X: ((e.clientX - box.left) / box.width) * GW * WALLS.length, y: ((e.clientY - box.top) / box.height) * GH }
  }
  /** 離點到的位置最近的盆子（盆子很小，手指點不準也選得到）；d 是差多遠 */
  const nearest = (X: number, y: number): { pot: Pot; d: number } | null => {
    const wi = Math.max(0, Math.min(WALLS.length - 1, Math.floor(X / GW))), x = X - wi * GW
    let best: { pot: Pot; d: number } | null = null, score = Infinity
    for (const p of WALLS[wi].pots) {
      const has = planted.has(p.id), cx = p.x + (p.at ?? 0)
      const half = has && y < p.y ? Math.max(p.rx, p.w * 0.4) : p.rx + 4
      const dx = Math.max(0, Math.abs(x - (y < p.y ? cx : p.x)) - half)
      const dy = Math.max(0, p.y - (has ? p.h * 0.9 : 18) - y, y - p.y - p.b)
      const d = Math.hypot(dx, dy)
      if (d > 28) continue
      const s = d * 10 + Math.hypot((x - cx) / (p.rx + 10), (y - p.y) / (p.b + (has ? p.h * 0.5 : 20)))
      if (s < score) { score = s; best = { pot: p, d } }
    }
    return best
  }
  const onTap = (e: React.MouseEvent) => {
    const id = e.detail === 0 ? (e.target as Element).closest<HTMLElement>('[data-pot]')?.dataset.pot : undefined   // 鍵盤或朗讀軟體
    const { X, y } = spotAt(e), near = id ? { pot: potOf(id)!, d: 0 } : nearest(X, y), fx = id ? null : pieceAt(X, y)
    if (!id) flyers.current?.startle(X, y)
    // 盆子和會晃的東西都在附近：點在種了花的盆子上就是盆子，不然看哪個近
    const hit = fx && !(near && (near.d < fx.d || (near.d === 0 && planted.has(near.pot.id)))) ? fx.p : null
    const pot = hit ? (hit.kind === 'basket' ? potOf(hit.id) : undefined) : near?.pot
    // 從左邊碰它就往右晃，從右邊碰就往左
    const sway = (p: NonNullable<typeof hit>) => nudge(strip.current!, p, !id && X % GW > p.box[0] + p.box[2] / 2 ? -1 : 1)
    if (pot) {
      const p = basketOf(pot.id)
      if (p) sway(p)
      setHint(false); setPoke({ id: pot.id, n: ++count.current })
      if (planted.has(pot.id)) try { navigator.vibrate?.(12) } catch { /* 不支援震動也沒關係 */ }
    } else if (hit) {
      sway(hit); setHint(false)
      if (hit.kind === 'lamp' || hit.kind === 'post') setFlash({ k: hit.kind, n: ++count.current })
    }
  }
  const tipped = poke ? potOf(poke.id) : undefined, tippedG = poke ? planted.get(poke.id) : undefined

  return (
    <div className="gh">
      <div className="scene-scroll gh-scroll" ref={scroller} onScroll={onScroll}>
        <div className={'gh-strip' + (light.stars > 0.3 ? ' night' : '')} ref={strip} onClick={onTap}>
          {WALLS.map((w) => {
            const shown = !!ready[fxOf(w.id)] && !!ready[light.stars < 1 ? w.img : w.night]
            return (
            <div key={w.id} className="gh-wall" role="group" aria-label={`花房${w.label}，${w.pots.length} 個盆子，種了 ${w.pots.filter((p) => planted.has(p.id)).length} 盆`} style={{ backgroundImage: `url(${light.stars > 0.5 ? w.nlqip : w.lqip})` }}>
              {/* 白天的圖在下、夜晚的圖在上，黃昏和清晨慢慢換過去 */}
              {(w.id === entry.wall || rest) && [w.img, w.night].map((src, i) => (i ? light.stars > 0 : light.stars < 1) && (
                <img key={src} className="gh-bg" src={src} alt="" draggable={false} fetchPriority={w.id === entry.wall ? 'high' : 'auto'} style={{ opacity: !ready[src] || !ready[fxOf(w.id)] ? 0 : i ? light.stars : 1 }}
                  ref={(el) => { if (el?.complete && el.naturalWidth && !ready[src]) setReady((r) => ({ ...r, [src]: true })) }}
                  onLoad={() => { setReady((r) => ({ ...r, [src]: true })); if (w.id === entry.wall) setRest(true) }} />
              ))}
              {(w.id === entry.wall || rest) && <Fixtures wall={w.id} show={shown} />}
              {w.pots.map((p) => {
                const g = planted.get(p.id)
                const hung = basketOf(p.id)   // 掛著的籃子點了是整籃一起盪，花不用另外彈一下
                const plant = g && <PotPlant key={p.id + g.f.id + g.stage} pot={p} g={g} poke={poke?.id === p.id && !hung ? poke.n : 0} fresh={g.today && g.stage !== entry.stage} />
                return hung ? <Hanging key={p.id} pot={p} show={shown}>{plant}</Hanging> : plant
              })}
              {STEAM.filter((c) => c.wall === w.id).map((c) => (
                <span key={c.x} className="gh-steam" style={{ left: px(c.x), top: py(c.y), zIndex: 10 + c.y }} aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} style={{ backgroundImage: 'url(garden/gh-steam.webp)' }} />)}</span>
              ))}
              {w.pots.map((p) => {
                const g = planted.get(p.id)
                return g && <button key={p.id} data-pot={p.id} className="gh-pot" aria-label={`${p.name}：${g.label}`}
                  style={{ left: px(p.x - p.rx - 4), top: py(p.y - p.ry - 4), width: px(p.rx * 2 + 8), height: py(p.b + p.ry + 4) }} />
              })}
              {home && w.pots.includes(home) && <span className="today-tag gh-today" style={{ left: px(home.x), top: py(home.y + home.b) }} aria-hidden="true">今天</span>}
              {tipped && w.pots.includes(tipped) && (
                <Tip key={poke!.n} x={tipped.x + (tippedG ? tipped.at ?? 0 : 0)} text={tippedG?.label ?? '空盆，等每天喝水的花種進來'}
                  y={tippedG ? Math.min(...arrange(tipped, tippedG).map((s) => s.y - s.h)) : tipped.y - tipped.ry - 4} />
              )}
              <span className="gh-dusk" style={{ opacity: light.lamps }} />
            </div>
            )
          })}
          <img className="gh-post" src="garden/gh-post-l.webp" alt="" draggable={false} style={{ left: `${100 / 3}%` }} />
          <img className="gh-post" src="garden/gh-post-r.webp" alt="" draggable={false} style={{ left: `${200 / 3}%` }} />
          <span className="tint" style={{ background: light.tint, opacity: light.alpha * (1 - 0.55 * light.stars) }} />
          <span className="gh-lamps" style={{ opacity: 0.16 + light.lamps * 0.84 }}>{LAMPS.map((l) => <i key={l.k} data-glow={l.k} style={glow(l, l.size)} />)}</span>
          {LAMPS.map((l) => <span key={l.k} className="gh-flash" data-glow={l.k} style={glow(l, 230)} aria-hidden="true">{flash?.k === l.k && <i key={flash.n} className="lamp-flash" />}</span>)}
          <Flyers ref={flyers} scroller={scroller} perches={perches} near={[...seen].map((c) => c === '1')} stars={light.stars} />
          {light.stars < 0.3 && <span className="gh-motes" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: `${4 + i * 8.1}%`, top: `${44 + ((i * 37) % 46)}%`, animationDelay: `${-i * 1.7}s` }} />)}</span>}
        </div>
      </div>

      <button className="gh-back" onClick={onExit}><Icon name="chevronLeft" size={16} />回花園</button>
      <span className="scene-time gh-time">{phaseName(m)} {clock(m)}</span>
      <div className="gh-views" role="group" aria-label="看花房的哪一面">
        {WALLS.map((w) => <button key={w.id} className={w.id === view ? 'on' : ''} aria-pressed={w.id === view} onClick={() => show(w.id)}>{w.label}</button>)}
      </div>
      {hint && !home && <span className="scene-hint gh-hint" aria-hidden="true">{planted.size ? '左右滑看三面牆' : '每天喝水的花會隨機種進花園或花房'}</span>}
    </div>
  )
}

/** 花房裡會亮的燈：正面的吊燈、左邊窗外的路燈（座標＝那面牆的圖片像素，size 是光暈多大） */
const LAMPS: { k: 'lamp' | 'post'; wall: WallId; x: number; y: number; size: number }[] = [
  { k: 'lamp', wall: 'front', x: 766, y: 282, size: 438 },
  { k: 'post', wall: 'left', x: 435, y: 402, size: 276 },
]
/** 燈的光：中心在燈泡上，轉軸在燈掛著的地方，燈晃的時候光跟著晃 */
const glow = (l: (typeof LAMPS)[number], size: number) => {
  const [ax, ay] = pieceOf(l.k)!.pivot!, long = GW * WALLS.length, half = `${(-size / long) * 50}%`
  return { left: `${((WALLS.findIndex((w) => w.id === l.wall) * GW + l.x) / long) * 100}%`, top: py(l.y), width: `${(size / long) * 100}%`, marginLeft: half, marginTop: half, transformOrigin: `${50 + ((ax - l.x) / size) * 100}% ${50 + ((ay - l.y) / size) * 100}%` }
}
/** 冒著熱氣的杯子（杯口的位置） */
const STEAM: { wall: WallId; x: number; y: number }[] = [{ wall: 'left', x: 540, y: 598 }, { wall: 'front', x: 552, y: 632 }]
/** 蝴蝶會停的地方：紫藤、玫瑰、角落的花、椅背、長椅的雕花 */
const PERCHES: Perch[] = ([
  ['left', [[766, 232], [952, 280], [1030, 190], [1186, 142], [1284, 128], [1294, 402], [627, 286], [921, 450]]],
  ['front', [[108, 142], [172, 176], [58, 256], [316, 206], [1330, 150], [1366, 262], [1425, 352], [1500, 430], [1041, 560]]],
  ['right', [[386, 118], [276, 190], [177, 300], [185, 434]]],
] as [WallId, [number, number][]][]).flatMap(([w, ps]) => ps.map(([x, y], i) => ({ id: w + i, x: WALLS.findIndex((o) => o.id === w) * GW + x, y })))
