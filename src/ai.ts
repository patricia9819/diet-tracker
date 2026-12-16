import { useCap, type SampleFn } from './platform'
import type { Advice } from './types'

// 用使用者自己的 Claude 帳號（Claude 頁面的 sample 功能），不需要 API 金鑰。
let samplePromise: Promise<SampleFn | null> | null = null
export const getSample = () => (samplePromise ??= useCap<SampleFn>('sample'))

export class NoAiError extends Error {}

export function friendlyError(e: unknown): string {
  if (e instanceof NoAiError) return 'AI 功能只能在 Claude App 或 claude.ai 打開這個頁面時使用。'
  const code = (e as { code?: string })?.code
  switch (code) {
    case 'not_granted': return '你沒有允許這個頁面使用 Claude。重新整理頁面後，在跳出的視窗按「允許」即可。'
    case 'sampling_disabled': return '這個帳號目前無法使用 Claude。'
    case 'rate_limited': return (e as { reason?: string }).reason === 'usage_limit' ? '已達到 Claude 的使用額度，請晚一點再試。' : '使用太頻繁了，請稍等一下再試。'
    case 'session_expired': return '登入已過期，請重新登入 Claude。'
    case 'image_rejected': return '這張照片無法使用，請換一張（JPG、PNG）。'
    case 'images_unavailable': return '這個畫面無法傳送照片給 Claude，請用 Claude App 或瀏覽器打開。'
    case 'refused': return 'Claude 無法處理這個內容，請換一張照片或改用手動輸入。'
    case 'invalid_json': return 'AI 回覆的格式不完整，請再試一次。'
    case 'cancelled': return '已取消。'
    case 'upstream_error': return '連線中斷了，請再試一次。'
  }
  return e instanceof Error ? e.message : '發生錯誤，請再試一次。'
}

async function need(): Promise<SampleFn> {
  const s = await getSample()
  if (!s) throw new NoAiError()
  return s
}

export async function canUseImages() {
  const s = await getSample()
  if (!s) return false
  const l = await s.limits().catch(() => null)
  return !!l?.images
}

export interface MealItem { name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number; concern: string; shared: boolean }
export interface MealResult { items: MealItem[]; comment: string }
export interface LabelResult { name: string; unit: string; kcal: number; protein: number; carbs: number; fat: number; servingsPerPackage: number; vegLabel: string; concern: string; barcode: string }

const n = (v: unknown) => { const x = Number(v); return isFinite(x) && x >= 0 ? Math.round(x * 10) / 10 : 0 }
const s = (v: unknown) => (typeof v === 'string' ? v : '')

/** people > 1 為聚餐模式：回傳每道菜「整道」的數值，並標示是否為大家分食的合菜 */
export async function recognizeMeal(photos: Blob[], dietInfo: string, hint: string, people = 1): Promise<MealResult> {
  const group = people > 1
  const many = photos.length > 1
  const prompt = [
    group
      ? `你是台灣的營養師助理。附上的照片是 ${people} 個人聚餐的整桌菜，請辨識每一道菜。`
      : '你是台灣的營養師助理。附上的照片是使用者的一餐，請辨識照片裡每一樣食物，估算份量與營養素。',
    many ? `這次附了 ${photos.length} 張照片：可能是不同的餐點，也可能是同一份餐點的不同角度。同一樣食物在多張照片出現時只算一次，不要重複計算。` : '',
    group
      ? [
          '每道菜請估算「整道菜」（整盤、整鍋）的份量與營養素，不要先除以人數，使用者會自己選吃了多少。',
          'shared：大家一起分食的合菜填 true；每人各一份的個人餐點（例如每人一碗白飯、個人飲料、個人套餐）填 false，這類請給「一人份」的數值。',
          '餐廳合菜通常用油較多，請依台灣餐廳的常見做法估算，不要低估油脂。'
        ].join('\n')
      : '以台灣常見的食物與份量為準。同一道菜不要拆得太細，例如一個便當可拆成主食、主菜、配菜。shared 一律填 false。',
    '',
    '使用者拍的都是自己可以吃的食物，不需要提醒任何飲食禁忌（葷食、五辛、蛋奶等），食物名稱照實際看到的命名即可。',
    hint ? `\n使用者補充：${hint}` : '',
    '',
    '只回覆一個 JSON 物件，格式如下（數值為數字，熱量單位大卡，其他單位公克）：',
    group
      ? '{"items":[{"name":"麻婆豆腐","portion":"1 盤約 500g","kcal":620,"protein":30,"carbs":20,"fat":46,"shared":true}],"comment":"一兩句整體說明"}'
      : '{"items":[{"name":"五穀飯","portion":"1 碗約 180g","kcal":250,"protein":6,"carbs":52,"fat":2,"shared":false}],"comment":"一兩句整體說明"}',
    'comment 只說明份量估算的不確定處，不要提到飲食禁忌。',
    '如果照片裡沒有食物，items 為空陣列並在 comment 說明。'
  ].join('\n')
  const r = await (await need()).json<{ items?: unknown[]; comment?: unknown }>(prompt, { images: photos })
  const items = (Array.isArray(r?.items) ? r.items : []).map((x) => {
    const o = (x ?? {}) as Record<string, unknown>
    return {
      name: s(o.name) || '食物', portion: s(o.portion) || '1 份', kcal: n(o.kcal), protein: n(o.protein), carbs: n(o.carbs), fat: n(o.fat),
      concern: '', shared: group && o.shared !== false
    }
  })
  return { items, comment: s(r?.comment) }
}

export async function readNutritionLabel(photo: Blob, dietInfo: string): Promise<LabelResult> {
  const prompt = [
    '你是台灣的營養師助理。附上的照片是包裝食品的營養標示或成分表（也可能拍到條碼）。',
    '台灣的營養標示通常有「每份」和「每100公克／毫升」兩欄，請優先讀「每份」；若只有每100公克，unit 填「100 公克」並用該欄數值。',
    '',
    '使用者的飲食習慣：',
    dietInfo,
    '',
    '只回覆一個 JSON 物件，格式如下：',
    '{"name":"產品名稱","unit":"1 份 (30 公克)","kcal":135,"protein":2.4,"carbs":18,"fat":6,"servingsPerPackage":8,"vegLabel":"包裝上的素食標示，沒有就空字串","barcode":"照片裡看得到的條碼數字，沒有就空字串"}'
  ].join('\n')
  const o = (await (await need()).json<Record<string, unknown>>(prompt, { images: photo })) ?? {}
  return {
    name: s(o.name) || '包裝食品', unit: s(o.unit) || '1 份', kcal: n(o.kcal), protein: n(o.protein), carbs: n(o.carbs), fat: n(o.fat),
    servingsPerPackage: n(o.servingsPerPackage) || 1, vegLabel: s(o.vegLabel), concern: '', barcode: s(o.barcode).replace(/\D/g, '')
  }
}

export interface StepRead { date: string; steps: number; km: number }

/** 讀健康 App / Garmin Connect 的步數截圖 */
/** 每次最多可以傳幾張圖 */
export async function maxImages() {
  const s = await getSample()
  const l = s ? await s.limits().catch(() => null) : null
  return l?.images?.maxCount ?? 5
}

export async function readSteps(photo: Blob | Blob[], today: string): Promise<{ days: StepRead[]; source: string; note: string }> {
  const many = Array.isArray(photo) && photo.length > 1
  const d = new Date(today + 'T12:00:00')
  const week = '日一二三四五六'[d.getDay()]
  const prompt = [
    many
      ? '附上的多張圖片，是同一段手機螢幕錄影依時間順序擷取的畫面，內容是健康 App（例如 iPhone「健康」、Garmin Connect）的步數紀錄，使用者在畫面中上下滑動或切換日期。'
      : '附上的圖片是手機健康 App（例如 iPhone「健康」、Garmin Connect、Google Fit、小米運動）的步數截圖。',
    many ? '請逐一看每個畫面，再綜合起來，每一天只列一次；同一天在不同畫面出現時，以最清楚的數字為準。' : '',
    'iPhone 健康 App 的日／週／月圖表：上方的「總計」或「平均」標籤會顯示目前選取那一天（或區間）的步數與日期。使用者常會在長條圖上點選或滑過不同天，所以每個畫面的標籤可能是不同的一天，請把每個畫面標籤上的日期和步數都讀出來。標籤若顯示的是一段區間的平均或總計（例如整週），不要當成單日步數。',
    'Garmin Connect 等 App 若有每天的數字列表，請逐行讀出。',
    `今天是 ${today}（星期${week}）。請讀出圖片裡每一天的步數，並換算成日期（YYYY-MM-DD）。`,
    '「今天」「昨天」「週三」或只有月日的標示，請依今天的日期推算；年份不明時用最接近今天、且不晚於今天的日期。',
    '只列出有明確數字、能清楚讀出數值的日子；不要用長條的高度去估算數字。看不出日期的數字不要列。',
    '',
    '只回覆一個 JSON 物件：',
    '{"days":[{"date":"2026-11-27","steps":8532,"km":6.1}],"source":"iPhone 健康","note":"一句說明，例如讀不清楚的地方"}',
    'km 是距離（公里），圖上沒有就填 0。如果圖片不是步數紀錄，days 為空陣列並在 note 說明。'
  ].join('\n')
  const r = (await (await need()).json<Record<string, unknown>>(prompt, { images: photo })) ?? {}
  const days = (Array.isArray(r.days) ? r.days : [])
    .map((x) => { const o = (x ?? {}) as Record<string, unknown>; return { date: s(o.date), steps: Math.round(n(o.steps)), km: n(o.km) } })
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date <= today && x.steps > 0)
  return { days, source: s(r.source), note: s(r.note) }
}

export type AdviceResult = Required<Pick<Advice, 'title' | 'summary' | 'tips' | 'areas' | 'links' | 'priorities' | 'plan'>> & { detail: string }
const TIP_ICONS = ['bowl', 'egg', 'bean', 'leaf', 'wheat', 'drop', 'walk', 'moon', 'clock', 'target', 'dumbbell', 'scale']

export async function getAdvice(dietInfo: string, report: string): Promise<AdviceResult> {
  const prompt = [
    '你是一位資深的全方位體態管理顧問，同時具備臨床營養師、運動生理與肌力教練、睡眠與壓力恢復的專業。你的客戶正在減脂，請像一對一的付費顧問那樣，針對她「飲食、體態、活動、睡眠與恢復」的全部數據，做一份全面、深入、彼此連結的評估與建議。',
    '',
    '客戶的飲食習慣：',
    dietInfo,
    '',
    '分析方法：',
    '1. 先看結果：體重 7 日平均、體脂率、肌肉量、腰圍、內臟脂肪的趨勢，判斷減掉的是脂肪還是肌肉／水分，速度是否合適。',
    '2. 再找原因：用熱量收支、營養結構（各營養素比例、每公斤蛋白質、各餐分配）、活動量（步數、熱血時間、肌力訓練）、睡眠（時長、深眠／REM、分數）、壓力與身體能量、靜止心率，解釋為什麼會有這個結果。',
    '3. 把數據串起來：找出至少 3 條「A → B」的因果鏈，例如睡眠短的日子步數與身體能量較低、熱量反而較高；或推算的減重速度與實際不符，代表可能漏記。每條都要引用具體數字（日期、平均值、差距）。資料不夠支持的關聯不要硬說，可以說「值得觀察」。',
    '4. 排優先順序：找出最能推動結果的 2–3 個槓桿點，說明為什麼先做這個、做到什麼程度（可量化的目標）。',
    '5. 給計畫：接下來兩週，每週要做什麼、怎麼追蹤。',
    '',
    '規則：',
    '- 使用繁體中文，專業但溫暖，不說教；稱呼對方「你」。先肯定做得好的地方，再談調整。',
    '- 每個判斷都要有數據根據；不要重複報表上的數字而不解讀。',
    '- 建議要具體到份量、時間、次數，例如「午餐加 100 g 板豆腐（約 +12 g 蛋白質）」「每週二、四、六各 25 分鐘肌力訓練」。舉台灣容易取得、符合飲食習慣的食物。',
    '- 不要出現任何「可能含葷食／五辛／不能吃的成分」「注意素食標示」之類的提醒，客戶自己會把關。',
    '- 素食者若紀錄顯示有需要，可提蛋白質品質與互補、維生素 B12、鐵、鈣、鋅、omega-3。',
    '- 不要建議低於基礎代謝或安全下限的熱量，不做醫療診斷；若數據異常（每週減超過 1 公斤、靜止心率持續上升、睡眠長期不足 6 小時），建議諮詢醫師或營養師。',
    '- 紀錄太少的面向，直說資料不足，並說明要補記什麼才能分析。',
    '',
    '只回覆一個 JSON 物件：',
    '{"title":"整體診斷的一句話，16 字以內，可用逗號分兩行",',
    ' "summary":"120 到 180 字的整體評估：目前在減什麼、速度如何、最大的優勢、最大的瓶頸",',
    ' "areas":{',
    '   "diet":{"grade":"good|ok|attention","headline":"20 字以內的評語","good":["做得好的地方，25 字以內"],"improve":["可以調整的地方，30 字以內"]},',
    '   "body":{同上},',
    '   "move":{同上，活動包含步數、運動、睡眠、壓力、身體能量、心率}',
    ' },',
    ' "links":[{"from":"原因，8 字以內，例如「睡眠不足」","to":"影響，8 字以內，例如「隔天吃得多」","finding":"數據根據，50 字以內，引用具體數字","action":"對應做法，35 字以內"}],',
    ' "priorities":[{"title":"槓桿點，12 字以內","why":"為什麼優先，50 字以內","target":"可量化的目標，25 字以內"}],',
    ' "plan":[{"when":"第 1 週","items":["具體行動，30 字以內"]},{"when":"第 2 週","items":["..."]}],',
    ' "tips":[{"icon":"egg","text":"20 字以內、明天就能做的一件事"}],',
    ' "detail":"完整顧問報告，用「## 」做小標題：## 總結、## 體態變化解讀、## 飲食與營養、## 活動與訓練、## 睡眠壓力與恢復、## 數據之間的關聯、## 兩週行動計畫、## 追蹤指標；「- 」做條列，800 到 1200 字"}',
    'links 3 到 5 條；priorities 2 到 3 個，最重要的放第一個；plan 每週 3 到 5 項；good 與 improve 各 1 到 3 項。',
    `tips 給 3 到 5 個；icon 只能是 ${TIP_ICONS.join('、')} 其中之一（bowl 一般飲食、egg 蛋白質、bean 豆製品、leaf 蔬菜、wheat 全穀、drop 喝水、walk 走路活動、moon 睡眠、clock 用餐時間、target 目標、dumbbell 肌力訓練、scale 體重體脂）。`,
    '',
    '---',
    report
  ].join('\n')
  const o = (await (await need()).json<Record<string, unknown>>(prompt, { cache: false, modelTier: 'complex' })) ?? {}
  const obj = (x: unknown) => (x ?? {}) as Record<string, unknown>
  const arr = (v: unknown) => (Array.isArray(v) ? v : [])
  const strs = (v: unknown, n = 3) => arr(v).map(s).filter(Boolean).slice(0, n)
  const tips = arr(o.tips).slice(0, 5).map((x) => {
    const t = obj(x)
    return { icon: TIP_ICONS.includes(s(t.icon)) ? s(t.icon) : 'leaf', text: s(t.text) }
  }).filter((t) => t.text)
  const areas: AdviceResult['areas'] = {}
  const ar = obj(o.areas)
  for (const k of ['diet', 'body', 'move'] as const) {
    const x = ar[k] as Record<string, unknown> | undefined
    if (!x) continue
    const g = s(x.grade)
    areas[k] = { grade: g === 'good' || g === 'attention' ? g : 'ok', headline: s(x.headline), good: strs(x.good), improve: strs(x.improve) }
  }
  const links = arr(o.links).slice(0, 6).map(obj).map((x) => ({ from: s(x.from), to: s(x.to), finding: s(x.finding), action: s(x.action) })).filter((x) => x.from && x.to)
  const priorities = arr(o.priorities).slice(0, 3).map(obj).map((x) => ({ title: s(x.title), why: s(x.why), target: s(x.target) })).filter((x) => x.title)
  const plan = arr(o.plan).slice(0, 4).map(obj).map((x) => ({ when: s(x.when), items: strs(x.items, 6) })).filter((x) => x.when && x.items.length)
  return { title: s(o.title) || '整體建議', summary: s(o.summary), tips, detail: s(o.detail), areas, links, priorities, plan }
}

export interface ScaleRead { date: string; time: string; kg: number; bodyFat: number; muscle: number; muscleScore: number | null; visceral: number; bone: number; water: number; bmr: number; bodyAge: number }

/** 讀體重計／體脂計 App 的截圖 */
export async function readScale(photo: Blob, today: string): Promise<ScaleRead> {
  const prompt = [
    '附上的圖片是體重計或體脂計 App（例如 OMRON、TANITA、小米、Garmin、Withings）的量測結果截圖。',
    `今天是 ${today}。請讀出量測的日期與時間，以及畫面上的各項數值（大字的那個數值，不是旁邊的增減變化量）。`,
    '日期只寫月日時，年份用最接近今天、且不晚於今天的那一年。看不到的項目填 0（肌肉量判定指數看不到時填 null）。',
    '只回覆一個 JSON 物件：',
    '{"date":"2026-11-29","time":"09:10","kg":60.7,"bodyFat":33.7,"muscle":37.9,"muscleScore":0,"visceral":6,"bone":2.4,"water":47.8,"bmr":1198,"bodyAge":47}',
    'kg 體重；bodyFat 體脂肪率 %；muscle 肌肉量 kg；muscleScore 肌肉量判定指數；visceral 內臟脂肪等級；bone 推定骨量 kg；water 體水分率 %；bmr 基礎代謝量 kcal；bodyAge 體內年齡。'
  ].join('\n')
  const o = (await (await need()).json<Record<string, unknown>>(prompt, { images: photo })) ?? {}
  const num = (v: unknown) => { const x = Number(v); return isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : 0 }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(s(o.date)) && s(o.date) <= today ? s(o.date) : today
  const ms = o.muscleScore === null || o.muscleScore === undefined ? null : Number(o.muscleScore)
  return { date, time: s(o.time), kg: num(o.kg), bodyFat: num(o.bodyFat), muscle: num(o.muscle), muscleScore: ms !== null && isFinite(ms) ? ms : null,
    visceral: num(o.visceral), bone: num(o.bone), water: num(o.water), bmr: Math.round(num(o.bmr)), bodyAge: Math.round(num(o.bodyAge)) }
}
