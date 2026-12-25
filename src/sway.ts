/** 點一下會晃的東西：推一把、慢慢停下來。還在晃的時候再點，就從現在的角度接著推，不會跳一下 */
export interface Swing {
  hz: number     // 一秒來回幾次（掛得越長越慢）
  fade: number   // 停得多快
  kick: number   // 推一把大約晃幾度
  max: number    // 一直點也不會超過幾度
}
/** 角度（度）→ CSS transform */
export type Pose = (deg: number) => string

type Run = { t: number; a: number; v: number; s: Swing; anims: Animation[] }
const runs = new WeakMap<Element, Run>()

/** 推完 t 秒後的角度與角速度（阻尼擺動） */
const after = ({ a, v, s }: Run, t: number): [number, number] => {
  const w = 2 * Math.PI * s.hz, e = Math.exp(-s.fade * t), b = (v + s.fade * a) / w
  const now = e * (a * Math.cos(w * t) + b * Math.sin(w * t))
  return [now, e * w * (b * Math.cos(w * t) - a * Math.sin(w * t)) - s.fade * now]
}

/** 推 el 一把：dir 是方向和力道（1 往右、-1 往左、0.3 輕輕帶到），角度是正的表示偏右；parts 是要一起動的元素；停下來時呼叫 done */
export function push(el: Element, s: Swing, dir: number, parts: [Element, Pose][], done?: () => void) {
  const now = performance.now() / 1000, old = runs.get(el), w = 2 * Math.PI * s.hz
  const [a, v0] = old ? after(old, now - old.t) : [0, 0]
  // 最大只晃到 max 度：超過的力道就不加了
  const room = Math.sqrt(Math.max(0, s.max * s.max - a * a)) * w
  const v = Math.max(-room, Math.min(room, v0 + dir * s.kick * w + s.fade * a)) - s.fade * a
  const run: Run = { t: now, a, v, s, anims: [] }
  const size = Math.hypot(a, (v + s.fade * a) / w), secs = Math.log(Math.max(size, 0.1) / 0.05) / s.fade
  const n = Math.max(2, Math.ceil(secs * 24))
  const deg = Array.from({ length: n + 1 }, (_, i) => (i < n ? after(run, (i / n) * secs)[0] : 0))
  old?.anims.forEach((x) => x.cancel())
  run.anims = parts.map(([p, pose]) => p.animate(deg.map((d) => ({ transform: pose(+d.toFixed(3)) })), { duration: secs * 1000, easing: 'linear' }))
  if (done) run.anims[0].onfinish = done
  runs.set(el, run)
}
