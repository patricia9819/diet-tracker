import layout from '../public/garden/spots.json'
import type { AppData } from './types'
import { dayFlower, flowerOf, stageOf } from './garden'
import { POTS, potOf, wallOf } from './greenhouse'
import { rng } from './daylight'
import { todayISO } from './util'

/*
 * 每天的花種在哪裡。位置編號會存進資料（spots：日期 → 位置），不能改：
 *   g0–g42 花圃、w0–w1 噴水池水面（白睡蓮只種這裡）、其他是花房盆栽的編號（greenhouse.ts）。
 * 'v' 是藤蔓：紫藤和玫瑰開花隔天爬上去，不佔花圃的位置，所以不用存。
 */

/** 從這天起，花房的空盆和花圃的空位一起隨機抽；更早的花都種在花圃，位置不變 */
export const RANDOM_FROM = '2026-12-25'

export type Spot = { x: number; y: number; s: number; pool?: boolean }
const SPOTS: Record<string, Spot> = Object.fromEntries([
  ...(layout.spots as Spot[]).map((p, i) => [`g${i}`, p]),
  ...(layout.pool as Spot[]).map((p, i) => [`w${i}`, { ...p, pool: true }]),
])
const BEDS = layout.spots.map((_, i) => `g${i}`)
const POOL = layout.pool.map((_, i) => `w${i}`)
const POOL_FLOWER = 'f78'
/** 開花後會長到溫室藤蔓上的花：紫藤花 f05、玫瑰 f04、白玫瑰 f21 */
const VINE_FLOWERS = new Set(['f05', 'f04', 'f21'])

/** 花園主圖上的位置（花房的盆栽和藤蔓沒有） */
export const spotOf = (place?: string): Spot | undefined => (place ? SPOTS[place] : undefined)

/** 抽一個位置（dice 是 0–1 的亂數）。都滿了就由最早的那一叢讓出來（比它更早的花不搶） */
function draw(day: string, id: string, held: Map<string, string>, dice: number): string | undefined {
  const lily = id === POOL_FLOWER
  const free = (lily ? POOL : day < RANDOM_FROM ? BEDS : [...BEDS, ...POTS.map((p) => p.id)]).filter((s) => !held.has(s))
  if (free.length) return free[lily || day < RANDOM_FROM ? 0 : Math.floor(dice * free.length)]
  const [spot, date] = [...held].filter(([s]) => POOL.includes(s) === lily).reduce((a, b) => (b[1] < a[1] ? b : a))
  return date < day ? spot : undefined
}

/** 現在看得到的每一叢花種在哪裡（日期 → 位置）：開過花的日子，加上今天正在長的那一株 */
export function places(d: AppData, today = todayISO()): Map<string, string> {
  const goal = d.profile?.waterGoal ?? 2000
  const at = new Map<string, string>(), held = new Map<string, string>()   // 日期 → 位置、位置 → 日期
  const put = (day: string, spot: string) => {
    const before = held.get(spot)
    if (before) at.delete(before)
    held.set(spot, day); at.set(day, spot)
    return before
  }
  const climbs = (day: string) => day < today && VINE_FLOWERS.has(dayFlower(d, day)!)
  const late: string[] = []   // 還沒記下位置，或位置被後來的花用掉的
  for (const day of Object.keys(d.water).sort()) {
    const stage = stageOf(d.water[day], goal), s = d.spots?.[day]
    if (day > today || stage < (day === today ? 0 : 4) || !flowerOf(dayFlower(d, day))) continue
    if (s && (potOf(s) || (spotOf(s) && !climbs(day)))) { const before = put(day, s); if (before) late.push(before) }
    else late.push(day)
  }
  const rest = late.filter((day) => !climbs(day) || !at.set(day, 'v')).sort()
  // 花圃放不下的舊花，留最近的
  const old = rest.filter((x) => x < RANDOM_FROM).slice(-BEDS.length)
  for (const day of [...old, ...rest.filter((x) => x >= RANDOM_FROM)]) {
    const s = draw(day, dayFlower(d, day)!, held, rng('spot' + day)())   // 沒有存到位置的日子，用日期固定抽同一處
    if (s) put(day, s)
  }
  return at
}

/** 喝水時記下位置：這天的花還沒有位置就抽一個，其他的花照現在的位置固定下來，之後補記舊的喝水量也不會移位 */
export function settle(d: AppData, date: string, id: string, dice: number): Record<string, string> {
  const water = { ...d.water }
  delete water[date]
  const at = places({ ...d, water }), held = new Map([...at].filter(([, s]) => s !== 'v').map(([day, s]) => [s, day]))
  const mine = d.spots?.[date]
  const spot = mine && !held.has(mine) ? mine : draw(date, id, held, dice)
  return { ...d.spots, ...Object.fromEntries([...held].map(([s, day]) => [day, s])), ...(spot ? { [date]: spot } : {}) }
}

/** 位置的名稱：「種在」後面接的文字 */
export function placeName(place: string): string {
  const pot = potOf(place)
  return pot ? `花房${wallOf(place)!.label}・${pot.name}` : place === 'v' ? '花房外的藤蔓' : spotOf(place)?.pool ? '花園的噴水池' : '花園的花圃'
}
