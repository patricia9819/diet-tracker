import { useEffect, useRef, useState } from 'react'
import { BODY_FIELDS, type WeightEntry as WeightEntryT } from './types'
import { assess, type Assessment, type Check } from './health'
import { goalRate, planKg } from './plan'
import PlanCard from './PlanCard'
import { friendlyError, readScale } from './ai'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { useStore } from './store'
import { addDays, fmtDate, r1, sortedWeights, targets, todayISO, type Targets } from './util'
import { ask, toast } from './dialogs'
import { Icon } from './icons'
import { Bar, PageHead, PlanNote, Sheet } from './ui'

type Store = ReturnType<typeof useStore>
type Key = 'kg' | 'fat' | 'muscle'
const LINES: { k: Key; label: string; unit: string; color: string; band: [number, number]; minSpan: number }[] = [
  { k: 'kg', label: '體重', unit: 'kg', color: 'var(--accent)', band: [0.66, 0.95], minSpan: 1 },
  { k: 'fat', label: '體脂', unit: '%', color: 'var(--blue)', band: [0.37, 0.63], minSpan: 1 },
  { k: 'muscle', label: '肌肉量', unit: 'kg', color: 'var(--warn)', band: [0.06, 0.33], minSpan: 0.6 },
]
type Pt = { date: string; kg?: number; fat?: number; muscle?: number; plan?: number }

/** 讓每條線各自待在自己的高度區間，三條線不會擠在一起 */
function bandDomain(vals: number[], band: [number, number], minSpan: number): [number, number] {
  if (!vals.length) return [0, 1]
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const s = Math.max(hi - lo, minSpan), mid = (hi + lo) / 2
  const a = mid - s / 2, b = mid + s / 2, k = s / (band[1] - band[0])
  return [a - band[0] * k, b + (1 - band[1]) * k]
}

function TrendTip({ active, payload }: { active?: boolean; payload?: { payload: Pt }[] }) {
  if (!active || !payload?.length) return null
  const pt = payload[0].payload
  return (
    <div className="trend-tip">
      <b>{fmtDate(pt.date)}</b>
      {LINES.map((l) => pt[l.k] != null && (
        <div key={l.k}><i style={{ background: l.color }} />{l.label}<span>{pt[l.k]}<small>{l.unit}</small></span></div>
      ))}
      {pt.plan != null && <div><i className="tip-plan" />計劃<span>{pt.plan.toFixed(1)}<small>kg</small></span></div>}
    </div>
  )
}

export default function WeightView({ store }: { store: Store }) {
  const { data, update } = store
  const p = data.profile!
  const [range, setRange] = useState<30 | 90 | 0>(30)
  const [entry, setEntry] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const ws = sortedWeights(data.weights)
  const first = ws[0]
  const last = ws[ws.length - 1]
  const prev = ws[ws.length - 2]
  const delta = last && prev ? r1(last.kg - prev.kg) : null

  // 身體狀況評估與身體組成：可以左右滑動看前後幾次的紀錄
  const recDates = ws.map((e) => e.date)
  const [recSel, setRecSel] = useState<string | null>(null)
  useEffect(() => setRecSel(null), [ws.length]) // 新增紀錄後回到最新一次
  const recDate = recSel && recDates.includes(recSel) ? recSel : recDates[recDates.length - 1]
  const recIdx = recDates.indexOf(recDate)
  const recEntry = ws[recIdx]
  const wsUpTo = ws.slice(0, recIdx + 1)
  const recRef = useRef<HTMLDivElement>(null)
  const goRec = (n: number) => {
    const i = recIdx + n
    if (i < 0 || i >= recDates.length) { recRef.current?.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${n > 0 ? -12 : 12}px)` }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' }); return }
    setRecSel(recDates[i])
    recRef.current?.animate([{ transform: `translateX(${n > 0 ? 32 : -32}px)`, opacity: 0.25 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 240, easing: 'ease-out' })
  }
  const nav: RecNav = { date: recDate, prev: recIdx > 0 ? () => goRec(-1) : undefined, next: recIdx < recDates.length - 1 ? () => goRec(1) : undefined }
  const recTouch = useRef<{ x: number; y: number } | null>(null)
  const recSwipe = {
    onTouchStart: (e: React.TouchEvent) => { recTouch.current = (e.target as Element).closest('.sheet-bg, button') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = recTouch.current; recTouch.current = null
      if (!t) return
      const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) goRec(dx < 0 ? 1 : -1)
    },
  }

  const from = range ? addDays(todayISO(), -range) : ''
  const plan = p.plan
  const inPlan = (d: string) => !!plan && d >= plan.start && d <= plan.end
  const pts = new Map<string, Pt>()
  for (const e of ws) if (e.date >= from) pts.set(e.date, { date: e.date, kg: e.kg, fat: e.bodyFat, muscle: e.muscle })
  // 計劃線：開始日與今天（在顯示範圍內）也放一個點，虛線才畫得出來；未來的日子不畫，避免橫軸跳太遠
  if (plan) for (const d of [plan.start, todayISO()]) if (d >= from && inPlan(d) && !pts.has(d)) pts.set(d, { date: d })
  const series: Pt[] = [...pts.values()].sort((a, b) => a.date.localeCompare(b.date)).map((e) => (plan && inPlan(e.date) ? { ...e, plan: planKg(plan, e.date) } : e))
  const lines = LINES.filter((l) => series.some((e) => e[l.k] != null))
  const latestOf = (k: Key) => { const h = ws.map((e) => (k === 'kg' ? e.kg : k === 'fat' ? e.bodyFat : e.muscle)).filter((v): v is number => v != null); return h[h.length - 1] }

  const progress = first && last && first.kg > p.goalWeight ? Math.max(0, Math.min(1, (first.kg - last.kg) / (first.kg - p.goalWeight))) : last && last.kg <= p.goalWeight ? 1 : 0

  const remove = async (dt: string) => {
    if (await ask(`刪除 ${fmtDate(dt)} 的體重紀錄？`, '刪除')) update((d) => ({ ...d, weights: d.weights.filter((w) => w.date !== dt) }))
  }

  return (
    <>
      <PageHead title="體態紀錄" en="Body Notes" />
      <button className="btn-dark record-top" onClick={() => setEntry(true)}>
        {last?.date === todayISO() ? `今天已記錄 ${last.kg} kg・再記一次` : '記錄今天的體重'} <Icon name="plus" size={18} />
      </button>

      <section className="metric-head">
        <div className="label">目前體重</div>
        <div className="metric-row">
          <div className="big">{last?.kg ?? '—'}<span className="unit">kg</span></div>
          {delta !== null && delta !== 0 && <span className={delta < 0 ? 'delta-chip down' : 'delta-chip up'}>{delta < 0 ? '▼' : '▲'} {Math.abs(delta)} kg（較上次）</span>}
        </div>
        <div className="goal-note">目標 {p.goalWeight.toFixed(1)} kg</div>
      </section>

      <PlanCard store={store} />

      <section className="chart">
        <div className="trend-key">
          {LINES.map((l) => {
            const v = latestOf(l.k)
            return <span key={l.k} className={v == null ? 'off' : ''}><i style={{ background: l.color }} />{l.label}{v != null && <b>{v}<small>{l.unit}</small></b>}</span>
          })}
          {plan && <span><i className="tip-plan" />計劃</span>}
        </div>
        {series.length >= 2 ? (
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <LineChart data={series} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} minTickGap={20} />
                {lines.map((l) => (
                  <YAxis key={l.k} yAxisId={l.k} hide domain={bandDomain(series.flatMap((e) => (l.k === 'kg' ? [e.kg, e.plan] : [e[l.k]])).filter((v): v is number => v != null), l.band, l.minSpan)} />
                ))}
                <Tooltip content={<TrendTip />} cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} wrapperStyle={{ outline: 'none', zIndex: 5 }} allowEscapeViewBox={{ x: false, y: true }} />
                {plan && lines.some((l) => l.k === 'kg') && <Line yAxisId="kg" dataKey="plan" name="計劃" type="linear" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} connectNulls isAnimationActive={false} />}
                {lines.map((l) => (
                  <Line key={l.k} yAxisId={l.k} dataKey={l.k} name={l.label} type="monotone" stroke={l.color} strokeWidth={2} connectNulls
                    dot={{ r: 3, fill: 'var(--card)', stroke: l.color, strokeWidth: 1.5 }} activeDot={{ r: 5, fill: l.color, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="empty">記錄兩天以上就會出現趨勢圖。</p>
        )}
        <div className="range">
          {([30, 90, 0] as const).map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r ? `${r} 天` : '全部'}</button>)}
        </div>
      </section>

      {last && (
        <section className="trio">
          <div><small>起始</small><b>{first.kg.toFixed(1)}<span>kg</span></b></div>
          <div><small>目前</small><b>{last.kg.toFixed(1)}<span>kg</span></b></div>
          <div><small>目標</small><b>{p.goalWeight.toFixed(1)}<span>kg</span></b></div>
        </section>
      )}

      {recDate && (
        <div className="rec-swipe" ref={recRef} {...recSwipe}>
          <HealthCard a={assess(p, wsUpTo)} t={recEntry ? targets(p, recEntry.kg, wsUpTo) : null} nav={nav} />
          <BodyComp ws={wsUpTo} date={recDate} nav={nav} />
        </div>
      )}


      <section className="block">
        <div className="sec-row"><h2 className="sec">達成進度</h2><span className="pct">{Math.round(progress * 100)}%</span></div>
        <Bar value={progress} max={1} />
      </section>


      {ws.length > 0 && (
        <section className="block">
          <h2 className="sec">紀錄</h2>
          {[...ws].reverse().slice(0, showAll ? undefined : 7).map((e) => (
            <div className="item" key={e.date}>
              <span className="grow">{fmtDate(e.date)}</span>
              <span className="num">{e.kg} kg{e.bodyFat != null && <small className="muted">・{e.bodyFat}%</small>}{e.muscle != null && <small className="muted">・肌肉 {e.muscle}</small>}</span>
              <button className="icon-btn sm" onClick={() => remove(e.date)} aria-label={`刪除 ${fmtDate(e.date)}`}><Icon name="close" size={16} /></button>
            </div>
          ))}
          {ws.length > 7 && <button className="link-add" onClick={() => setShowAll(!showAll)}>{showAll ? '收起' : `看全部 ${ws.length} 筆`}</button>}
          <p className="note">趨勢圖是 7 日平均，比單日數字更能看出真實變化（每天的水分波動很正常）。</p>
        </section>
      )}

      {entry && <WeightEntry store={store} onClose={() => setEntry(false)} />}
    </>
  )
}

type Draft = Record<'kg' | 'bodyFat' | 'muscle' | 'muscleScore' | 'visceral' | 'bone' | 'water' | 'bmr' | 'bodyAge' | 'waist', string>
const emptyDraft = (): Draft => ({ kg: '', bodyFat: '', muscle: '', muscleScore: '', visceral: '', bone: '', water: '', bmr: '', bodyAge: '', waist: '' })

function WeightEntry({ store, onClose }: { store: Store; onClose: () => void }) {
  const last = sortedWeights(store.data.weights).pop()
  const fileRef = useRef<HTMLInputElement>(null)
  const [date, setDate] = useState(todayISO())
  const [time, setTime] = useState('')
  const [f, setF] = useState<Draft>(emptyDraft())
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [read, setRead] = useState(false)

  const fromShot = async (file: File) => {
    setBusy(true); setErr('')
    try {
      const r = await readScale(file, todayISO())
      if (!r.kg) throw new Error('截圖裡沒有讀到體重，請換一張清楚的截圖。')
      setDate(r.date); setTime(r.time)
      const v = (x: number | null) => (x === null || (!x && x !== 0) ? '' : String(x))
      setF((o) => ({ waist: o.waist, kg: v(r.kg), bodyFat: r.bodyFat ? v(r.bodyFat) : '', muscle: r.muscle ? v(r.muscle) : '', muscleScore: v(r.muscleScore), visceral: r.visceral ? v(r.visceral) : '',
        bone: r.bone ? v(r.bone) : '', water: r.water ? v(r.water) : '', bmr: r.bmr ? v(r.bmr) : '', bodyAge: r.bodyAge ? v(r.bodyAge) : '' }))
      setMore(true); setRead(true)
    } catch (e) { setErr(friendlyError(e)) }
    setBusy(false)
  }

  const save = () => {
    const v = parseFloat(f.kg)
    if (!isFinite(v) || v < 20 || v > 400) return toast('請輸入正確的體重')
    const entry: WeightEntryT = { date, kg: v }
    for (const x of BODY_FIELDS) {
      if (x.k === 'kg') continue
      const n = parseFloat(f[x.k])
      if (isFinite(n) && f[x.k] !== '') (entry as unknown as Record<string, number>)[x.k] = n
    }
    if (time) entry.time = time
    const next = [...store.data.weights.filter((w) => w.date !== date), entry]
    store.update((d) => ({ ...d, weights: [...d.weights.filter((w) => w.date !== date), entry] }))
    const a = assess(store.data.profile!, next)
    const pl = store.data.profile!.plan
    const rate = pl && date >= pl.start && date <= pl.end ? goalRate(pl, v) : null
    toast(rate != null ? `已記錄 ${v} kg・目標達成率 ${rate}%` : a && a.date === date ? `已記錄 ${v} kg・${a.verdict}` : `已記錄 ${v} kg`)
    onClose()
  }
  const field = (k: keyof Draft) => {
    const x = BODY_FIELDS.find((b) => b.k === k)!
    const ph = last && (last as unknown as Record<string, number | undefined>)[k]
    return <label className="field" key={k}>{x.label}{x.unit ? `（${x.unit}）` : ''}<input inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={ph != null ? String(ph) : ''} /></label>
  }
  return (
    <Sheet title="記錄體重" onClose={onClose}>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) fromShot(x) }} />
      <button className="btn-soft block-btn" onClick={() => fileRef.current?.click()} disabled={busy}>
        <Icon name="image" size={18} />{busy ? 'Claude 讀取中，約 10–30 秒…' : '匯入體脂計截圖'}
      </button>
      {err && <div className="alert">{err}</div>}
      {read && <p className="note">已從截圖讀出下面的數值，請確認後按儲存。</p>}
      <div className="grid2">
        <label className="field">日期<input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
        {field('kg')}
        {field('bodyFat')}
        {field('muscle')}
      </div>
      {more ? (
        <div className="grid2">
          {field('visceral')}{field('water')}{field('bmr')}{field('bodyAge')}{field('bone')}{field('muscleScore')}{field('waist')}
        </div>
      ) : <button className="link-add" onClick={() => setMore(true)}>填寫更多身體數據<Icon name="chevronDown" size={16} /></button>}
      <p className="note">建議每天早上起床、如廁後、吃早餐前量，比較準。</p>
      <button className="btn-dark" onClick={save}>儲存</button>
    </Sheet>
  )
}

/** 身體組成：最近一次的各項數據，與上一次有該項數據的紀錄比較 */
type RecNav = { date: string; prev?: () => void; next?: () => void }

/** 前後紀錄切換：‹ 日期 › */
function RecNavBar({ nav }: { nav: RecNav }) {
  return (
    <span className="rec-nav">
      <button onClick={nav.prev} disabled={!nav.prev} aria-label="前一次紀錄"><Icon name="chevronLeft" size={16} /></button>
      <span>{fmtDate(nav.date)}</span>
      <button onClick={nav.next} disabled={!nav.next} aria-label="下一次紀錄"><Icon name="chevron" size={16} /></button>
    </span>
  )
}

/** 身體組成：選定那天量到的數據，與上一次有該項數據的紀錄比較 */
function BodyComp({ ws, date, nav }: { ws: WeightEntryT[]; date: string; nav: RecNav }) {
  const cur = ws.find((w) => w.date === date)
  const get = (w: WeightEntryT | undefined, k: string) => (w ? (w as unknown as Record<string, number | undefined>)[k] : undefined)
  const rows = BODY_FIELDS.filter((x) => x.k !== 'kg' && get(cur, x.k) != null).map((x) => {
    const before = ws.filter((w) => w.date < date && get(w, x.k) != null)
    const prev = before[before.length - 1]
    const v = get(cur, x.k)!
    return { ...x, v, d: prev ? Math.round((v - get(prev, x.k)!) * 100) / 100 : null }
  })
  if (!ws.some((w) => BODY_FIELDS.some((x) => x.k !== 'kg' && get(w, x.k) != null))) return null
  return (
    <section className="block">
      <div className="sec-row"><h2 className="sec">身體組成</h2><RecNavBar nav={nav} /></div>
      {rows.length ? (
        <div className="comp">
          {rows.map((r) => (
            <div key={r.k} className="comp-cell">
              <small>{r.label}</small>
              <b>{r.v}<span>{r.unit}</span>{r.d !== null && r.d !== 0 && <em className={'comp-d ' + (r.d > 0 ? 'up' : 'down')}>{r.d > 0 ? '▲' : '▼'}{Math.abs(r.d)}</em>}</b>
            </div>
          ))}
        </div>
      ) : <p className="muted small">這天只記錄了體重 {cur?.kg} kg，沒有其他身體數據。</p>}
    </section>
  )
}

/** 身體狀況評估：依國健署等公開標準分級 */
function HealthCard({ a, t, nav }: { a: Assessment | null; t: Targets | null; nav: RecNav }) {
  const [open, setOpen] = useState(false)
  if (!a) return null
  return (
    <section className="block">
      <div className="sec-row"><h2 className="sec">身體狀況評估</h2><RecNavBar nav={nav} /></div>
      <div className={'verdict lv-' + a.level}>
        <b>{a.verdict}</b>
        <p>{a.advice}</p>
        {a.flags.length > 0 && <ul>{a.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
      </div>
      {t?.plan && (
        <div className="plan-box">
          <div className="plan-nums">
            <div><small>每日熱量</small><b>{t.kcal.toLocaleString()}<span>大卡</span></b></div>
            <div><small>蛋白質</small><b>{t.protein}<span>g</span></b></div>
            <div><small>碳水／脂肪</small><b>{t.carbs}<span>/</span>{t.fat}<span>g</span></b></div>
          </div>
          <PlanNote plan={t.plan} />
        </div>
      )}
      <div className="hcs">{a.checks.map((c) => <HealthRow key={c.key} c={c} />)}</div>
      <button className="link-add" onClick={() => setOpen(!open)}>評估標準與來源<Icon name="chevronDown" size={16} /></button>
      {open && (
        <div className="note hc-src">
          <p>・BMI、腰圍：衛福部國民健康署成人體位標準（BMI 18.5–24 健康體重；腰圍女性 ≥ 80、男性 ≥ 90 cm 為腹部肥胖）。</p>
          <p>・體脂率：國健署沒有訂正式切點，採國內衛教常用的參考值（30 歲以上女性 20–27% 標準、≥ 30% 肥胖；男性 17–23%、≥ 25%）。</p>
          <p>・去脂體重指數：歐洲臨床營養學會 ESPEN 2015 營養不良診斷共識，女性 &lt; 15、男性 &lt; 17 kg/m² 為偏低。</p>
          <p>・內臟脂肪等級、體水分率、體內年齡：體脂計廠商（Tanita／Omron）的判定方式，不同品牌算法不同，請以同一台體脂計的變化為主。</p>
          <p>腰圍不是體脂計量的，記錄體重時點「填寫更多身體數據」就可以手動填。這些評估僅供自我追蹤參考，不是醫療診斷。</p>
        </div>
      )}
    </section>
  )
}

function HealthRow({ c }: { c: Check }) {
  const max = c.bands[c.bands.length - 1].to
  const span = max - c.min
  const pos = Math.max(0, Math.min(1, (c.v - c.min) / span))
  let prev = c.min
  return (
    <div className="hc">
      <div className="hc-top">
        <span>{c.label}</span>
        <b>{c.v}{c.unit && <small>{c.unit}</small>}</b>
        <em className={'lv-chip lv-' + c.level}>{c.tag}</em>
      </div>
      <div className="hc-bar">
        {c.bands.map((b, i) => { const w = (b.to - prev) / span; prev = b.to; return <i key={i} className={'lv-' + b.level} style={{ flexGrow: w }} /> })}
        <span className="hc-mark" style={{ left: `${pos * 100}%` }} />
      </div>
      <small className="hc-range">{c.range}・{c.source}</small>
      {c.note && <small className="hc-range">{c.note}</small>}
    </div>
  )
}
