import type { ReactNode } from 'react'
import { fxOf, GH, GW, WALLS, type Pot, type WallId } from './greenhouse'
import { PIECES, SHEET, type Kind, type Piece } from './greenhouse-fx'
import { push, type Pose, type Swing } from './sway'

/** 花房裡點了會晃的東西：紫藤、燈、掛籃、澆水壺。平常就擺在牆上原來的位置，點到才推一把 */
const px = (x: number) => `${(x / GW) * 100}%`
const py = (y: number) => `${(y / GH) * 100}%`
const wallAt = (id: WallId) => WALLS.findIndex((w) => w.id === id)
export const pieceOf = (id: string) => PIECES.find((p) => p.id === id)
/** 這個盆子是掛著的籃子的話，它的零件（編號一樣） */
export const basketOf = (potId: string) => PIECES.find((p) => p.kind === 'basket' && p.id === potId)

type Mover = Exclude<Kind, 'bar'>
/** 吊得長的慢慢盪、小小一串的輕輕搖、放在桌上的左右晃兩下就站穩 */
const SWING: Record<Mover, Swing> = {
  wisteria: { hz: 1.15, fade: 1.05, kick: 4.6, max: 9 },
  basket: { hz: 0.55, fade: 0.75, kick: 2.6, max: 5 },
  lamp: { hz: 0.5, fade: 0.6, kick: 2.3, max: 4.5 },
  post: { hz: 0.95, fade: 0.95, kick: 4.2, max: 8 },
  can: { hz: 2.3, fade: 3, kick: 3.4, max: 5.5 },
}
/** 手指點不準：離邊緣多遠還算點到（圖片像素） */
const REACH: Record<Mover, number> = { wisteria: 12, basket: 14, lamp: 28, post: 26, can: 18 }

/** 點離一個多邊形多遠，在裡面就是 0 */
function away(poly: [number, number][], x: number, y: number) {
  let inside = false, d = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey))
  }
  return inside ? 0 : d
}
/** 點到哪一樣東西（X 是整條圖的座標）；d 是差多遠 */
export function pieceAt(X: number, y: number): { p: Piece; d: number } | null {
  let best: { p: Piece; d: number } | null = null
  for (const p of PIECES) {
    if (p.kind === 'bar') continue
    const d = Math.min(...p.hit!.map((h) => away(h, X - wallAt(p.wall) * GW, y)))
    if (d <= REACH[p.kind] && d < (best?.d ?? Infinity)) best = { p, d }
  }
  return best
}

const still = () => !Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches
/** 推它一把。dir：1 往右、-1 往左。燈的光暈跟著燈一起晃；紫藤會輕輕帶到旁邊的幾串 */
export function nudge(strip: HTMLElement, p: Piece, dir: number) {
  const el = strip.querySelector(`[data-fx="${p.id}"]`)
  if (!el || p.kind === 'bar' || still()) return
  // 吊著的東西繞著上面的掛點轉；澆水壺靠著底部的左右兩邊搖，不會陷進桌子裡（用像素、不用 %，瀏覽器才能直接交給顯示晶片）
  const lift = (p.half ?? 0) * (strip.offsetHeight / GH)
  const turn: Pose = p.kind === 'can'
    ? (d) => `translateY(${(-Math.abs(Math.sin((d * Math.PI) / 180)) * lift).toFixed(2)}px) rotate(${d}deg)`
    : (d) => `rotate(${-d}deg)`
  const glow = [...strip.querySelectorAll(`[data-glow="${p.id}"]`)].map((g): [Element, Pose] => [g, (d) => `rotate(${-d}deg)`])
  const s = SWING[p.kind]
  // 籃子盪的時候，裡面的花先跟著籃子一起動，停了再自己搖：兩種一起動的話，瀏覽器每一格都要重算整面牆
  if (p.kind === 'basket') el.classList.add('swing')
  push(el, p.kind === 'wisteria' ? { ...s, hz: s.hz * Math.sqrt(170 / p.box[3]) } : s, dir, [[el, turn], ...glow], () => el.classList.remove('swing'))
  if (p.kind !== 'wisteria' || Math.abs(dir) < 0.5) return
  const cx = p.box[0] + p.box[2] / 2
  for (const q of PIECES) {
    const far = Math.abs(q.box[0] + q.box[2] / 2 - cx)
    if (q !== p && q.kind === p.kind && q.wall === p.wall && far < 100 && Math.abs(q.box[1] - p.box[1]) < 130) setTimeout(() => nudge(strip, q, dir * 0.26), 60 + far)
  }
}

const at = (v: number, from: number, size: number) => `${(((v - from) / size) * 100).toFixed(2)}%`
/** 圖集裡的一塊，貼在牆上原來的位置 */
export function Sprite({ p, id }: { p: Piece; id?: string }) {
  const [x, y, w, h] = p.box, [W, H] = SHEET[p.wall]
  return (
    <i className="gh-fx" data-fx={id} style={{
      left: px(x), top: py(y), width: px(w), height: py(h), backgroundImage: `url(${fxOf(p.wall)})`,
      backgroundSize: `${(W / w) * 100}% ${(H / h) * 100}%`, backgroundPosition: `${(p.at[0] / (W - w)) * 100}% ${(p.at[1] / (H - h)) * 100}%`,
      ...(p.pivot ? { transformOrigin: `${at(p.pivot[0], x, w)} ${at(p.pivot[1], y, h)}` } : {}),
    }} />
  )
}
/** 一面牆上的零件（掛籃除外：它跟裡面的花是一起的） */
export const Fixtures = ({ wall, show }: { wall: WallId; show: boolean }) => (
  <span className="gh-fxs" style={{ opacity: show ? 1 : 0 }} aria-hidden="true">
    {PIECES.filter((p) => p.wall === wall && p.kind !== 'basket').map((p) => <Sprite key={p.id} p={p} id={p.id} />)}
  </span>
)
/** 掛籃和籃子裡的花：包在一起，晃的時候整組一起晃 */
export function Hanging({ pot, show, children }: { pot: Pot; show: boolean; children: ReactNode }) {
  const p = basketOf(pot.id)!, w = 260, h = 312, x = pot.x - w / 2, y = pot.y - 237
  return (
    <span className="gh-hang" data-fx={p.id} aria-hidden="true" style={{ zIndex: 10 + Math.round(pot.y), left: px(x), top: py(y), width: px(w), height: py(h), opacity: show ? 1 : 0, transformOrigin: `${at(p.pivot![0], x, w)} ${at(p.pivot![1], y, h)}` }}>
      <span style={{ left: at(0, x, w), top: at(0, y, h), width: `${(GW / w) * 100}%`, height: `${(GH / h) * 100}%` }}><Sprite p={p} />{children}</span>
    </span>
  )
}
