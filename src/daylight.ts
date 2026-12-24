// 花園與花房共用的光線：依現在幾點決定色調、燈光和星星

// 一天中的光線：[分鐘, 色調 r, g, b, 濃度, 燈光, 星星]
const KEYS: [number, number, number, number, number, number, number][] = [
  // 夜晚只把天空換成夜空，地面只稍微變暗、偏紫，保持溫暖明亮
  [0, 168, 156, 206, 0.24, 1, 1],
  [300, 168, 156, 206, 0.24, 1, 1],
  [360, 236, 186, 200, 0.22, 0.5, 0.35],
  [450, 255, 226, 196, 0.1, 0, 0],
  [720, 255, 255, 255, 0, 0, 0],
  [960, 255, 218, 170, 0.1, 0, 0],
  [1050, 248, 178, 128, 0.24, 0.25, 0.1],
  [1110, 196, 160, 196, 0.26, 0.85, 0.6],
  [1200, 168, 156, 206, 0.24, 1, 1],
  [1440, 168, 156, 206, 0.24, 1, 1]
]
export function lightAt(m: number) {
  const i = KEYS.findIndex((k) => k[0] > m)
  const a = KEYS[i - 1], b = KEYS[i]
  const t = (m - a[0]) / (b[0] - a[0])
  const mix = (k: number) => a[k] + (b[k] - a[k]) * t
  return { tint: `rgb(${mix(1) | 0} ${mix(2) | 0} ${mix(3) | 0})`, alpha: mix(4), lamps: mix(5), stars: mix(6) }
}
export const phaseName = (m: number) => (m < 300 ? '深夜' : m < 420 ? '清晨' : m < 660 ? '早上' : m < 810 ? '中午' : m < 1020 ? '午後' : m < 1110 ? '黃昏' : m < 1260 ? '晚上' : '深夜')
export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** 依文字產生固定的亂數，每次打開長得都一樣 */
export function rng(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296
}
