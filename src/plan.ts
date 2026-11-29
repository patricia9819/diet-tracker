import type { WeightEntry, WeightPlan } from './types'

const DAY = 864e5
const t = (iso: string) => new Date(iso + 'T00:00:00').getTime()
/** 兩個日期相差幾天 */
export const daysBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY)
const r2 = (n: number) => Math.round(n * 100) / 100

/** 計劃中某一天應該到的體重（線性） */
export function planKg(p: WeightPlan, date: string) {
  const total = Math.max(1, daysBetween(p.start, p.end))
  const d = Math.min(total, Math.max(0, daysBetween(p.start, date)))
  return r2(p.startKg - ((p.startKg - p.goalKg) * d) / total)
}

/** 達成率：跟目標體重比，已經減掉的佔總共要減的百分之幾（開始 0%、到目標 100%） */
export function goalRate(p: WeightPlan, kg: number) {
  const total = p.startKg - p.goalKg
  if (total <= 0) return null
  return Math.max(0, Math.round(((p.startKg - kg) / total) * 100))
}

/** 進度顏色：比計劃當天該到的體重輕或一樣＝綠，重 0.3 kg 以內＝黃，更重＝紅 */
export const paceLevel = (diff: number) => (diff <= 0.05 ? 'lv-ok' : diff <= 0.3 ? 'lv-high' : 'lv-over')

export interface PlanRow { date: string; kg: number; plan: number; diff: number; rate: number | null }
export interface PlanStats {
  totalDays: number; dayN: number; leftDays: number; done: boolean; started: boolean
  dailyG: number // 原計劃每天要減幾公克
  needG: number // 依目前體重，接下來每天要減幾公克
  todayPlan: number; latest?: WeightEntry
  lost: number; toLose: number; overall: number // 整體完成度 0–1
  rate: number | null // 最新一次量測的達成率（跟目標體重比）
  diff: number // 最新一次量測比計劃當天的體重重多少（負數＝超前）
  rows: PlanRow[]
}

export function planStats(p: WeightPlan, ws: WeightEntry[], today: string): PlanStats {
  const totalDays = Math.max(1, daysBetween(p.start, p.end))
  const started = today >= p.start
  const dayN = Math.min(totalDays, Math.max(0, daysBetween(p.start, today))) + (started ? 1 : 0)
  const leftDays = Math.max(0, daysBetween(today, p.end))
  const inRange = ws.filter((w) => w.date >= p.start && w.date <= p.end).sort((a, b) => a.date.localeCompare(b.date))
  const latest = inRange[inRange.length - 1]
  const cur = latest?.kg ?? p.startKg
  const toLose = Math.max(0, p.startKg - p.goalKg)
  const lost = r2(p.startKg - cur)
  const rows = inRange.map((w) => {
    const plan = planKg(p, w.date)
    return { date: w.date, kg: w.kg, plan, diff: r2(w.kg - plan), rate: goalRate(p, w.kg) }
  }).reverse()
  return {
    totalDays, dayN, leftDays, started, done: today > p.end,
    dailyG: Math.round((toLose / totalDays) * 1000),
    needG: leftDays > 0 ? Math.max(0, Math.round(((cur - p.goalKg) / leftDays) * 1000)) : 0,
    todayPlan: planKg(p, today), latest,
    lost, toLose: r2(toLose), overall: toLose > 0 ? Math.max(0, Math.min(1, lost / toLose)) : 0,
    rate: latest ? goalRate(p, latest.kg) : null,
    diff: latest ? r2(latest.kg - planKg(p, latest.date)) : 0,
    rows,
  }
}

