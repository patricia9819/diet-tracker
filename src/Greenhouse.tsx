import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { useStore } from './store'
import { collection, DEX_ORDER, flowerOf, flowerSrc, spriteStyle, type Flower } from './garden'
import { clock, lightAt, phaseName, rng } from './daylight'
import { GH, GW, potOf, WALLS, type Pot, type WallId } from './greenhouse'
import { fmtDate, todayISO } from './util'
import { Sheet } from './ui'
import { Icon } from './icons'
import { toast } from './dialogs'

type Store = ReturnType<typeof useStore>
const px = (x: number) => `${(x / GW) * 100}%`
const py = (y: number) => `${(y / GH) * 100}%`

type Stem = { part: 'g2' | 'g4'; x: number; y: number; w: number; h: number; rot: number; flip: boolean; back?: boolean; delay: number }
/** 一個盆子裡怎麼種：小盆 1 株加襯葉；大盆 3 株，中間高、兩旁往外斜；長條盆排成一排 */
function arrange(p: Pot, f: Flower): Stem[] {
  const g = f.gsizes
  const [gw, gh] = g ? g[2] : f.sizes[4], [lw, lh] = g ? g[0] : f.sizes[2]
  const r = rng(p.id + f.id), cx = p.x + (p.at ?? 0), n = p.n ?? 1
  const out: Stem[] = []
  const put = (part: 'g2' | 'g4', dx: number, dy: number, k: number, rot: number, back?: boolean) => {
    const [w, h] = part === 'g4' ? [gw, gh] : [lw, lh]
    // 花莖最底下的 6% 是淡出的，種深一點讓它落在土裡，但不超過盆口前緣
    out.push({ part, x: cx + dx, y: p.y + Math.min(p.ry * 0.62, dy + h * k * 0.06), w: w * k, h: h * k, rot, flip: r() < 0.5, back, delay: -Math.round(r() * 4000) })
  }
  if (p.row) {
    const gap = (p.rx * 2) / n, k = Math.min(p.h / gh, ((p.w / n) * 1.32) / gw)
    for (let i = 0; i < n; i++) put('g4', (i - (n - 1) / 2) * gap + (r() - 0.5) * gap * 0.16, p.ry * 0.7, k * (0.9 + r() * 0.14), (r() - 0.5) * 7)
    return out
  }
  if (n > 1) {
    const dx = p.rx * 0.46, rad = (12 * Math.PI) / 180
    const k = Math.min(p.h / gh, p.w / gw, (p.w / 2 - dx) / (0.84 * (gw * 0.46 + gh * Math.sin(rad))))
    const kl = Math.min((k * gh * 0.62) / lh, (p.rx * 1.1) / lw)
    put('g2', -p.rx * 0.62, -p.ry * 0.1, kl, -20, true)
    put('g2', p.rx * 0.62, -p.ry * 0.1, kl, 20, true)
    put('g4', 0, -p.ry * 0.3, k, (r() - 0.5) * 4)
    put('g4', -dx, p.ry * 0.2, k * 0.84, -12 + r() * 3)
    put('g4', dx, p.ry * 0.25, k * 0.8, 12 - r() * 3)
    return out
  }
  const k = Math.min(p.h / gh, p.w / gw)
  if (p.rx > 16) {
    const kl = Math.min((k * gh * 0.6) / lh, (p.rx * 1.15) / lw)
    put('g2', -p.rx * 0.5, 0, kl, -14, true)
    put('g2', p.rx * 0.5, 0, kl, 14, true)
  }
  put('g4', 0, p.ry * 0.2, k, (r() - 0.5) * 5)
  return out
}

/** 盆口的土：後半圈微微隆起、前半圈貼著盆口內緣 */
function mound(x: number, y: number, rx: number, up: number, down: number) {
  const h = up + down, a = (up / h) * 100
  return { backgroundImage: 'url(garden/gh-soil.webp)', left: px(x - rx), top: py(y - up), width: px(rx * 2), height: py(h), borderRadius: `50% / ${a}% ${a}% ${100 - a}% ${100 - a}%` }
}

function PotPlant({ pot, f, poke, fresh }: { pot: Pot; f: Flower; poke: number; fresh: boolean }) {
  const stems = useMemo(() => arrange(pot, f), [pot, f])
  const water = f.pond, eye = pot.ry < 1
  const up = eye ? Math.max(3, pot.rx * 0.15) : pot.ry * 1.02 + pot.rx * 0.05
  return (
    <span className={'gh-plant' + (poke ? ' poked' : '') + (fresh ? ' fresh' : '')} aria-hidden="true"
      style={{ zIndex: 10 + Math.round(pot.y), ...(pot.clip ? { clipPath: `polygon(${pot.clip.map(([x, y]) => `${px(x)} ${py(y)}`).join(', ')})` } : {}) }}>
      {!pot.tray && <i className={water ? 'gh-soil water' : 'gh-soil'} style={{ ...mound(pot.x, pot.y, pot.rx * 0.985, water ? pot.ry * 0.8 + 1 : up, pot.ry * 0.94), ...(water ? { backgroundImage: undefined } : {}) }} />}
      {stems.map((s, i) => (
        <span key={i} className={'gh-stem' + (s.back ? ' back' : '')} style={{ left: px(s.x), top: py(s.y), width: px(s.w), height: py(s.h), animationDelay: `${i * 70}ms` }}>
          <span key={poke} className="pimg" style={{ ...(f.gsizes ? spriteStyle(f, s.part) : spriteStyle(f, s.part === 'g4' ? '4' : '2')), animationDelay: poke ? `${i * 40}ms, ${1500 + i * 40}ms` : `${s.delay}ms`, ['--r' as string]: `${s.rot}deg`, ...(s.flip ? { scale: '-1 1' } : {}) }} />
        </span>
      ))}
      {!water && (pot.tray
        ? <i className="gh-soil lip" style={{ ...mound(pot.x, pot.y + 5, pot.rx * 1.02, 6, 0.6), borderRadius: '30% 34% 0 0 / 70% 60% 0 0' }} />
        : <i className="gh-soil lip" style={eye ? mound(pot.x + (pot.at ?? 0), pot.y, pot.rx * 0.62, up * 0.8, 0) : mound(pot.x + (pot.at ?? 0), pot.y + pot.ry * 0.46, pot.rx * 0.66, pot.ry * 0.42 + 1.4, pot.ry * 0.42)} />)}
    </span>
  )
}

export default function Greenhouse({ store, minutes: m, onExit }: { store: Store; minutes: number; onExit: () => void }) {
  const { data } = store
  const light = lightAt(m)
  const planted = data.greenhouse ?? {}
  const got = useMemo(() => collection(data), [data])
  const choices = useMemo(() => DEX_ORDER.filter((f) => got.has(f.id)), [got])

  const scroller = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<WallId>('front')
  const [sel, setSel] = useState<{ id: string; pick: boolean } | null>(null)
  const [poke, setPoke] = useState<{ id: string; n: number } | null>(null)
  const [fresh, setFresh] = useState('')
  const [marks, setMarks] = useState<Partial<Record<WallId, number>>>({ front: 1 })   // 空盆上的「＋」：走到那面牆、點到空地時閃一下
  const [hint, setHint] = useState(true)
  const [flash, setFlash] = useState<{ k: 'lamp' | 'post'; n: number } | null>(null)
  const [ready, setReady] = useState<Record<string, boolean>>({})
  const [sides, setSides] = useState(false)     // 正面載好再載左右兩面
  const count = useRef(1)

  const goto = useCallback((id: WallId, smooth = true) => {
    const el = scroller.current, st = strip.current
    if (!el || !st) return
    const w = st.offsetWidth / WALLS.length
    el.scrollTo({ left: w * (WALLS.findIndex((x) => x.id === id) + 0.5) - el.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' })
  }, [])
  useLayoutEffect(() => { goto('front', false) }, [goto])
  useEffect(() => { const t = setTimeout(() => setSides(true), 1500); return () => clearTimeout(t) }, [])
  const showMarks = (id: WallId) => { const n = ++count.current; setMarks((o) => ({ ...o, [id]: n })) }
  useEffect(() => { if (!fresh) return; const t = setTimeout(() => setFresh(''), 1600); return () => clearTimeout(t) }, [fresh])

  const moved = useRef(false)
  useEffect(() => { const t = setTimeout(() => { moved.current = true }, 500); return () => clearTimeout(t) }, [])
  const onScroll = () => {
    const el = scroller.current, st = strip.current
    if (!el || !st) return
    const i = Math.floor((el.scrollLeft + el.clientWidth / 2) / (st.offsetWidth / WALLS.length))
    const id = WALLS[Math.max(0, Math.min(WALLS.length - 1, i))].id
    if (id !== view) { setView(id); showMarks(id); if (sel && !sel.pick) setSel(null) }   // 滑到別面牆：收起資訊列，換回三面牆的按鈕
    if (moved.current && hint) setHint(false)
  }

  /** 離點到的位置最近的盆子（盆子很小，手指點不準也選得到） */
  const nearest = (e: React.MouseEvent): Pot | null => {
    const box = strip.current!.getBoundingClientRect()
    const X = ((e.clientX - box.left) / box.width) * GW * WALLS.length, y = ((e.clientY - box.top) / box.height) * GH
    const wi = Math.max(0, Math.min(WALLS.length - 1, Math.floor(X / GW))), x = X - wi * GW
    let best: Pot | null = null, score = Infinity
    for (const p of WALLS[wi].pots) {
      const has = !!planted[p.id], cx = p.x + (p.at ?? 0)
      const half = has && y < p.y ? Math.max(p.rx, p.w * 0.4) : p.rx + 4
      const dx = Math.max(0, Math.abs(x - (y < p.y ? cx : p.x)) - half)
      const dy = Math.max(0, p.y - (has ? p.h * 0.9 : 18) - y, y - p.y - p.b)
      const d = Math.hypot(dx, dy)
      if (d > 28) continue
      const s = d * 10 + Math.hypot((x - cx) / (p.rx + 10), (y - p.y) / (p.b + (has ? p.h * 0.5 : 20)))
      if (s < score) { score = s; best = p }
    }
    return best
  }
  const open = (p: Pot) => {
    setHint(false)
    if (planted[p.id] && flowerOf(planted[p.id].f)) {
      setPoke({ id: p.id, n: ++count.current }); setSel({ id: p.id, pick: false })
      try { navigator.vibrate?.(12) } catch { /* 不支援震動也沒關係 */ }
    } else setSel({ id: p.id, pick: true })
  }
  const onTap = (e: React.MouseEvent) => {
    const id = e.detail === 0 ? (e.target as Element).closest<HTMLElement>('[data-pot]')?.dataset.pot : undefined   // 鍵盤或朗讀軟體
    const p = id ? potOf(id) ?? null : nearest(e)
    if (p) return open(p)
    if (sel) return setSel(null)
    const box = strip.current!.getBoundingClientRect()
    const X = ((e.clientX - box.left) / box.width) * GW * WALLS.length, y = ((e.clientY - box.top) / box.height) * GH
    for (const l of LAMPS) if (Math.abs(X - WALLS.findIndex((w) => w.id === l.wall) * GW - l.x) < 62 && Math.abs(y - l.y) < 70) { setFlash({ k: l.k, n: ++count.current }); return }
    showMarks(WALLS[Math.max(0, Math.min(WALLS.length - 1, Math.floor(X / GW)))].id)
  }

  const pot = sel ? potOf(sel.id) : undefined
  const cur = sel ? planted[sel.id] : undefined
  const curF = flowerOf(cur?.f)
  const plant = (f: Flower) => {
    if (!pot) return
    store.update((d) => ({ ...d, greenhouse: { ...d.greenhouse, [pot.id]: { f: f.id, d: todayISO() } } }))
    setFresh(pot.id); setSel(null)
    toast(`${pot.name}種了${f.name}`)
  }
  const remove = () => {
    if (!pot) return
    store.update((d) => { const g = { ...d.greenhouse }; delete g[pot.id]; return { ...d, greenhouse: g } })
    setSel(null)
    toast('移走了，盆子空出來了')
  }

  return (
    <div className="gh">
      <div className="scene-scroll gh-scroll" ref={scroller} onScroll={onScroll}>
        <div className={'gh-strip' + (light.stars > 0.3 ? ' night' : '')} ref={strip} onClick={onTap}>
          {WALLS.map((w) => (
            <div key={w.id} className="gh-wall" role="group" aria-label={`花房${w.label}`} style={{ backgroundImage: `url(${light.stars > 0.5 ? w.nlqip : w.lqip})` }}>
              {/* 白天的圖在下、夜晚的圖在上，黃昏和清晨慢慢換過去 */}
              {(w.id === 'front' || sides) && [w.img, w.night].map((src, i) => (i ? light.stars > 0 : light.stars < 1) && (
                <img key={src} className="gh-bg" src={src} alt="" draggable={false} fetchPriority={w.id === 'front' ? 'high' : 'auto'} style={{ opacity: !ready[src] ? 0 : i ? light.stars : 1 }}
                  ref={(el) => { if (el?.complete && el.naturalWidth && !ready[src]) setReady((r) => ({ ...r, [src]: true })) }}
                  onLoad={() => { setReady((r) => ({ ...r, [src]: true })); if (w.id === 'front') setSides(true) }} />
              ))}
              {w.pots.map((p) => {
                const f = flowerOf(planted[p.id]?.f)
                return f ? <PotPlant key={p.id + f.id} pot={p} f={f} poke={poke?.id === p.id ? poke.n : 0} fresh={fresh === p.id} /> : null
              })}
              {w.pots.map((p) => {
                const f = flowerOf(planted[p.id]?.f)
                return <button key={p.id} data-pot={p.id} className="gh-pot" aria-label={f ? `${p.name}：${f.name}` : `${p.name}：空盆，種花`}
                  style={{ left: px(p.x - p.rx - 4), top: py(p.y - p.ry - 4), width: px(p.rx * 2 + 8), height: py(p.b + p.ry + 4) }} />
              })}
              {sel && w.pots.some((p) => p.id === sel.id) && pot && (
                <span className="gh-ring" style={{ left: px(pot.x - pot.rx - 7), top: py(pot.y - pot.ry - 8), width: px(pot.rx * 2 + 14), height: py(pot.ry * 2 + 16) }} aria-hidden="true" />
              )}
              {!!marks[w.id] && w.pots.filter((p) => !flowerOf(planted[p.id]?.f)).map((p, i) => (
                <span key={`${marks[w.id]}-${p.id}`} className="gh-mark" style={{ left: px(p.x), top: py(p.y - p.ry), animationDelay: `${0.35 + (i % 7) * 0.09}s` }} aria-hidden="true">+</span>
              ))}
              <span className="gh-dusk" style={{ opacity: light.lamps }} />
            </div>
          ))}
          <img className="gh-post" src="garden/gh-post-l.webp" alt="" draggable={false} style={{ left: `${100 / 3}%` }} />
          <img className="gh-post" src="garden/gh-post-r.webp" alt="" draggable={false} style={{ left: `${200 / 3}%` }} />
          <span className="tint" style={{ background: light.tint, opacity: light.alpha * (1 - 0.55 * light.stars) }} />
          <span className="gh-lamps" style={{ opacity: 0.16 + light.lamps * 0.84 }}>{LAMPS.map((l) => <i key={l.k} className={l.k} style={{ left: lampX(l), top: py(l.y) }} />)}</span>
          {LAMPS.map((l) => (flash?.k === l.k ? <span key={l.k + flash.n} className="lamp-flash" style={{ left: lampX(l), top: py(l.y) }} aria-hidden="true" /> : null))}
          {light.stars < 0.3 && <span className="gh-motes" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: `${4 + i * 8.1}%`, top: `${44 + ((i * 37) % 46)}%`, animationDelay: `${-i * 1.7}s` }} />)}</span>}
        </div>
      </div>

      <button className="gh-back" onClick={onExit}><Icon name="chevronLeft" size={16} />回花園</button>
      <span className="scene-time gh-time">{phaseName(m)} {clock(m)}</span>
      {!(sel && !sel.pick && curF) && (
        <div className="gh-views" role="group" aria-label="看花房的哪一面">
          {WALLS.map((w) => <button key={w.id} className={w.id === view ? 'on' : ''} aria-pressed={w.id === view} onClick={() => goto(w.id)}>{w.label}</button>)}
        </div>
      )}
      {hint && !sel && <span className="scene-hint gh-hint" aria-hidden="true">點空盆種花，左右滑看三面牆</span>}

      {sel && !sel.pick && pot && curF && (
        <div className="gh-bar" role="region" aria-label={`${pot.name}：${curF.name}`}>
          <img src={flowerSrc(curF.id, 'p')} alt="" />
          <span><b>{curF.name}</b><small>{pot.name}，{fmtDate(cur!.d).replace(/（.）/, '')} 種下</small></span>
          <button onClick={() => setSel({ id: pot.id, pick: true })}>換一種</button>
          <button className="rm" onClick={remove}>移走</button>
        </div>
      )}
      {sel?.pick && pot && (
        <Sheet title={`種進${pot.name}`} onClose={() => setSel(null)}>
          {choices.length ? (
            <>
              <p className="gh-note">開過的花都可以種，同一種可以種很多盆。</p>
              <div className="dex gh-pick">
                {choices.map((f) => (
                  <button key={f.id} className={curF?.id === f.id ? 'on' : ''} onClick={() => plant(f)} aria-label={curF?.id === f.id ? `${f.name}，現在種的` : f.name}>
                    <img src={flowerSrc(f.id, 'p')} alt="" loading="lazy" />
                    <span>{f.name}</span>
                  </button>
                ))}
              </div>
            </>
          ) : <p className="gh-note empty">還沒有開過的花。<br />喝水達標、讓當天的花盛開，就能種進花房。</p>}
        </Sheet>
      )}
    </div>
  )
}

/** 花房裡會亮的燈：正面的吊燈、左邊窗外的路燈（座標＝那面牆的圖片像素） */
const LAMPS: { k: 'lamp' | 'post'; wall: WallId; x: number; y: number }[] = [
  { k: 'lamp', wall: 'front', x: 766, y: 282 },
  { k: 'post', wall: 'left', x: 435, y: 402 },
]
const lampX = (l: (typeof LAMPS)[number]) => `${((WALLS.findIndex((w) => w.id === l.wall) * GW + l.x) / (GW * WALLS.length)) * 100}%`
