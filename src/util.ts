import { assess } from './health'
import type { LogEntry, Nutrients, Profile, WeightEntry } from './types'

export const pad = (n: number) => String(n).padStart(2, '0')
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export const parseISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (s: string, n: number) => {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}
export const fmtDate = (s: string) => {
  const d = parseISO(s)
  const w = '日一二三四五六'[d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）`
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
export const r1 = (n: number) => Math.round(n * 10) / 10

export const ACTIVITY_LEVELS = [
  { v: 1.2, label: '久坐（幾乎不運動）' },
  { v: 1.375, label: '輕度（每週運動 1–3 天）' },
  { v: 1.55, label: '中度（每週運動 3–5 天）' },
  { v: 1.725, label: '高度（每週運動 6–7 天）' },
  { v: 1.9, label: '非常高（勞力工作或一天兩練）' }
]

/** Mifflin-St Jeor 基礎代謝率 */
export function bmr(p: Profile, kg: number) {
  const age = new Date().getFullYear() - p.birthYear
  return 10 * kg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161)
}

export function bmi(p: Profile, kg: number) {
  const m = p.heightCm / 100
  return kg / (m * m)
}

export function bmiLabel(v: number) {
  // 台灣衛福部標準
  if (v < 18.5) return '過輕'
  if (v < 24) return '正常'
  if (v < 27) return '過重'
  return '肥胖'
}

export interface Targets extends Nutrients {
  bmr: number
  tdee: number
  floored: boolean
  /** 依身體狀況評估調整後的策略說明 */
  plan?: { name: string; why: string[] }
}

/**
 * 每日目標。有體脂紀錄時，依身體狀況評估調整：
 * - 基礎代謝改用 Katch-McArdle（370 + 21.6 × 去脂體重），比只看體重準。
 * - 隱性肥胖／體脂偏高：溫和赤字（最多每日消耗的 15%），蛋白質 1.6 g/kg 保住肌肉。
 * - 過重、肥胖：赤字最多 25%，蛋白質以 BMI 24 的體重計算。
 * - 體重過輕：不設赤字。
 * - 熱量不低於基礎代謝與安全下限（女 1200、男 1500）。
 */
export function targets(p: Profile, kg: number, ws?: WeightEntry[]): Targets {
  const a = ws?.length ? assess(p, ws) : null
  const fatC = a?.checks.find((c) => c.key === 'fat')
  const ffmiC = a?.checks.find((c) => c.key === 'ffmi')
  const m = p.heightCm / 100
  const bmiV = kg / (m * m)
  const lbm = fatC ? kg * (1 - fatC.v / 100) : 0
  const b = fatC ? 370 + 21.6 * lbm : bmr(p, kg)
  const tdee = b * p.activity
  const atGoal = kg <= p.goalWeight
  let deficit = atGoal ? 0 : (p.weeklyLossKg * 7700) / 7
  let perKg = 1.2
  let protKg = kg
  const why: string[] = []
  let name = ''
  if (fatC) why.push(`基礎代謝用去脂體重 ${r1(lbm)} kg 計算（Katch-McArdle 公式）`)

  if (a) {
    const fatHigh = fatC && (fatC.level === 'high' || fatC.level === 'over')
    if (bmiV < 18.5) {
      name = '體重過輕：不減重，吃足熱量'
      deficit = 0; perKg = fatHigh ? 1.4 : 1.2
      why.push('BMI 低於 18.5，不設熱量赤字')
    } else if (bmiV < 24 && fatHigh) {
      name = '減脂增肌（體態重組）'
      const cap = tdee * 0.15
      if (deficit > cap) why.push(`體重已在健康範圍，熱量赤字限制在每日消耗的 15%（約 ${Math.round(cap)} 大卡），避免流失肌肉`)
      deficit = Math.min(deficit, cap); perKg = 1.6
      why.push('蛋白質提高到每公斤體重 1.6 g，搭配肌力訓練保住、增加肌肉')
    } else if (bmiV < 24) {
      name = '維持健康體重'
      const cap = tdee * 0.2
      deficit = Math.min(deficit, cap); perKg = 1.2
    } else {
      name = bmiV < 27 ? '穩定減重（過重）' : '穩定減重（肥胖）'
      const cap = tdee * 0.25
      if (deficit > cap) why.push('熱量赤字限制在每日消耗的 25% 以內')
      deficit = Math.min(deficit, cap); perKg = 1.4
      if (bmiV >= 27) { protKg = 24 * m * m; why.push(`蛋白質以 BMI 24 的體重 ${r1(protKg)} kg 計算，每公斤 1.4 g`) }
      else why.push('蛋白質每公斤體重 1.4 g，減重時保住肌肉')
    }
    if (ffmiC?.level === 'low') {
      perKg = Math.max(perKg, 1.6)
      deficit = Math.min(deficit, tdee * 0.15)
      why.push('去脂體重偏少：蛋白質至少每公斤 1.6 g、赤字不超過 15%')
    }
  }

  const floor = Math.max(p.sex === 'male' ? 1500 : 1200, a ? b : 0)
  let kcal = tdee - deficit
  let floored = false
  if (kcal < floor) {
    kcal = Math.min(floor, tdee)
    floored = true
    if (a) why.push('熱量不低於基礎代謝，避免代謝下降與肌肉流失')
  }
  kcal = Math.round(kcal / 10) * 10
  const protein = Math.round(protKg * (a ? perKg : 1.6))
  const fat = Math.round((kcal * 0.25) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const real = Math.round(((tdee - kcal) * 7) / 7700 * 100) / 100
  if (a && !atGoal && real > 0 && real < p.weeklyLossKg) why.push(`預估每週約減 ${real} kg（比設定的 ${p.weeklyLossKg} kg 慢，但減掉的會以脂肪為主）`)
  return { bmr: Math.round(b), tdee: Math.round(tdee), kcal, protein, carbs, fat, floored, plan: a ? { name, why } : undefined }
}

export function sumLogs(logs: LogEntry[]): Nutrients {
  return logs.reduce(
    (a, l) => ({
      kcal: a.kcal + l.kcal * l.servings,
      protein: a.protein + l.protein * l.servings,
      carbs: a.carbs + l.carbs * l.servings,
      fat: a.fat + l.fat * l.servings
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  )
}

export const sortedWeights = (w: WeightEntry[]) => [...w].sort((a, b) => a.date.localeCompare(b.date))

/** 7 日移動平均（以日期計，不足 7 筆就用現有的） */
export function withMovingAvg(ws: WeightEntry[]) {
  const s = sortedWeights(ws)
  return s.map((e) => {
    const from = addDays(e.date, -6)
    const win = s.filter((x) => x.date >= from && x.date <= e.date)
    const avg = win.reduce((a, x) => a + x.kg, 0) / win.length
    return { ...e, avg: r1(avg) }
  })
}
