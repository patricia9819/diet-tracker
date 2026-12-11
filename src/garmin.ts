// 透過 claude.ai 的 athletedata 連接器讀 Garmin 每日步數。
// 呼叫時用看頁面的人自己的連接器授權，App 裡不存任何金鑰。
import { useCap } from './platform'
import { addDays, todayISO } from './util'
import type { GarminDay, StepDay } from './types'

export const GARMIN_SERVER = 'athletedata'
const TOOL = 'garmin_get_daily_summaries'
const SLEEP_TOOL = 'garmin_get_sleep'
export const GARMIN_TOOLS = [TOOL, SLEEP_TOOL]

/* eslint-disable @typescript-eslint/no-explicit-any */
type Mcp = { callTool(server: string, tool: string, input?: unknown, opts?: unknown): Promise<any> }

export type GarminResult = { ok: true; days: Record<string, StepDay>; health: Record<string, GarminDay>; sleepError?: string } | { ok: false; code: string; message: string }

/** 這個畫面能不能用連接器（不在 Claude 頁面裡就是 false） */
export const garminAvailable = async () => !!(await useCap<Mcp>('mcp'))

/** 連接器是否已經允許過（允許過才在開頁時自動同步，不會跳出詢問） */
export async function garminGranted(): Promise<boolean> {
  const perm = await useCap<{ state(n: string): Promise<string> }>('permissions')
  if (!perm) return false
  const s = await perm.state(`mcp:${GARMIN_SERVER}`).catch(() => 'unavailable')
  return s === 'granted'
}

const MSG: Record<string, string> = {
  server_not_connected: '找不到 athletedata 連接器，請先到 claude.ai 設定 → 連接器 加入 athletedata。',
  needs_reauth: 'athletedata 的授權過期了，請到 claude.ai 設定 → 連接器 重新連線。',
  not_in_manifest: '這個頁面還沒被允許使用 athletedata，可以在頁面的權限選單打開。',
  approval_required: '需要你按「允許」才能讀取 Garmin 資料。',
  consent_required: '需要你按「允許」才能讀取 Garmin 資料。',
  blocked_by_policy: '你的組織政策不允許這個連接器。',
  selection_required: '你有多個 athletedata 連接器，請先在 claude.ai 選擇要用哪一個。',
  server_unavailable: 'athletedata 暫時連不上，等一下再試。',
  not_granted: '這個畫面不能使用連接器。',
  capability_disabled: '這個畫面不能使用連接器。',
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && isFinite(v) ? v : undefined)
const pos = (v: unknown): number | undefined => { const n = num(v); return n != null && n > 0 ? n : undefined }
/** 拿掉 undefined 欄位；整個都空就回傳 undefined */
function clean<T extends object>(o: T): T | undefined {
  const e = Object.entries(o).filter(([, v]) => v !== undefined)
  return e.length ? (Object.fromEntries(e) as T) : undefined
}

/** 把文字裡的 JSON 解析出來（可能前面有說明文字） */
function parseText(t: string): unknown {
  try { return JSON.parse(t) } catch { /* 往下找 */ }
  const i = t.search(/[[{]/)
  if (i < 0) return undefined
  try { return JSON.parse(t.slice(i)) } catch { return undefined }
}

/** 不管回傳包了幾層，都找出含 calendarDate 的每日資料 */
function findRows(r: any, isRow: (v: any) => boolean = (v) => v.steps != null): any[] {
  const out: any[] = []
  const seen = new Set<unknown>()
  const walk = (v: any, depth: number) => {
    if (v == null || depth > 6 || seen.has(v)) return
    if (typeof v === 'string') { if (depth < 3 && /calendarDate/.test(v)) walk(parseText(v), depth + 1); return }
    if (typeof v !== 'object') return
    seen.add(v)
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return }
    if (typeof v.calendarDate === 'string' && isRow(v)) { out.push(v); return }
    for (const k of Object.keys(v)) walk(v[k], depth + 1)
  }
  walk(r?.payload, 0)
  if (!out.length) walk(r?.structuredContent, 0)
  if (!out.length) for (const b of r?.content ?? []) if (b?.type === 'text') walk(b.text, 0)
  return out
}

/** 錯誤訊息用：簡短描述回傳長什麼樣子 */
function describe(r: any): string {
  const p = r?.payload
  const kind = Array.isArray(p) ? `陣列 ${p.length} 筆` : p && typeof p === 'object' ? `欄位 ${Object.keys(p).slice(0, 5).join(',')}` : typeof p === 'string' ? `文字「${p.slice(0, 40)}」` : String(typeof p)
  return kind
}

/** 讀最近 n 天的 Garmin 步數（含今天，今天是目前累計） */
export async function fetchGarminSteps(n = 14): Promise<GarminResult> {
  const mcp = await useCap<Mcp>('mcp')
  if (!mcp) return { ok: false, code: 'not_granted', message: '請在 claude.ai 開啟這個 App 才能同步 Garmin。' }
  const end = todayISO()
  try {
    const r = await mcp.callTool(GARMIN_SERVER, TOOL, { start_date: addDays(end, -(n - 1)), end_date: end, limit: 100 }, { cache: false })
    const rows = findRows(r)
    const days: Record<string, StepDay> = {}
    const health: Record<string, GarminDay> = {}
    for (const row of rows) {
      const date = typeof row?.calendarDate === 'string' ? row.calendarDate : ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
      const steps = Math.round(num(row.steps) ?? 0)
      const km = Math.round((num(row.distanceInMeters) ?? 0) / 10) / 100
      if (steps > 0) days[date] = { steps, ...(km > 0 ? { km } : {}), source: 'garmin' }
      const g = clean<GarminDay>({
        bb: clean({ hi: num(row.bodyBatteryHighestValue), lo: num(row.bodyBatteryLowestValue), now: num(row.bodyBatteryLatestValue), chg: num(row.bodyBatteryChargedValue), drn: num(row.bodyBatteryDrainedValue) }),
        stress: pos(row.averageStressLevel),
        im: num(row.intensity_minutes) ?? (num(row.moderateIntensityDurationInSeconds) != null ? Math.round((num(row.moderateIntensityDurationInSeconds)! + 2 * (num(row.vigorousIntensityDurationInSeconds) ?? 0)) / 60) : undefined),
        imMod: num(row.moderate_minutes),
        imVig: num(row.vigorous_minutes),
        hr: clean({ rest: pos(row.restingHeartRateInBeatsPerMinute), avg: pos(row.averageHeartRateInBeatsPerMinute), max: pos(row.maxHeartRateInBeatsPerMinute), min: pos(row.minHeartRateInBeatsPerMinute) }),
        kcal: clean({ active: num(row.activeKilocalories), bmr: pos(row.bmrKilocalories) }),
      })
      if (g) health[date] = g
    }
    if (!rows.length) return { ok: false, code: 'parse', message: `Garmin 有回應，但讀不懂資料格式（${describe(r)}），請截圖給我。` }
    // 睡眠另外一支工具；失敗不影響步數
    let sleepError: string | undefined
    try {
      const sr = await mcp.callTool(GARMIN_SERVER, SLEEP_TOOL, { start_date: addDays(end, -(n - 1)), end_date: end, limit: 100 }, { cache: false })
      for (const row of findRows(sr, (v) => v.overallSleepScore != null || v.deepSleepDurationInSeconds != null)) {
        const date = String(row.calendarDate)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
        const m = (k: string) => (num(row[k]) != null ? Math.round(num(row[k])! / 60) : undefined)
        const deep = m('deepSleepDurationInSeconds'), light = m('lightSleepDurationInSeconds'), rem = m('remSleepInSeconds')
        const sleep = clean({
          score: pos(row.overallSleepScore?.value ?? row.overallSleepScore),
          q: typeof row.overallSleepScore?.qualifierKey === 'string' ? row.overallSleepScore.qualifierKey : undefined,
          min: deep != null || light != null || rem != null ? (deep ?? 0) + (light ?? 0) + (rem ?? 0) : m('durationInSeconds'),
          deep, light, rem, awake: m('awakeDurationInSeconds'),
        })
        if (sleep) health[date] = { ...health[date], sleep }
      }
    } catch (e: any) {
      sleepError = MSG[String(e?.code)] ?? '睡眠資料暫時讀不到'
    }
    return { ok: true, days, health, sleepError }
  } catch (e: any) {
    const code = String(e?.code ?? 'upstream_error')
    const message = MSG[code] ?? (code === 'tool_error' ? `Garmin 回應錯誤：${String(e?.message ?? '').slice(0, 120)}` : '同步失敗，請稍後再試。')
    return { ok: false, code, message }
  }
}
