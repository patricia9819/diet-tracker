export type Sex = 'female' | 'male'
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'
export type DietType = 'omnivore' | 'lacto-ovo' | 'lacto' | 'ovo' | 'vegan'

export const DIETS: { key: DietType; label: string; desc: string }[] = [
  { key: 'lacto-ovo', label: '奶蛋素（蛋奶素）', desc: '不吃肉、魚、海鮮等動物；可吃蛋和奶製品' },
  { key: 'lacto', label: '奶素', desc: '不吃肉類、海鮮和蛋；可吃奶製品' },
  { key: 'ovo', label: '蛋素', desc: '不吃肉類、海鮮和奶；可吃蛋' },
  { key: 'vegan', label: '全素／純素', desc: '不吃任何動物性食物，包含蛋、奶' },
  { key: 'omnivore', label: '葷食', desc: '沒有飲食限制' }
]

/** 區間減重計劃：從 start 的 startKg 線性減到 end 的 goalKg */
export interface WeightPlan { start: string; end: string; startKg: number; goalKg: number }

export interface Profile {
  sex: Sex
  birthYear: number
  heightCm: number
  activity: number // TDEE 活動係數
  goalWeight: number
  weeklyLossKg: number
  diet?: DietType
  fiveSpices?: boolean // 是否吃五辛（蔥、蒜、韭、薤／蕎、興渠）
  exerciseAddBack?: number // 運動消耗加回額度的比例 0–1
  nickname?: string
  stepGoal?: number
  waterGoal?: number
  plan?: WeightPlan
  reminders?: { weight: boolean; meals: boolean; water: boolean }
  cups?: number[] // 常用杯子容量（ml），最多 3 個
  cupsV?: number // 杯子設定版本（2：已補上 650 ml；3：已拿掉 1100 ml）
}

export interface WeightEntry {
  date: string // YYYY-MM-DD
  kg: number
  bodyFat?: number
  waist?: number // 腰圍 cm（手動填）
  // 體脂計的其他數據（截圖匯入）
  muscle?: number       // 肌肉量 kg
  muscleScore?: number  // 肌肉量判定指數
  visceral?: number     // 內臟脂肪等級
  bone?: number         // 推定骨量 kg
  water?: number        // 體水分率 %
  bmr?: number          // 基礎代謝量 kcal
  bodyAge?: number      // 體內年齡
  time?: string         // 量測時間 HH:MM
}

export const BODY_FIELDS: { k: 'kg' | 'bodyFat' | 'muscle' | 'muscleScore' | 'visceral' | 'bone' | 'water' | 'bmr' | 'bodyAge' | 'waist'; label: string; unit: string; good: 'down' | 'up' | 'none' }[] = [
  { k: 'kg', label: '體重', unit: 'kg', good: 'down' },
  { k: 'bodyFat', label: '體脂肪率', unit: '%', good: 'down' },
  { k: 'muscle', label: '肌肉量', unit: 'kg', good: 'up' },
  { k: 'muscleScore', label: '肌肉量判定指數', unit: '', good: 'up' },
  { k: 'visceral', label: '內臟脂肪等級', unit: '', good: 'down' },
  { k: 'bone', label: '推定骨量', unit: 'kg', good: 'none' },
  { k: 'water', label: '體水分率', unit: '%', good: 'up' },
  { k: 'bmr', label: '基礎代謝量', unit: 'kcal', good: 'up' },
  { k: 'bodyAge', label: '體內年齡', unit: '歲', good: 'down' },
  { k: 'waist', label: '腰圍', unit: 'cm', good: 'down' }
]

export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface FoodItem extends Nutrients {
  id: string
  name: string
  unit: string // 一份的描述，例如「1 個 (約 250g)」
  custom?: boolean
  meat?: boolean // 含肉類／海鮮（素食模式會隱藏）
  five?: boolean // 常含五辛
  barcode?: string
}

export interface ExerciseEntry {
  id: string
  date: string
  name: string
  minutes: number
  kcal: number
}

export interface StepDay {
  steps: number
  km?: number
  source: 'screenshot' | 'manual' | 'garmin'
  asOf?: string // Garmin 當天累計到幾點（HH:MM），整天結束後不填
}

/** Garmin 每日健康數據（athletedata 連接器同步） */
export interface GarminDay {
  bb?: { hi?: number; lo?: number; now?: number; chg?: number; drn?: number; wake?: number } // 身體能量指標
  stress?: number // 平均壓力 0–100
  stressMax?: number
  stressDur?: { rest?: number; low?: number; med?: number; high?: number } // 分鐘
  im?: number // 熱血時間（分鐘，Garmin 算法：中強度 + 2 × 高強度）
  imMod?: number
  imVig?: number
  hr?: { rest?: number; avg?: number; max?: number; min?: number }
  kcal?: { active?: number; bmr?: number } // 活動消耗、基礎代謝
  sleep?: { score?: number; q?: string; min?: number; deep?: number; light?: number; rem?: number; awake?: number } // 分鐘；日期是起床那天
}

export interface AdviceTip {
  icon: string
  text: string
}

export interface Advice {
  date: string
  text: string // 完整建議（Markdown）
  title?: string
  summary?: string
  tips?: AdviceTip[]
  /** 整體建議：飲食、體態、活動各自的評語 */
  areas?: Partial<Record<'diet' | 'body' | 'move', AdviceArea>>
  /** 數據之間的關聯：A 影響 B，根據與做法 */
  links?: { from: string; to: string; finding: string; action: string }[]
  /** 依重要性排序的調整重點 */
  priorities?: { title: string; why: string; target: string }[]
  /** 接下來兩週的計畫 */
  plan?: { when: string; items: string[] }[]
}

export interface AdviceArea {
  grade: 'good' | 'ok' | 'attention'
  headline: string
  good: string[]
  improve: string[]
}

export interface LogEntry extends Nutrients {
  id: string
  date: string
  meal: Meal
  foodId?: string
  name: string
  unit: string
  servings: number // 下面的營養素是「每份」的數值
}

export interface AppData {
  version: 1
  profile: Profile | null
  weights: WeightEntry[]
  logs: LogEntry[]
  customFoods: FoodItem[]
  water: Record<string, number> // date -> ml
  exercises: ExerciseEntry[]
  advice: Advice[]
  steps: Record<string, StepDay> // date -> 步數
  waterLog?: Record<string, [number, number][]> // date -> [當天第幾分鐘, ml]，畫喝水時間軸用
  garmin?: Record<string, GarminDay> // date -> Garmin 健康數據
  garden?: Record<string, string> // date -> 當天抽到的花（flowers/manifest.json 的 id）
  greenhouse?: Record<string, { f: string; d: string }> // 花房的盆栽編號 -> 種了哪種花、哪天種的
  photos: Record<string, Partial<Record<Meal, string | string[]>>> // date -> 每餐的照片縮圖（data URL）
}

export const MEALS: { key: Meal; label: string }[] = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '點心' }
]

/** 某一餐的所有照片（舊資料只有一張字串） */
export const mealPhotos = (d: AppData, date: string, meal: Meal): string[] => {
  const v = d.photos?.[date]?.[meal]
  return !v ? [] : Array.isArray(v) ? v : [v]
}
