import type { Profile, WeightEntry } from './types'

/**
 * 身體狀況評估：依公開、具公信力的切點把最近一次紀錄分級。
 * 純本機計算，不需要呼叫 Claude。
 */
export type Level = 'low' | 'ok' | 'high' | 'over'
export const LEVEL_TEXT: Record<Level, string> = { low: '偏低', ok: '標準', high: '偏高', over: '過高' }

export interface Band { to: number; level: Level; name: string }
export interface Check {
  key: string
  label: string
  v: number
  unit: string
  level: Level
  tag: string // 分級名稱，如「健康體重」「肥胖」
  range: string // 標準範圍說明
  note?: string
  source: string
  min: number
  bands: Band[] // 由小到大，最後一段的 to 是刻度最大值
}

export interface Assessment {
  date: string
  verdict: string
  level: Level
  advice: string
  flags: string[]
  checks: Check[]
}

const pick = (v: number, bands: Band[]) => bands.find((b) => v < b.to) ?? bands[bands.length - 1]
const r1 = (n: number) => Math.round(n * 10) / 10

function make(key: string, label: string, v: number, unit: string, min: number, bands: Band[], range: string, source: string, note?: string): Check {
  const b = pick(v, bands)
  return { key, label, v, unit, level: b.level, tag: b.name, range, source, note, min, bands }
}

/** 體脂率參考值（國內衛教常用，依性別與 30 歲分界） */
function fatBands(sex: Profile['sex'], age: number): { bands: Band[]; range: string } {
  const [lo, hi, obese] = sex === 'female' ? (age >= 30 ? [20, 27, 30] : [17, 24, 30]) : (age >= 30 ? [17, 23, 25] : [14, 20, 25])
  return {
    bands: [
      { to: lo, level: 'low', name: '偏低' },
      { to: hi, level: 'ok', name: '標準' },
      { to: obese, level: 'high', name: '偏高' },
      { to: obese + 15, level: 'over', name: '肥胖' },
    ],
    range: `標準 ${lo}–${hi}%，${sex === 'female' ? '女性' : '男性'} ≥ ${obese}% 屬肥胖`,
  }
}

export function assess(p: Profile, ws: WeightEntry[]): Assessment | null {
  if (!ws.length) return null
  const sorted = [...ws].sort((a, b) => a.date.localeCompare(b.date))
  const last = sorted[sorted.length - 1]
  // 其他欄位若最近一次沒量，就用 30 天內最近一次有的值
  const recent = <K extends keyof WeightEntry>(k: K) => {
    for (let i = sorted.length - 1; i >= 0; i--) {
      const v = sorted[i][k]
      if (v != null) return new Date(last.date).getTime() - new Date(sorted[i].date).getTime() <= 30 * 864e5 ? (v as number) : undefined
    }
    return undefined
  }
  const female = p.sex === 'female'
  const age = new Date(last.date).getFullYear() - p.birthYear
  const m = p.heightCm / 100
  const checks: Check[] = []

  // 1. BMI：衛福部國民健康署成人體位標準
  const bmi = r1(last.kg / (m * m))
  const bmiC = make('bmi', 'BMI', bmi, '', 15, [
    { to: 18.5, level: 'low', name: '體重過輕' },
    { to: 24, level: 'ok', name: '健康體重' },
    { to: 27, level: 'high', name: '過重' },
    { to: 30, level: 'over', name: '輕度肥胖' },
    { to: 35, level: 'over', name: '中度肥胖' },
    { to: 40, level: 'over', name: '重度肥胖' },
  ], '健康體重 18.5–24，24–27 過重，≥ 27 肥胖', '衛福部國民健康署')
  checks.push(bmiC)

  // 2. 體脂率
  const fat = recent('bodyFat')
  let fatC: Check | undefined
  if (fat != null) {
    const fb = fatBands(p.sex, age)
    fatC = make('fat', '體脂率', fat, '%', fb.bands[0].to - 10, fb.bands, fb.range, '國內常用參考值（官方未訂正式切點）')
    checks.push(fatC)
  }

  // 3. 腰圍：國健署
  const waist = recent('waist')
  let waistC: Check | undefined
  if (waist != null) {
    const cut = female ? 80 : 90
    waistC = make('waist', '腰圍', waist, 'cm', cut - 25, [
      { to: cut, level: 'ok', name: '標準' },
      { to: cut + 25, level: 'over', name: '腰圍過大' },
    ], `${female ? '女性' : '男性'} < ${cut} cm；超過代表腹部肥胖`, '衛福部國民健康署')
    checks.push(waistC)
  }

  // 4. 內臟脂肪等級：體脂計判定（日系機種 1–9 標準）
  const visc = recent('visceral')
  let viscC: Check | undefined
  if (visc != null) {
    viscC = make('visceral', '內臟脂肪等級', visc, '', 1, [
      { to: 10, level: 'ok', name: '標準' },
      { to: 15, level: 'high', name: '偏高' },
      { to: 20, level: 'over', name: '過高' },
    ], '1–9 標準，10–14 偏高，≥ 15 過高', '體脂計廠商判定（Tanita／Omron）')
    checks.push(viscC)
  }

  // 5. 肌肉：去脂體重指數 FFMI（ESPEN 2015），附上體脂計自己的肌肉量判定
  let ffmiC: Check | undefined
  if (fat != null) {
    const ffmi = r1((last.kg * (1 - fat / 100)) / (m * m))
    const cut = female ? 15 : 17
    const score = recent('muscleScore')
    const scoreTxt = score != null ? `體脂計的肌肉量判定指數為 ${score > 0 ? '+' : ''}${score}（0 為標準，${score < 0 ? '低於' : score > 0 ? '高於' : '等於'}同身高標準）。` : ''
    ffmiC = make('ffmi', '去脂體重指數', ffmi, 'kg/m²', cut - 4, [
      { to: cut, level: 'low', name: '肌肉偏少' },
      { to: cut + 8, level: 'ok', name: '足夠' },
    ], `${female ? '女性' : '男性'} < ${cut} 代表去脂體重（肌肉、骨骼、水分）偏少`, '歐洲臨床營養學會 ESPEN',
      `去脂體重 = 體重 ×（1 − 體脂率）÷ 身高²。${scoreTxt}`)
    checks.push(ffmiC)
  }

  // 6. 體水分率：Tanita
  const water = recent('water')
  if (water != null) {
    const [lo, hi] = female ? [45, 60] : [50, 65]
    checks.push(make('water', '體水分率', water, '%', lo - 10, [
      { to: lo, level: 'low', name: '偏低' },
      { to: hi, level: 'ok', name: '標準' },
      { to: hi + 10, level: 'high', name: '偏高' },
    ], `${female ? '女性' : '男性'} ${lo}–${hi}%`, '體脂計廠商參考（Tanita）', '喝水、流汗、量測時間都會影響這個數字。'))
  }

  // 7. 體內年齡：和實際年齡比較
  const bodyAge = recent('bodyAge')
  if (bodyAge != null) {
    const d = bodyAge - age
    checks.push(make('bodyAge', '體內年齡', bodyAge, '歲', age - 15, [
      { to: age + 0.5, level: 'ok', name: d < 0 ? `比實際年輕 ${-d} 歲` : '與實際年齡相同' },
      { to: age + 15, level: 'high', name: `比實際大 ${d} 歲` },
    ], `實際年齡 ${age} 歲；體內年齡 ≤ 實際年齡較理想`, '體脂計廠商計算'))
  }

  // 綜合判斷：BMI × 體脂率
  const fl = fatC?.level
  let verdict: string, level: Level, advice: string
  if (bmi < 18.5) {
    if (fl === 'high' || fl === 'over') {
      verdict = '體重過輕，但體脂偏高'; level = 'high'
      advice = '不建議再減重。重點是增加肌肉：每餐都要有蛋白質（蛋、豆腐、豆漿、乳品），搭配肌力訓練。'
    } else {
      verdict = '體重過輕'; level = 'low'
      advice = '目前不需要再減重，建議把熱量吃足，並補充蛋白質；若體重持續下降請諮詢醫師或營養師。'
    }
  } else if (bmi < 24) {
    if (fl === 'over') {
      verdict = '隱性肥胖：體重正常，但體脂過高'; level = 'over'
      advice = '體重不必大幅下降，重點是「減脂、增肌」：每餐吃足蛋白質，每週 2–3 次肌力訓練（深蹲、彈力帶都可以），避免只靠少吃減重而流失肌肉。'
    } else if (fl === 'high') {
      verdict = '體重正常，體脂略高'; level = 'high'
      advice = '維持目前體重，把重點放在增加肌肉、減少精緻澱粉與甜點，體脂就會慢慢回到標準。'
    } else {
      verdict = fl ? '健康：體重與體脂都在標準內' : '健康體重'; level = 'ok'
      advice = '保持目前的飲食與活動習慣就好。'
    }
  } else if (bmi < 27) {
    if (fl === 'ok' || fl === 'low') {
      verdict = '過重，但體脂在標準內（肌肉較多）'; level = 'high'
      advice = '體重偏重主要不是脂肪，可維持肌力訓練，不必刻意大量減重。'
    } else {
      verdict = '過重'; level = 'high'
      advice = '建議每週減 0.5 公斤左右：控制份量、少油炸與含糖飲料，每天多走路。'
    }
  } else {
    if (fl === 'ok' || fl === 'low') {
      verdict = 'BMI 屬肥胖範圍，但體脂在標準內'; level = 'high'
      advice = '可能是肌肉量多；建議搭配腰圍一起追蹤。'
    } else {
      verdict = bmiC.tag; level = 'over'
      advice = '建議以每週減 0.5–1 公斤為目標，並諮詢醫師或營養師，一起檢查血壓、血糖與血脂。'
    }
  }

  const flags: string[] = []
  if (waistC?.level === 'over') flags.push(`腰圍 ${waist} cm 超過國健署標準，屬腹部肥胖`)
  if (viscC && viscC.level !== 'ok') flags.push(`內臟脂肪等級 ${visc} ${viscC.tag}`)
  if (ffmiC?.level === 'low') flags.push('去脂體重偏少，減重時要特別注意保留肌肉')
  if (level === 'ok' && flags.length) level = 'high'

  return { date: last.date, verdict, level, advice, flags, checks }
}

/** 給 AI 建議用的一段文字 */
export function assessmentText(a: Assessment | null) {
  if (!a) return ''
  return [`身體狀況評估（${a.date}）：${a.verdict}`, ...a.checks.map((c) => `- ${c.label} ${c.v}${c.unit}：${c.tag}（${c.range}）`), ...a.flags.map((f) => `- 注意：${f}`)].join('\n')
}
