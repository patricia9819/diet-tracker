import manifest from '../public/flowers/manifest.json'
import type { AppData } from './types'
import { addDays, todayISO } from './util'

type Atlas = { w: number; h: number; r: Record<string, number[]> }
export interface Flower { id: string; name: string; words: string; group: number; sizes: [number, number][]; gsizes?: [number, number][]; pivot?: number[]; seed?: number; front?: number[]; pond?: boolean; c4?: [number, number, number, number]; atlas: Atlas; gatlas: Atlas }
export const FLOWERS = manifest.flowers as unknown as Flower[]
export const GROUPS = manifest.groups as string[]
export const STAGES = ['種子', '花苗', '成長 50%', '成長 75%', '成花']
const byId = new Map(FLOWERS.map((f) => [f.id, f]))

/** 圖鑑依花色排列：紅、粉紅、橘、黃、白、綠、藍、紫（同色依加入順序） */
const COLOR_OF: Record<string, number> = {}
const COLORS: [number, string[]][] = [
  [0, ['f11', 'f19', 'f90', 'f97']], // 紅：彼岸花、山茶花
  [1, ['f01', 'f04', 'f09', 'f14', 'f18', 'f57', 'f58', 'f59', 'f60', 'f61', 'f62', 'f63', 'f64', 'f81', 'f82', 'f83', 'f84', 'f94', 'f95', 'f96', 'f101', 'f103']], // 粉紅
  [2, ['f06', 'f17', 'f87']], // 橘：虞美人、萱草花
  [3, ['f13', 'f15', 'f40', 'f41', 'f42', 'f43', 'f44', 'f45', 'f46', 'f47', 'f48', 'f91', 'f93', 'f100', 'f104']], // 黃
  [4, ['f03', 'f08', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f29', 'f75', 'f76', 'f77', 'f78', 'f79', 'f80', 'f86', 'f88']], // 白
  [5, ['f49', 'f50', 'f51', 'f52', 'f53', 'f54', 'f55', 'f56']], // 綠
  [6, ['f00', 'f10', 'f30', 'f31', 'f34', 'f35', 'f36', 'f37', 'f38', 'f39', 'f65', 'f66', 'f67', 'f68', 'f69', 'f70', 'f71', 'f72', 'f73', 'f74', 'f85', 'f89', 'f92', 'f102']], // 藍（繡球花偏藍）
  [7, ['f12', 'f32', 'f33', 'f02', 'f05', 'f07', 'f16', 'f98', 'f99']], // 紫（風鈴草、藍花鼠尾草偏紫）
]
for (const [c, ids] of COLORS) for (const id of ids) COLOR_OF[id] = c
export const DEX_ORDER = [...FLOWERS].sort((a, b) => (COLOR_OF[a.id] ?? 8) - (COLOR_OF[b.id] ?? 8) || +a.id.slice(1) - +b.id.slice(1))
export const flowerOf = (id: string | undefined) => (id ? byId.get(id) : undefined)
/** 圓形肖像圖 */
export const flowerSrc = (id: string, _p: 'p') => `flowers/${id}-p.webp`
/** 花的圖集檔：生長階段與土層在 fXX.webp，花圃用的在 fXX-g.webp */
export const atlasSrc = (id: string, garden = false) => `flowers/${id}${garden ? '-g' : ''}.webp`

/** 從圖集取出某個部位（'0'–'4' 生長階段、'0s'–'4s' 土層、'g2'–'g4' 花圃用），當作元素的背景 */
export function spriteStyle(f: Flower, part: string): { backgroundImage: string; backgroundSize: string; backgroundPosition: string; backgroundRepeat: 'no-repeat' } | undefined {
  const g = part.startsWith('g')
  const a = g ? f.gatlas : f.atlas
  const r = a.r[part]
  if (!r) return undefined
  const [x, y, w, h] = r
  return {
    backgroundImage: `url(${atlasSrc(f.id, g)})`,
    backgroundSize: `${(a.w / w) * 100}% ${(a.h / h) * 100}%`,
    backgroundPosition: `${a.w === w ? 0 : (x / (a.w - w)) * 100}% ${a.h === h ? 0 : (y / (a.h - h)) * 100}%`,
    backgroundRepeat: 'no-repeat',
  }
}

type LayerStyle = { backgroundImage: string; backgroundSize: string; backgroundPosition: string; backgroundRepeat: 'no-repeat' }
/** 把植物層和土層（睡蓮是水缸）疊成同一個背景，給月曆這種不需要搖曳的小圖用 */
export function stageStyle(f: Flower, stage: number): LayerStyle | undefined {
  const plant = spriteStyle(f, String(stage)), soil = spriteStyle(f, `${stage}s`)
  return stack(f, stage, plant, soil)
}
function stack(f: Flower, stage: number, plant?: LayerStyle, soil?: LayerStyle): LayerStyle | undefined {
  if (!plant || !soil) return plant
  const l = f.front?.includes(stage) ? [soil, plant] : [plant, soil] // 背景清單的第一張在最上面
  return {
    backgroundImage: l.map((x) => x.backgroundImage).join(', '),
    backgroundSize: l.map((x) => x.backgroundSize).join(', '),
    backgroundPosition: l.map((x) => x.backgroundPosition).join(', '),
    backgroundRepeat: 'no-repeat',
  }
}

/** 成花只取圖案實際範圍（去掉四周透明處），讓不同比例的花在小格子裡一樣大；睡蓮連水缸一起取 */
export function bloomCropStyle(f: Flower): (LayerStyle & { ratio: number }) | undefined {
  if (!f.c4 || !f.atlas.r['4']) return undefined
  const a = f.atlas, [cx, cy, w, h] = f.c4
  const crop = (part: string): LayerStyle | undefined => {
    const r = a.r[part]
    if (!r) return undefined
    const x = r[0] + cx, y = r[1] + cy
    return {
      backgroundImage: `url(${atlasSrc(f.id, false)})`,
      backgroundSize: `${(a.w / w) * 100}% ${(a.h / h) * 100}%`,
      backgroundPosition: `${a.w === w ? 0 : (x / (a.w - w)) * 100}% ${a.h === h ? 0 : (y / (a.h - h)) * 100}%`,
      backgroundRepeat: 'no-repeat',
    }
  }
  return { ...stack(f, 4, crop('4'), f.pond ? crop('4s') : undefined)!, ratio: w / h }
}

/** 喝水比例 → 生長階段：0 種子、1 花苗、2 成長 50%、3 成長 75%、4 成花；沒喝水是 -1（空土） */
export const stageOf = (water: number, goal: number) => {
  if (water <= 0) return -1
  const p = goal ? water / goal : 0
  return p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.75 ? 2 : p < 1 ? 3 : 4
}

const LEGACY = 40

/** 沒有抽花紀錄的舊日子，用日期固定對應一種花（只用來顯示） */
function hashFlower(date: string) {
  let h = 0
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return FLOWERS[h % LEGACY].id // 只用最早的 40 種，新增花種後舊日子的花不會變
}

/** 某天的花：有抽過就用抽到的；有喝水但沒抽過（功能上線前）就用固定對應 */
export function dayFlower(d: AppData, date: string) {
  return d.garden?.[date] ?? ((d.water[date] ?? 0) > 0 ? hashFlower(date) : undefined)
}

/** 已收集（開過花）的花：id → 第一次開花的日期與次數 */
export function collection(d: AppData) {
  const goal = d.profile?.waterGoal ?? 2000
  const out = new Map<string, { first: string; count: number }>()
  for (const date of Object.keys(d.water).sort()) {
    if (stageOf(d.water[date], goal) < 4) continue
    const id = dayFlower(d, date)
    if (!id) continue
    const c = out.get(id)
    out.set(id, c ? { first: c.first, count: c.count + 1 } : { first: date, count: 1 })
  }
  return out
}

/** 抽一種花：優先抽還沒收集的，全部收集後隨機（避開昨天那種） */
export function pickFlower(d: AppData, date: string) {
  const got = collection(d)
  const yesterday = dayFlower(d, addDays(date, -1))
  let pool = FLOWERS.filter((f) => !got.has(f.id) && f.id !== yesterday)
  if (!pool.length) pool = FLOWERS.filter((f) => f.id !== yesterday)
  return pool[Math.floor(Math.random() * pool.length)].id
}

/** 今日任務：三餐、體重、喝水 */
export function dayTasks(d: AppData, date = todayISO()) {
  const goal = d.profile?.waterGoal ?? 2000
  const has = (m: string) => d.logs.some((l) => l.date === date && l.meal === m)
  const tasks = [
    { key: 'breakfast', label: '早餐', done: has('breakfast') },
    { key: 'lunch', label: '午餐', done: has('lunch') },
    { key: 'dinner', label: '晚餐', done: has('dinner') },
    { key: 'weight', label: '體重', done: d.weights.some((w) => w.date === date) },
    { key: 'water', label: '喝水', done: (d.water[date] ?? 0) >= goal }
  ]
  return { tasks, done: tasks.every((t) => t.done) }
}
