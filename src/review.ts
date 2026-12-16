import type { AppData, GarminDay } from './types'
import { MEALS } from './types'
import { assess, assessmentText } from './health'
import { dayActivity } from './activity'
import { addDays, r1, sortedWeights, sumLogs, targets, todayISO, withMovingAvg } from './util'

/**
 * 整體評估：把「飲食、體態、活動」三個分頁的紀錄整理成重點指標。
 * 純本機計算（不用 Claude），也拿來當 AI 整體建議的資料。
 */
export type Grade = 'good' | 'ok' | 'attention' | 'none'
export type Tone = 'good' | 'ok' | 'bad' | 'none'
export interface Metric { label: string; value: string; note?: string; tone: Tone; issue?: string }
export interface Area { key: 'diet' | 'body' | 'move'; title: string; icon: string; grade: Grade; verdict: string; metrics: Metric[] }

export const GRADE_TEXT: Record<Grade, string> = { good: '良好', ok: '尚可', attention: '需留意', none: '資料不足' }

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}m`
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(r1(n))}${unit}`
const days = (n: number, end = addDays(todayISO(), -1)) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)))
/** 依加總分數給等級：每個指標 good 2、ok 1、bad 0 */
function gradeOf(ms: Metric[]): Grade {
  const scored = ms.filter((m) => m.tone !== 'none')
  if (scored.length < 2) return 'none'
  const s = scored.reduce((a, m) => a + (m.tone === 'good' ? 2 : m.tone === 'ok' ? 1 : 0), 0) / (scored.length * 2)
  return s >= 0.7 ? 'good' : s >= 0.35 ? 'ok' : 'attention'
}

export function currentKg(d: AppData) {
  const ws = sortedWeights(d.weights)
  return ws.length ? ws[ws.length - 1].kg : d.profile!.goalWeight
}

function dietArea(d: AppData): Area {
  const p = d.profile!
  const t = targets(p, currentKg(d), d.weights)
  const span = days(14)
  const logged = span.filter((day) => d.logs.some((l) => l.date === day))
  const tots = logged.map((day) => sumLogs(d.logs.filter((l) => l.date === day)))
  const kcal = avg(tots.map((x) => x.kcal)), prot = avg(tots.map((x) => x.protein))
  const onTarget = tots.filter((x) => Math.abs(x.kcal - t.kcal) <= t.kcal * 0.15).length
  const goalW = p.waterGoal ?? 2000
  const water = span.map((day) => d.water[day] ?? 0)
  const waterDays = water.filter((w) => w >= goalW).length
  const ms: Metric[] = [
    { label: '記錄天數', value: `${logged.length} / 14 天`, note: '最近兩週', tone: logged.length >= 11 ? 'good' : logged.length >= 6 ? 'ok' : 'bad', issue: '記錄太少' },
    logged.length
      ? { label: '平均熱量', value: `${fmt(kcal)} 大卡`, note: `目標 ${fmt(t.kcal)}，${onTarget} 天在 ±15% 內`, tone: kcal > t.kcal * 1.15 ? 'bad' : kcal < t.kcal * 0.75 ? 'bad' : onTarget >= logged.length * 0.6 ? 'good' : 'ok', issue: kcal > t.kcal ? '熱量偏高' : '熱量偏低' }
      : { label: '平均熱量', value: '—', note: `目標 ${fmt(t.kcal)} 大卡`, tone: 'none' },
    logged.length
      ? { label: '平均蛋白質', value: `${Math.round(prot)} g`, note: `目標 ${t.protein} g（${Math.round((prot / t.protein) * 100)}%）`, tone: prot >= t.protein * 0.9 ? 'good' : prot >= t.protein * 0.7 ? 'ok' : 'bad', issue: '蛋白質不足' }
      : { label: '平均蛋白質', value: '—', note: `目標 ${t.protein} g`, tone: 'none' },
    { label: '平均喝水', value: `${fmt(avg(water))} ml`, note: `${waterDays} 天達到 ${fmt(goalW)} ml`, tone: avg(water) >= goalW * 0.9 ? 'good' : avg(water) >= goalW * 0.6 ? 'ok' : 'bad', issue: '喝水太少' }
  ]
  const grade = gradeOf(ms)
  const weak = ms.filter((m) => m.tone === 'bad').map((m) => m.issue ?? m.label)
  const verdict = !logged.length ? '最近兩週沒有飲食紀錄' : weak.length ? `要留意：${weak.join('、')}` : grade === 'good' ? '熱量、蛋白質和喝水都穩定' : '大致穩定，還有進步空間'
  return { key: 'diet', title: '飲食', icon: 'food', grade, verdict, metrics: ms }
}

function bodyArea(d: AppData): Area {
  const p = d.profile!
  const ws = withMovingAvg(d.weights)
  const a = assess(p, d.weights)
  const ms: Metric[] = []
  if (!ws.length) return { key: 'body', title: '體態', icon: 'body', grade: 'none', verdict: '還沒有體重紀錄', metrics: [] }
  const last = ws[ws.length - 1]
  const from = ws.find((w) => w.date >= addDays(last.date, -30)) ?? ws[0]
  const spanDays = (new Date(last.date).getTime() - new Date(from.date).getTime()) / 864e5
  const change = last.avg - from.avg
  const perWeek = spanDays >= 7 ? (change / spanDays) * 7 : NaN
  ms.push({ label: '目前體重', value: `${last.kg} kg`, note: `目標 ${p.goalWeight} kg，還差 ${r1(Math.max(0, last.kg - p.goalWeight))} kg`, tone: last.kg <= p.goalWeight ? 'good' : 'none' })
  if (isFinite(perWeek)) {
    const goal = p.weeklyLossKg
    ms.push({ label: '每週變化', value: signed(perWeek, ' kg'), note: `近 ${Math.round(spanDays)} 天平均，計畫每週 −${goal} kg`,
      tone: perWeek < -1 ? 'bad' : perWeek <= -goal * 0.6 ? 'good' : perWeek <= 0.05 ? 'ok' : last.kg <= p.goalWeight && perWeek < 0.2 ? 'good' : 'bad' })
  } else ms.push({ label: '每週變化', value: '—', note: '體重紀錄滿 7 天後計算', tone: 'none' })
  const comp = (k: 'bodyFat' | 'muscle', label: string, unit: string, goodDown: boolean) => {
    const xs = sortedWeights(d.weights).filter((w) => w[k] != null && w.date >= addDays(last.date, -30))
    if (!xs.length) return
    const a0 = xs[0][k]!, a1 = xs[xs.length - 1][k]!, diff = a1 - a0
    const better = goodDown ? diff < 0 : diff > 0
    ms.push({ label, value: `${a1}${unit}`, note: xs.length > 1 ? `30 天內 ${signed(diff, unit)}` : '只有一筆',
      tone: xs.length < 2 ? 'none' : Math.abs(diff) < (unit === '%' ? 0.3 : 0.2) ? 'ok' : better ? 'good' : 'bad' })
  }
  comp('bodyFat', '體脂肪率', '%', true)
  comp('muscle', '肌肉量', ' kg', false)
  if (a) ms.push({ label: '身體狀況', value: a.checks[0] ? `BMI ${a.checks[0].v}` : '—', note: a.verdict, tone: a.level === 'ok' ? 'good' : a.level === 'over' ? 'bad' : 'ok' })
  return { key: 'body', title: '體態', icon: 'body', grade: gradeOf(ms), verdict: a?.verdict ?? '體重紀錄中', metrics: ms }
}

function moveArea(d: AppData): Area {
  const p = d.profile!
  const span = days(7)
  const goal = p.stepGoal ?? 8000
  const steps = span.map((day) => d.steps?.[day]?.steps ?? 0)
  const stepDays = steps.filter((s) => s >= goal).length
  const ex = d.exercises.filter((e) => e.date >= addDays(todayISO(), -14) && e.date < todayISO())
  const g = span.map((day) => d.garmin?.[day]).filter((x): x is GarminDay => !!x)
  const im = g.reduce((a, x) => a + (x.im ?? 0), 0)
  const sleeps = g.map((x) => x.sleep).filter((s) => s?.min) as NonNullable<GarminDay['sleep']>[]
  const sleepMin = avg(sleeps.map((s) => s.min!)), sleepScore = avg(sleeps.filter((s) => s.score).map((s) => s.score!))
  const stress = avg(g.filter((x) => x.stress != null && x.stress >= 0).map((x) => x.stress!))
  const ms: Metric[] = [
    { label: '平均步數', value: `${fmt(avg(steps))} 步`, note: `近 7 天，${stepDays} 天達到 ${fmt(goal)}`, tone: avg(steps) >= goal ? 'good' : avg(steps) >= goal * 0.7 ? 'ok' : 'bad', issue: '步數不足' },
    g.length
      ? { label: '熱血時間', value: `${Math.round(im)} 分鐘`, note: '近 7 天，建議每週 150 分鐘', tone: im >= 150 ? 'good' : im >= 75 ? 'ok' : 'bad', issue: '熱血時間不足' }
      : { label: '運動紀錄', value: `${ex.length} 次`, note: `近 14 天共 ${ex.reduce((a, e) => a + e.minutes, 0)} 分鐘`, tone: ex.length >= 4 ? 'good' : ex.length >= 2 ? 'ok' : 'bad', issue: '運動太少' }
  ]
  if (sleeps.length) ms.push({ label: '平均睡眠', value: hm(sleepMin), note: sleepScore ? `睡眠分數平均 ${Math.round(sleepScore)}` : '近 7 晚', tone: sleepMin >= 420 && sleepMin <= 540 ? 'good' : sleepMin >= 360 ? 'ok' : 'bad', issue: sleepMin > 540 ? '睡太久' : '睡眠不足' })
  if (stress) ms.push({ label: '平均壓力', value: `${Math.round(stress)}`, note: '0–25 休息、26–50 低、51–75 中', tone: stress <= 30 ? 'good' : stress <= 50 ? 'ok' : 'bad', issue: '壓力偏高' })
  const grade = gradeOf(ms)
  const weak = ms.filter((m) => m.tone === 'bad').map((m) => m.issue ?? m.label)
  const verdict = weak.length ? `要留意：${weak.join('、')}` : grade === 'good' ? '活動量和恢復都不錯' : '活動量中等，可以再多動一點'
  return { key: 'move', title: '活動', icon: 'walk', grade, verdict, metrics: ms }
}

export function overview(d: AppData): Area[] {
  return [dietArea(d), bodyArea(d), moveArea(d)]
}

/** 給 Claude 的完整資料：三個分頁的所有紀錄 */
export function buildReport(d: AppData) {
  const p = d.profile!
  const kg = currentKg(d)
  const t = targets(p, kg, d.weights)
  const age = new Date().getFullYear() - p.birthYear
  const today = todayISO()
  const L: string[] = [
    `今天是 ${today}。`,
    '# 基本資料與目標',
    `${p.sex === 'female' ? '女' : '男'}，${age} 歲，身高 ${p.heightCm} cm，目前 ${kg} kg，目標 ${p.goalWeight} kg，希望每週減 ${p.weeklyLossKg} kg。`,
    `每日目標：${t.kcal} 大卡（基礎代謝 ${t.bmr}、每日消耗 ${t.tdee}），蛋白質 ${t.protein}g、碳水 ${t.carbs}g、脂肪 ${t.fat}g；喝水 ${p.waterGoal ?? 2000} ml；步數 ${p.stepGoal ?? 8000} 步。`,
    t.plan ? `目前策略：${t.plan.name}。${t.plan.why.join('；')}` : '',
    '',
    '# App 自動計算的重點指標',
    ...overview(d).flatMap((a) => [`## ${a.title}：${GRADE_TEXT[a.grade]}（${a.verdict}）`, ...a.metrics.map((m) => `- ${m.label}：${m.value}${m.note ? `（${m.note}）` : ''}`)]),
    '',
    '# 體態：體重與體組成（最近 45 天）'
  ]
  const ws = sortedWeights(d.weights).filter((w) => w.date >= addDays(today, -45))
  for (const w of ws) {
    const extra = [w.bodyFat != null && `體脂 ${w.bodyFat}%`, w.muscle != null && `肌肉 ${w.muscle} kg`, w.visceral != null && `內臟脂肪 ${w.visceral}`, w.water != null && `體水分 ${w.water}%`,
      w.bmr != null && `基代 ${w.bmr}`, w.bodyAge != null && `體內年齡 ${w.bodyAge}`, w.waist != null && `腰圍 ${w.waist} cm`].filter(Boolean)
    L.push(`${w.date}: ${w.kg} kg${extra.length ? `，${extra.join('、')}` : ''}`)
  }
  if (!ws.length) L.push('沒有紀錄')
  L.push('', assessmentText(assess(p, d.weights)) || '', '', '# 飲食與活動（最近 14 天，越下面越新）')
  for (let i = 13; i >= 0; i--) {
    const day = addDays(today, -i)
    const logs = d.logs.filter((l) => l.date === day)
    const tot = sumLogs(logs)
    L.push(`## ${day}${i === 0 ? '（今天，還沒過完）' : ''}`)
    if (!logs.length) L.push('飲食：沒有記錄')
    else {
      L.push(`飲食總計 ${Math.round(tot.kcal)} 大卡，蛋白質 ${Math.round(tot.protein)}g、碳水 ${Math.round(tot.carbs)}g、脂肪 ${Math.round(tot.fat)}g`)
      for (const m of MEALS) {
        const items = logs.filter((l) => l.meal === m.key)
        if (items.length) L.push(`${m.label}：${items.map((l) => `${l.name}${l.servings !== 1 ? `×${r1(l.servings)}` : ''}(${Math.round(l.kcal * l.servings)})`).join('、')}`)
      }
    }
    const act = [`喝水 ${d.water[day] ?? 0} ml`]
    const st = d.steps?.[day]?.steps
    if (st) act.push(`走路 ${st} 步（約 ${dayActivity(d, day, kg).walk} 大卡）`)
    const ex = d.exercises.filter((e) => e.date === day)
    if (ex.length) act.push(`運動：${ex.map((e) => `${e.name} ${e.minutes} 分鐘 ${e.kcal} 大卡`).join('、')}`)
    const g = d.garmin?.[day]
    if (g) {
      if (g.sleep?.min) act.push(`睡眠 ${hm(g.sleep.min)}（深 ${g.sleep.deep ?? 0}、淺 ${g.sleep.light ?? 0}、REM ${g.sleep.rem ?? 0}、清醒 ${g.sleep.awake ?? 0} 分鐘${g.sleep.score ? `，分數 ${g.sleep.score}` : ''}）`)
      if (g.bb?.hi != null) act.push(`身體能量 ${g.bb.lo ?? '?'}–${g.bb.hi}`)
      if (g.stress != null && g.stress >= 0) act.push(`平均壓力 ${g.stress}`)
      if (g.im) act.push(`熱血時間 ${g.im} 分鐘`)
      if (g.hr?.rest) act.push(`靜止心率 ${g.hr.rest}`)
      if (g.kcal?.active) act.push(`Garmin 活動消耗 ${g.kcal.active} 大卡`)
    }
    L.push(act.join('；'))
  }
  return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n')
}
