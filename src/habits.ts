import type { AppData } from './types'
import { addDays, sortedWeights, sumLogs, targets, todayISO } from './util'

/** 連續記錄飲食的天數（今天還沒記也不算中斷） */
export function streak(d: AppData) {
  const days = new Set(d.logs.map((l) => l.date))
  let day = todayISO()
  if (!days.has(day)) day = addDays(day, -1)
  let n = 0
  while (days.has(day)) {
    n++
    day = addDays(day, -1)
  }
  return n
}

function longestStreak(d: AppData) {
  const days = [...new Set(d.logs.map((l) => l.date))].sort()
  let best = 0, cur = 0, prev = ''
  for (const x of days) {
    cur = prev && addDays(prev, 1) === x ? cur + 1 : 1
    best = Math.max(best, cur)
    prev = x
  }
  return best
}

export interface Badge {
  icon: string
  img: number // public/badges 的圖：b＝達成彩色、g＝未達成無色
  name: string
  desc: string
  got: boolean
  progress?: string
}

export function badges(d: AppData): Badge[] {
  const p = d.profile!
  const ws = sortedWeights(d.weights)
  const first = ws[0]?.kg
  const last = ws[ws.length - 1]?.kg
  const lost = first && last ? first - last : 0
  const best = longestStreak(d)
  const days = [...new Set(d.logs.map((l) => l.date))]
  let proteinDays = 0, budgetDays = 0
  for (const day of days) {
    const tot = sumLogs(d.logs.filter((l) => l.date === day))
    const w = ws.filter((x) => x.date <= day).pop()?.kg ?? last ?? p.goalWeight
    const t = targets(p, w)
    const ex = d.exercises.filter((e) => e.date === day).reduce((a, e) => a + e.kcal, 0) * (p.exerciseAddBack ?? 0.5)
    if (tot.protein >= t.protein * 0.9) proteinDays++
    if (tot.kcal >= (t.kcal + ex) * 0.8 && tot.kcal <= t.kcal + ex) budgetDays++
  }
  const waterGoal = p.waterGoal ?? 2000
  const waterDays = Object.values(d.water).filter((ml) => ml >= waterGoal).length
  const stepGoal = p.stepGoal ?? 8000
  const stepDays = Object.values(d.steps ?? {}).filter((x) => x.steps >= stepGoal).length
  const bestSteps = Math.max(0, ...Object.values(d.steps ?? {}).map((x) => x.steps))
  const exCount = d.exercises.length
  // 連續幾天喝水達 2,000 ml（最長紀錄）
  let waterRun = 0, cur = 0, prevD = ''
  for (const x of Object.keys(d.water).filter((k) => d.water[k] >= 2000).sort()) { cur = prevD && addDays(prevD, 1) === x ? cur + 1 : 1; waterRun = Math.max(waterRun, cur); prevD = x }
  const tenKDays = Object.values(d.steps ?? {}).filter((x) => x.steps >= 10000).length
  const prog = (cur: number, goal: number, unit = '') => `${Math.min(Math.floor(cur * 10) / 10, goal)}/${goal}${unit}`

  return [
    { img: 0, icon: 'sprout', name: '第一步', desc: '第一次記錄飲食', got: d.logs.length > 0 },
    { img: 1, icon: 'flame', name: '三天不間斷', desc: '連續記錄 3 天', got: best >= 3, progress: prog(best, 3, '天') },
    { img: 2, icon: 'calendar', name: '一週達人', desc: '連續記錄 7 天', got: best >= 7, progress: prog(best, 7, '天') },
    { img: 3, icon: 'leaf', name: '兩週堅持', desc: '連續記錄 14 天', got: best >= 14, progress: prog(best, 14, '天') },
    { img: 4, icon: 'medal', name: '習慣養成', desc: '連續記錄 30 天', got: best >= 30, progress: prog(best, 30, '天') },
    { img: 5, icon: 'crown', name: '百日傳奇', desc: '連續記錄 100 天', got: best >= 100, progress: prog(best, 100, '天') },
    { img: 6, icon: 'scale', name: '面對數字', desc: '記錄體重 7 次', got: ws.length >= 7, progress: prog(ws.length, 7, '次') },
    { img: 7, icon: 'trendDown', name: '減掉 1 公斤', desc: '比第一筆體重少 1 kg', got: lost >= 1, progress: prog(Math.max(0, lost), 1, 'kg') },
    { img: 8, icon: 'target', name: '減掉 3 公斤', desc: '比第一筆體重少 3 kg', got: lost >= 3, progress: prog(Math.max(0, lost), 3, 'kg') },
    { img: 9, icon: 'star', name: '減掉 5%', desc: '減去起始體重的 5%', got: !!first && lost >= first * 0.05, progress: first ? prog(Math.max(0, lost), Math.round(first * 0.05 * 10) / 10, 'kg') : undefined },
    { img: 10, icon: 'trophy', name: '達成目標', desc: '體重達到目標', got: !!last && last <= p.goalWeight },
    { img: 11, icon: 'egg', name: '蛋白質達標', desc: '5 天蛋白質達到目標', got: proteinDays >= 5, progress: prog(proteinDays, 5, '天') },
    { img: 12, icon: 'bowl', name: '控制得宜', desc: '7 天熱量剛好在目標內', got: budgetDays >= 7, progress: prog(budgetDays, 7, '天') },
    { img: 13, icon: 'drop', name: '水分充足', desc: `7 天喝水達 ${waterGoal} ml`, got: waterDays >= 7, progress: prog(waterDays, 7, '天') },
    { img: 14, icon: 'footprints', name: '萬步達人', desc: '一天走滿 10,000 步', got: bestSteps >= 10000, progress: prog(bestSteps, 10000, '步') },
    { img: 15, icon: 'walk', name: '散步習慣', desc: `7 天步數達 ${stepGoal.toLocaleString()} 步`, got: stepDays >= 7, progress: prog(stepDays, 7, '天') },
    { img: 16, icon: 'dumbbell', name: '動起來', desc: '第一次記錄運動', got: exCount >= 1 },
    { img: 17, icon: 'medal', name: '運動常客', desc: '記錄運動 10 次', got: exCount >= 10, progress: prog(exCount, 10, '次') },
    { img: 18, icon: 'calendar', name: '持之以恆', desc: '連續記錄 60 天', got: best >= 60, progress: prog(best, 60, '天') },
    { img: 19, icon: 'scale', name: '誠實紀錄', desc: '累計記錄體重 30 次', got: ws.length >= 30, progress: prog(ws.length, 30, '次') },
    { img: 20, icon: 'egg', name: '優質營養', desc: '蛋白質達標 15 天', got: proteinDays >= 15, progress: prog(proteinDays, 15, '天') },
    { img: 21, icon: 'drop', name: '水漾日常', desc: '連續 14 天飲水達 2,000 ml', got: waterRun >= 14, progress: prog(waterRun, 14, '天') },
    { img: 22, icon: 'footprints', name: '健走高手', desc: '累計 7 天達到 10,000 步', got: tenKDays >= 7, progress: prog(tenKDays, 7, '天') },
    { img: 23, icon: 'dumbbell', name: '運動職人', desc: '累計記錄運動 30 次', got: exCount >= 30, progress: prog(exCount, 30, '次') }
  ]
}

/** 個人頁上方四個代表徽章的數字 */
export function headline(d: AppData) {
  const p = d.profile!
  const stepGoal = p.stepGoal ?? 8000
  return [
    { img: 2, icon: 'calendar', name: '連續記錄', value: `${streak(d)} 天` },
    { img: 14, icon: 'footprints', name: '步數達標', value: `${Object.values(d.steps ?? {}).filter((x) => x.steps >= stepGoal).length} 天` },
    { img: 13, icon: 'drop', name: '飲水達標', value: `${Object.values(d.water).filter((ml) => ml >= (p.waterGoal ?? 2000)).length} 天` },
    { img: 0, icon: 'sprout', name: '成就徽章', value: `${badges(d).filter((b) => b.got).length} 個` }
  ]
}
