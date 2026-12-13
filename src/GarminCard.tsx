import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { GarminDay } from './types'
import { fetchSleepStages, type SleepStages, type Stage } from './garmin'
import { addDays, fmtDate, parseISO, todayISO } from './util'
import { NavArrows, Seg, Sheet, fmt, useSwipeNav } from './ui'

type K = 'bb' | 'sleep' | 'stress' | 'im' | 'hr' | 'kcal'
type Range = 'day' | 'week' | 'month' | 'year'

const QUAL: Record<string, string> = { EXCELLENT: '極佳', GOOD: '良好', FAIR: '尚可', POOR: '較差' }
const stressLabel = (v: number) => (v <= 25 ? '休息' : v <= 50 ? '低' : v <= 75 ? '中' : '高')
const STRESS_C = { rest: '#9DBFC5', low: '#E4C79A', med: '#D9A47A', high: '#C9837A' }
const stressColor = (v: number) => (v <= 25 ? STRESS_C.rest : v <= 50 ? STRESS_C.low : v <= 75 ? STRESS_C.med : STRESS_C.high)
const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`
const hmLong = (min: number) => `${Math.floor(min / 60)} 小時 ${String(Math.round(min % 60)).padStart(2, '0')} 分`
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`
const WD = '日一二三四五六'

const META: Record<K, { label: string; color: string; unit: string }> = {
  bb: { label: '身體能量指標', color: '#98AF92', unit: '' },
  sleep: { label: '睡眠分數', color: '#A8ACCF', unit: '分' },
  stress: { label: '平均壓力', color: '#D4A6B5', unit: '' },
  im: { label: '熱血時間', color: '#9DBFC5', unit: '分鐘' },
  hr: { label: '靜止心率', color: '#D4A6B5', unit: 'bpm' },
  kcal: { label: '燃燒卡路里', color: '#D2A17D', unit: 'kcal' },
}

/** 本週（週一起算）熱血時間累計到 date */
function weekIm(all: Record<string, GarminDay>, date: string) {
  const dow = (parseISO(date).getDay() + 6) % 7
  return Array.from({ length: dow + 1 }, (_, i) => all[addDays(date, i - dow)]?.im ?? 0).reduce((s, v) => s + v, 0)
}

export default function GarminCard({ all, date, setDate }: { all: Record<string, GarminDay>; date: string; setDate: (d: string) => void }) {
  const [open, setOpen] = useState<K | null>(null)
  const first = useMemo(() => Object.keys(all).sort()[0] ?? todayISO(), [all])
  const go = (n: number) => {
    const d = addDays(date, n)
    if (d > todayISO() || d < first) return false
    setDate(d)
    return true
  }
  const swipe = useSwipeNav(go, { fromButtons: true })
  const g = all[date]
  const week = weekIm(all, date)
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6))

  const tiles: { k: K; v: string; unit?: string; sub?: string; bar?: number; spark?: boolean }[] = [
    g?.bb && (g.bb.hi != null || g.bb.now != null)
      ? { k: 'bb', v: String(g.bb.now ?? g.bb.hi), sub: [g.bb.hi != null && `最高 ${g.bb.hi}`, g.bb.lo != null && `最低 ${g.bb.lo}`].filter(Boolean).join('・') + (g.bb.chg != null ? `\n充電 +${g.bb.chg}・消耗 −${g.bb.drn ?? 0}` : ''), spark: true }
      : { k: 'bb', v: '—', sub: '這天沒有資料' },
    g?.sleep
      ? { k: 'sleep', v: g.sleep.score != null ? String(g.sleep.score) : '—', unit: g.sleep.q ? QUAL[g.sleep.q] ?? '' : '', sub: [g.sleep.min ? hmLong(g.sleep.min) : '', g.sleep.deep != null ? `深眠 ${hm(g.sleep.deep)}・REM ${hm(g.sleep.rem ?? 0)}` : ''].filter(Boolean).join('\n'), bar: (g.sleep.score ?? 0) / 100 }
      : { k: 'sleep', v: '—', sub: '這天沒有睡眠資料\n（日期是起床那天）' },
    g?.stress != null
      ? { k: 'stress', v: String(g.stress), unit: stressLabel(g.stress), sub: g.stressMax ? `最高 ${g.stressMax}` : '', bar: g.stress / 100 }
      : { k: 'stress', v: '—', sub: '這天沒有資料' },
    { k: 'im', v: String(g?.im ?? 0), unit: '分鐘', sub: `本週 ${week} / 150 分鐘${g?.imVig ? `\n中強度 ${g.imMod ?? 0}・高強度 ${g.imVig}` : ''}`, bar: Math.min(1, week / 150) },
    g?.hr && (g.hr.rest || g.hr.avg)
      ? { k: 'hr', v: String(g.hr.rest ?? g.hr.avg), unit: 'bpm', sub: [g.hr.rest && '靜止心率', [g.hr.avg && `平均 ${g.hr.avg}`, g.hr.max && `最高 ${g.hr.max}`].filter(Boolean).join('・')].filter(Boolean).join('\n') }
      : { k: 'hr', v: '—', sub: '這天沒有資料' },
    g?.kcal && (g.kcal.active != null || g.kcal.bmr != null)
      ? { k: 'kcal', v: fmt((g.kcal.active ?? 0) + (g.kcal.bmr ?? 0)), unit: 'kcal', sub: `活動 ${fmt(g.kcal.active ?? 0)}・靜態 ${fmt(g.kcal.bmr ?? 0)}` }
      : { k: 'kcal', v: '—', sub: '這天沒有資料' },
  ]

  return (
    <section className="block" {...swipe.handlers}>
      <div className="sec-row">
        <h2 className="sec">Garmin 健康數據</h2>
        <NavArrows label={`${md(date)}（${WD[parseISO(date).getDay()]}）`} onPrev={date > first ? () => swipe.move(-1) : undefined} onNext={date < todayISO() ? () => swipe.move(1) : undefined} />
      </div>
      <div className="gm-grid" ref={swipe.ref}>
        {tiles.map((x) => (
          <button className={`gm-tile gm-${x.k}`} key={x.k} onClick={() => setOpen(x.k)}>
            <small>{META[x.k].label === '靜止心率' ? '心率' : META[x.k].label}</small>
            <b>{x.v}{x.unit && <span>{x.unit}</span>}</b>
            {x.spark ? <BbSpark days={last7.map((d) => all[d]?.bb)} /> : x.bar != null && <i className="gm-bar"><i style={{ width: `${Math.max(0, Math.min(1, x.bar)) * 100}%` }} /></i>}
            {x.sub && <p>{x.sub}</p>}
          </button>
        ))}
      </div>
      <p className="gm-note">左右滑動看前後天，點卡片看一天、七天、一個月、一年的圖表。Garmin 的卡路里只供參考，可多吃的熱量仍依步數與運動計算。</p>
      {open && <GarminDetail k={open} all={all} date={date} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** 卡片上的小曲線：最近 7 天身體能量（最高～最低的範圍 + 當天最後的數值） */
function BbSpark({ days }: { days: (GarminDay['bb'] | undefined)[] }) {
  const W = 120, H = 30, n = days.length
  const x = (i: number) => (i / (n - 1)) * W
  const y = (v: number) => H - (v / 100) * H
  const pts = days.map((b, i) => ({ i, b })).filter((p) => p.b && p.b.hi != null && p.b.lo != null) as { i: number; b: { hi: number; lo: number; now?: number } }[]
  if (pts.length < 2) return <i className="gm-bar"><i style={{ width: `${days[n - 1]?.now ?? 0}%` }} /></i>
  const band = pts.map((p) => `${x(p.i)},${y(p.b.hi)}`).join(' ') + ' ' + [...pts].reverse().map((p) => `${x(p.i)},${y(p.b.lo)}`).join(' ')
  const line = pts.filter((p) => p.b.now != null).map((p) => `${x(p.i)},${y(p.b.now!)}`).join(' ')
  return (
    <svg className="gm-spark" viewBox={`-2 -2 ${W + 4} ${H + 4}`} preserveAspectRatio="none" aria-hidden>
      <polygon points={band} fill="#98AF92" opacity=".22" />
      <polyline points={line} fill="none" stroke="#7E9A78" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** 數值太接近的標記交錯放在刻度上下，避免文字重疊 */
function spread<T extends { v: number }>(marks: T[], gap: number): (T & { up: boolean })[] {
  let lastDown = -Infinity, lastUp = -Infinity
  return [...marks].sort((a, b) => a.v - b.v).map((m) => {
    if (m.v - lastDown >= gap) { lastDown = m.v; return { ...m, up: false } }
    if (m.v - lastUp >= gap) { lastUp = m.v; return { ...m, up: true } }
    lastDown = m.v; return { ...m, up: false }
  })
}

/** 睡眠長條的提示文字（分鐘） */
function sleepTip(min?: number, deep?: number, light?: number, rem?: number, awake?: number, score?: number, q?: string): string[] {
  return [
    score != null ? `睡眠分數 ${score}${q ? `・${QUAL[q] ?? ''}` : ''}` : '',
    min != null ? `睡眠 ${hmLong(min)}` : '',
    [deep != null && `深眠 ${hm(deep)}`, light != null && `淺眠 ${hm(light)}`].filter(Boolean).join('・'),
    [rem != null && `REM ${hm(rem)}`, awake != null && `清醒 ${hm(awake)}`].filter(Boolean).join('・'),
  ]
}

type Pt = { key: string; label: string; v?: number; range?: [number, number]; a?: number; b?: number; sd?: number; sl?: number; sr?: number; sw?: number; score?: number; tip: string[] }

/** 依區間整理圖表資料（年＝每月平均；熱血時間＝每月加總） */
function series(k: K, all: Record<string, GarminDay>, date: string, range: Exclude<Range, 'day'>): Pt[] {
  const one = (d: string, label: string): Pt => {
    const g = all[d]
    const p: Pt = { key: d, label, tip: [] }
    if (!g) return p
    if (k === 'bb' && g.bb?.hi != null && g.bb.lo != null) { p.range = [g.bb.lo, g.bb.hi]; p.tip = [`最高 ${g.bb.hi}・最低 ${g.bb.lo}`, g.bb.chg != null ? `充電 +${g.bb.chg}・消耗 −${g.bb.drn ?? 0}` : ''] }
    if (k === 'sleep' && g.sleep) {
      const z = g.sleep, h = (m?: number) => (m != null ? Math.round((m / 60) * 100) / 100 : undefined)
      p.sd = h(z.deep); p.sl = h(z.light); p.sr = h(z.rem); p.sw = h(z.awake); p.score = z.score
      p.v = h(z.min ?? (z.deep ?? 0) + (z.light ?? 0) + (z.rem ?? 0))
      p.tip = sleepTip(z.min, z.deep, z.light, z.rem, z.awake, z.score, z.q)
    }
    if (k === 'stress' && g.stress != null) { p.v = g.stress; p.tip = [`平均 ${g.stress}（${stressLabel(g.stress)}）`, g.stressMax ? `最高 ${g.stressMax}` : ''] }
    if (k === 'im' && g.im != null) { p.v = g.im; p.tip = [`${g.im} 分鐘`, g.imVig ? `中強度 ${g.imMod ?? 0}・高強度 ${g.imVig}` : ''] }
    if (k === 'hr' && g.hr?.rest) { p.v = g.hr.rest; p.tip = [`靜止 ${g.hr.rest} bpm`, [g.hr.avg && `平均 ${g.hr.avg}`, g.hr.max && `最高 ${g.hr.max}`].filter(Boolean).join('・')] }
    if (k === 'kcal' && g.kcal) { p.a = g.kcal.active ?? 0; p.b = g.kcal.bmr ?? 0; p.v = p.a + p.b; p.tip = [`共 ${fmt(p.v)} kcal`, `活動 ${fmt(p.a)}・靜態 ${fmt(p.b)}`] }
    return p
  }
  if (range !== 'year') {
    const n = range === 'week' ? 7 : 30
    return Array.from({ length: n }, (_, i) => {
      const d = addDays(date, i - n + 1)
      return one(d, range === 'week' ? WD[parseISO(d).getDay()] : String(+d.slice(8)))
    })
  }
  // 一年：12 個月
  const y0 = +date.slice(0, 4), m0 = +date.slice(5, 7)
  return Array.from({ length: 12 }, (_, i) => {
    const t = new Date(y0, m0 - 12 + i, 1)
    const ym = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`
    const pts = Object.keys(all).filter((d) => d.startsWith(ym) && d <= date).map((d) => one(d, ''))
    const avg = (f: (p: Pt) => number | undefined) => { const v = pts.map(f).filter((x): x is number => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : undefined }
    const p: Pt = { key: ym, label: `${t.getMonth() + 1}月`, tip: [] }
    if (k === 'bb') { const lo = avg((q) => q.range?.[0]), hi = avg((q) => q.range?.[1]); if (lo != null && hi != null) { p.range = [lo, hi]; p.tip = [`平均最高 ${hi}・平均最低 ${lo}`] } }
    else if (k === 'im') { const v = pts.map((q) => q.v).filter((x): x is number => x != null); if (v.length) { p.v = v.reduce((s, x) => s + x, 0); p.tip = [`共 ${p.v} 分鐘`, `平均每週 ${Math.round((p.v / v.length) * 7)} 分鐘`] } }
    else if (k === 'kcal') { p.a = avg((q) => q.a); p.b = avg((q) => q.b); if (p.a != null || p.b != null) { p.v = (p.a ?? 0) + (p.b ?? 0); p.tip = [`平均每天 ${fmt(p.v)} kcal`, `活動 ${fmt(p.a ?? 0)}・靜態 ${fmt(p.b ?? 0)}`] } }
    else if (k === 'sleep') {
      const af = (f: (q: Pt) => number | undefined) => { const v = pts.map(f).filter((x): x is number => x != null); return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 100) / 100 : undefined }
      p.sd = af((q) => q.sd); p.sl = af((q) => q.sl); p.sr = af((q) => q.sr); p.sw = af((q) => q.sw); p.v = af((q) => q.v); p.score = avg((q) => q.score)
      if (p.v != null) { const mm = (x?: number) => (x != null ? x * 60 : undefined); p.tip = ['每晚平均', ...sleepTip(mm(p.v), mm(p.sd), mm(p.sl), mm(p.sr), mm(p.sw), p.score)] }
    }
    else { p.v = avg((q) => q.v); if (p.v != null) p.tip = [`平均 ${p.v}${k === 'hr' ? ' bpm' : ''}`] }
    if (p.tip.length) p.tip.push(`${pts.filter((q) => q.tip.length).length} 天有資料`)
    return p
  })
}

function DetailTip({ active, payload }: { active?: boolean; payload?: { payload: Pt }[] }) {
  const p = payload?.[0]?.payload
  if (!active || !p || !p.tip.length) return null
  return (
    <div className="chart-tip">
      <b>{p.key.length === 7 ? `${p.key.slice(0, 4)} 年 ${+p.key.slice(5)} 月` : fmtDate(p.key)}</b>
      {p.tip.filter(Boolean).map((t, i) => <div key={i}>{t}</div>)}
    </div>
  )
}

function GarminDetail({ k, all, date, onClose }: { k: K; all: Record<string, GarminDay>; date: string; onClose: () => void }) {
  const [range, setRange] = useState<Range>('day')
  const m = META[k]
  const data = range === 'day' ? [] : series(k, all, date, range)
  const has = data.some((p) => p.tip.length)
  const max = k === 'bb' || k === 'stress' ? 100 : undefined
  const hrVals = k === 'hr' ? data.map((p) => p.v).filter((v): v is number => v != null) : []
  return (
    <Sheet title={k === 'hr' ? '心率' : m.label} onClose={onClose}>
      <Seg label="區間" value={range} onChange={setRange} options={[{ v: 'day', label: '一天' }, { v: 'week', label: '七天' }, { v: 'month', label: '一個月' }, { v: 'year', label: '一年' }]} />
      {range === 'day' ? (
        <DayView k={k} g={all[date]} date={date} week={weekIm(all, date)} />
      ) : has ? (
        <div className="gm-chart">
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 14, right: 6, left: -18, bottom: 0 }} barCategoryGap={range === 'month' ? '18%' : '28%'}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} interval={range === 'month' ? 4 : 0} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} tickFormatter={k === 'sleep' ? (v: number) => `${v}h` : undefined} allowDecimals={k !== 'sleep'} domain={max ? [0, max] : k === 'hr' && hrVals.length ? [Math.max(0, Math.min(...hrVals) - 8), Math.max(...hrVals) + 5] : [0, 'auto']} allowDataOverflow={k === 'hr'} />
              <Tooltip content={<DetailTip />} cursor={{ fill: 'var(--track)', opacity: 0.5 }} wrapperStyle={{ outline: 'none', zIndex: 5 }} />
              {k === 'im' && range === 'week' && <ReferenceLine y={150 / 7} stroke="var(--muted)" strokeDasharray="4 4" />}
              {k === 'bb' ? (
                <Bar dataKey="range" fill={m.color} radius={4} isAnimationActive={false} />
              ) : k === 'sleep' ? (
                (['sd', 'sl', 'sr', 'sw'] as const).map((key, i) => <Bar key={key} dataKey={key} stackId="s" fill={STAGE.find((x) => x.st === (['deep', 'light', 'rem', 'awake'] as Stage[])[i])!.color} radius={i === 3 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />)
              ) : k === 'kcal' ? (
                [<Bar key="b" dataKey="b" stackId="k" fill="#E6CDB5" isAnimationActive={false} />, <Bar key="a" dataKey="a" stackId="k" fill={m.color} radius={[4, 4, 0, 0]} isAnimationActive={false} />]
              ) : (
                <Bar dataKey="v" fill={m.color} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {k === 'stress' && data.map((p) => <Cell key={p.key} fill={p.v != null ? stressColor(p.v) : m.color} />)}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="empty">這段期間還沒有資料。</p>}
      {range !== 'day' && <Legend k={k} />}
      {range !== 'day' && <Summary k={k} data={data} range={range} />}
    </Sheet>
  )
}

function Legend({ k }: { k: K }) {
  if (k === 'bb') return <p className="gm-legend"><i style={{ background: '#98AF92' }} />每根長條是當天最低到最高的能量範圍</p>
  if (k === 'kcal') return <p className="gm-legend"><i style={{ background: '#D2A17D' }} />活動<i style={{ background: '#E6CDB5' }} />靜態（基礎代謝）</p>
  if (k === 'stress') return <p className="gm-legend"><i style={{ background: STRESS_C.rest }} />休息 0–25<i style={{ background: STRESS_C.low }} />低 26–50<i style={{ background: STRESS_C.med }} />中 51–75<i style={{ background: STRESS_C.high }} />高 76–100</p>
  if (k === 'sleep') return <p className="gm-legend center">{(['deep', 'light', 'rem', 'awake'] as Stage[]).map((st) => { const x = STAGE.find((y) => y.st === st)!; return <span key={st}><i style={{ background: x.color }} />{x.label}</span> })}</p>
  if (k === 'im') return <p className="gm-legend">目標每週 150 分鐘（虛線約每天 21 分鐘）</p>
  return null
}

const avg0 = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length

function Summary({ k, data, range }: { k: K; data: Pt[]; range: Range }) {
  const vs = data.map((p) => (k === 'bb' ? p.range?.[1] : p.v)).filter((v): v is number => v != null)
  if (!vs.length) return null
  const avg = Math.round(vs.reduce((s, v) => s + v, 0) / vs.length)
  const items: [string, string][] =
    k === 'im' ? [['合計', `${vs.reduce((s, v) => s + v, 0)} 分鐘`], [range === 'year' ? '每月平均' : '每天平均', `${avg} 分鐘`]]
    : k === 'bb' ? [['平均最高', String(avg)], ['平均最低', String(Math.round(data.map((p) => p.range?.[0]).filter((v): v is number => v != null).reduce((s, v, _, a) => s + v / a.length, 0)))]]
    : k === 'sleep' ? [['平均睡眠', hmLong(avg0(vs) * 60)], ['最長', hm(Math.max(...vs) * 60)], ['平均分數', (() => { const sc = data.map((p) => p.score).filter((v): v is number => v != null); return sc.length ? String(Math.round(avg0(sc))) : '—' })()]]
    : k === 'kcal' ? [['每天平均', `${fmt(avg)} kcal`], ['最高', `${fmt(Math.max(...vs))} kcal`]]
    : [['平均', `${avg}${k === 'hr' ? ' bpm' : ''}`], ['最高', String(Math.max(...vs))], ['最低', String(Math.min(...vs))]]
  return <div className="stat-row gm-sum">{items.map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</div>
}

/** 一天的細節 */
function DayView({ k, g, date, week }: { k: K; g?: GarminDay; date: string; week: number }) {
  if (!g) return <p className="empty">{fmtDate(date)} 沒有 Garmin 資料。</p>
  if (k === 'bb') {
    const b = g.bb
    if (!b || (b.hi == null && b.now == null)) return <p className="empty">這天沒有身體能量資料。</p>
    const marks = [b.lo != null && { v: b.lo, t: '最低' }, b.wake != null && { v: b.wake, t: '起床' }, b.hi != null && { v: b.hi, t: '最高' }, b.now != null && { v: b.now, t: date === todayISO() ? '目前' : '結束' }].filter(Boolean) as { v: number; t: string }[]
    return (
      <div className="gm-day">
        <div className="gm-big"><b>{b.now ?? b.hi}</b><span>{date === todayISO() ? '目前能量' : '當天結束時'}</span></div>
        <div className="gm-scale">
          <i className="gm-band" style={{ left: `${b.lo ?? 0}%`, width: `${(b.hi ?? b.now ?? 0) - (b.lo ?? 0)}%` }} />
          {spread(marks, 14).map((x) => <span key={x.t} className={`gm-mark${x.up ? ' up' : ''}`} style={{ left: `${x.v}%` }}><em>{x.v}</em><small>{x.t}</small></span>)}
        </div>
        <div className="gm-scale-ax bb"><span>0</span><span>50</span><span>100</span></div>
        <div className="stat-row gm-sum"><div><small>充電</small><b>+{b.chg ?? 0}</b></div><div><small>消耗</small><b>−{b.drn ?? 0}</b></div><div><small>範圍</small><b>{b.lo ?? '—'}–{b.hi ?? '—'}</b></div></div>
        <p className="gm-note">athletedata 只提供每天的最高、最低、起床和最後數值，沒有每幾分鐘一筆的紀錄，所以無法畫出 Garmin App 那種一整天的能量曲線。卡片上的小曲線和「七天」以上的圖表，是用每天的數值畫的趨勢。</p>
      </div>
    )
  }
  if (k === 'sleep') return <SleepDay g={g} date={date} />
  if (k === 'stress') {
    const d = g.stressDur
    const tot = d ? (d.rest ?? 0) + (d.low ?? 0) + (d.med ?? 0) + (d.high ?? 0) : 0
    return (
      <div className="gm-day">
        <div className="gm-big"><b>{g.stress ?? '—'}</b><span>{g.stress != null ? `平均壓力・${stressLabel(g.stress)}` : '平均壓力'}</span></div>
        {tot > 0 && d && (
          <>
            <div className="gm-stack">{(['rest', 'low', 'med', 'high'] as const).map((s) => (d[s] ? <i key={s} style={{ width: `${(d[s]! / tot) * 100}%`, background: STRESS_C[s] }} /> : null))}</div>
            <div className="gm-rows">{([['rest', '休息'], ['low', '低'], ['med', '中'], ['high', '高']] as const).map(([s, t]) => <div key={s}><i style={{ background: STRESS_C[s] }} />{t}<b>{hmLong(d[s] ?? 0)}</b></div>)}</div>
          </>
        )}
        {g.stressMax && <p className="gm-note">當天最高壓力 {g.stressMax}</p>}
      </div>
    )
  }
  if (k === 'im') return (
    <div className="gm-day">
      <div className="gm-big"><b>{g.im ?? 0}</b><span>分鐘熱血時間</span></div>
      <div className="stat-row gm-sum"><div><small>中強度</small><b>{g.imMod ?? 0} 分</b></div><div><small>高強度</small><b>{g.imVig ?? 0} 分</b></div><div><small>本週累計</small><b>{week} / 150</b></div></div>
      <i className="gm-bar lg"><i style={{ width: `${Math.min(100, (week / 150) * 100)}%`, background: '#9DBFC5' }} /></i>
      <p className="gm-note">Garmin 算法：中強度分鐘 + 高強度分鐘 × 2。</p>
    </div>
  )
  if (k === 'hr') {
    const h = g.hr
    if (!h) return <p className="empty">這天沒有心率資料。</p>
    const lo = Math.min(h.min ?? h.rest ?? 50, 50), hi = Math.max(h.max ?? 120, 120)
    const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
    const marks = [h.min && { v: h.min, t: '最低' }, h.rest && { v: h.rest, t: '靜止' }, h.avg && { v: h.avg, t: '平均' }, h.max && { v: h.max, t: '最高' }].filter(Boolean) as { v: number; t: string }[]
    return (
      <div className="gm-day">
        <div className="gm-big"><b>{h.rest ?? h.avg}</b><span>bpm {h.rest ? '靜止心率' : '平均心率'}</span></div>
        <div className="gm-scale hr">
          {h.min && h.max && <i className="gm-band" style={{ left: pos(h.min), width: `calc(${pos(h.max)} - ${pos(h.min)})` }} />}
          {spread(marks, ((hi - lo) * 14) / 100).map((x) => <span key={x.t} className={`gm-mark${x.up ? ' up' : ''}`} style={{ left: pos(x.v) }}><em>{x.v}</em><small>{x.t}</small></span>)}
        </div>
        <div className="gm-scale-ax"><span>{lo}</span><span>{hi} bpm</span></div>
      </div>
    )
  }
  const c = g.kcal
  if (!c) return <p className="empty">這天沒有卡路里資料。</p>
  const tot = (c.active ?? 0) + (c.bmr ?? 0)
  return (
    <div className="gm-day">
      <div className="gm-big"><b>{fmt(tot)}</b><span>kcal 總消耗</span></div>
      <div className="gm-stack"><i style={{ width: `${((c.bmr ?? 0) / (tot || 1)) * 100}%`, background: '#E6CDB5' }} /><i style={{ width: `${((c.active ?? 0) / (tot || 1)) * 100}%`, background: '#D2A17D' }} /></div>
      <div className="gm-rows"><div><i style={{ background: '#E6CDB5' }} />靜態（基礎代謝）<b>{fmt(c.bmr ?? 0)} kcal</b></div><div><i style={{ background: '#D2A17D' }} />活動<b>{fmt(c.active ?? 0)} kcal</b></div></div>
      <p className="gm-note">只供參考：App 的「可多吃熱量」仍依步數與運動計算，避免重複計算。</p>
    </div>
  )
}

const STAGE: { st: Stage; label: string; color: string }[] = [
  { st: 'awake', label: '清醒', color: '#E4B9A8' },
  { st: 'rem', label: 'REM', color: '#C3A9D4' },
  { st: 'light', label: '淺眠', color: '#A8ACCF' },
  { st: 'deep', label: '深眠', color: '#6F78A8' },
]

function SleepDay({ g, date }: { g: GarminDay; date: string }) {
  const s = g.sleep
  const [stages, setStages] = useState<SleepStages | null | 'loading'>('loading')
  useEffect(() => {
    let live = true
    setStages('loading')
    fetchSleepStages(date).then((r) => live && setStages(r))
    return () => { live = false }
  }, [date])
  if (!s) return <p className="empty">這天沒有睡眠資料（睡眠算在起床那天）。</p>
  return (
    <div className="gm-day">
      <div className="gm-big"><b>{s.score ?? '—'}</b><span>睡眠分數{s.q ? `・${QUAL[s.q] ?? ''}` : ''}</span></div>
      {stages === 'loading' ? <p className="gm-note">讀取睡眠階段中…</p> : stages ? <Hypnogram st={stages} date={date} min={s.min} /> : null}
      <div className="gm-rows">
        <div><i style={{ background: 'transparent' }} />睡眠時間<b>{s.min ? hmLong(s.min) : '—'}</b></div>
        {STAGE.map((row) => { const v = row.st === 'awake' ? s.awake : s[row.st]; return v != null ? <div key={row.st}><i style={{ background: row.color }} />{row.label}<b>{hmLong(v)}</b></div> : null })}
      </div>
    </div>
  )
}

/** 時段名稱＋12 小時制，例如「凌晨 1 時」 */
function zhHour(h: number) {
  const p = h < 5 ? '凌晨' : h < 8 ? '清晨' : h < 12 ? '上午' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上'
  const n = h % 12 === 0 ? 12 : h % 12
  return `${p}${n}時`
}

/** 睡眠時間軸（健康 App 樣式：各階段一列，圓角色塊浮在列中，階段之間有淡色連線） */
function Hypnogram({ st, date, min }: { st: SleepStages; date: string; min?: number }) {
  const t0 = st.segs[0].s, t1 = st.segs[st.segs.length - 1].e, span = t1 - t0
  const W = 320, L = 0, R = 0, ROW = 46, TOP = 0, AX = 22, SE = 22
  const H = TOP + ROW * 4
  const plotW = W - L - R
  const ROWS: Stage[] = ['awake', 'rem', 'light', 'deep']
  const rowOf = (k: Stage) => ROWS.indexOf(k)
  const BH = 20
  const yMid = (k: Stage) => TOP + rowOf(k) * ROW + ROW * 0.58
  const xOf = (t: number) => L + ((t - t0) / span) * plotW
  const color = Object.fromEntries(STAGE.map((x) => [x.st, x.color])) as Record<Stage, string>
  const label = Object.fromEntries(STAGE.map((x) => [x.st, x.label])) as Record<Stage, string>
  // 每 2 小時一條刻度
  const ticks: { t: number; h: number }[] = []
  const firstHour = Math.ceil((t0 + st.offset) / 3600) * 3600 - st.offset
  for (let t = firstHour; t <= t1; t += 7200) ticks.push({ t, h: new Date((t + st.offset) * 1000).getUTCHours() })
  const bed = Math.round(span / 60)
  const hhmm = (t: number) => { const d = new Date((t + st.offset) * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` }
  const segs = st.segs
  return (
    <div className="gm-hyp">
      <div className="gm-hyp-head">
        <div><small>床上時間</small><b>{Math.floor(bed / 60)}<span>小時</span>{bed % 60}<span>分鐘</span></b></div>
        {min != null && <div><small>睡眠時間</small><b>{Math.floor(min / 60)}<span>小時</span>{min % 60}<span>分鐘</span></b></div>}
      </div>
      <p className="gm-hyp-date">{+date.slice(0, 4)}年{+date.slice(5, 7)}月{+date.slice(8)}日</p>
      <svg viewBox={`0 0 ${W} ${H + AX + SE}`} role="img" aria-label="睡眠階段時間軸">
        <rect x="0.5" y="0.5" width={W - 1} height={H} fill="none" stroke="var(--line)" />
        {ROWS.map((k, i) => (
          <g key={k}>
            {i > 0 && <line x1="0" x2={W} y1={TOP + i * ROW} y2={TOP + i * ROW} stroke="var(--line)" />}
            <text x="7" y={TOP + i * ROW + 14} fontSize="10.5" fill="var(--muted)">{label[k]}</text>
          </g>
        ))}
        {ticks.map(({ t, h }) => (
          <g key={t}>
            <line x1={xOf(t)} x2={xOf(t)} y1="0" y2={H + AX} stroke="var(--line)" strokeDasharray="3 3" />
            {xOf(t) < W - 46 && <text x={xOf(t) + 4} y={H + 15} fontSize="10" fill="var(--muted)" opacity=".8">{zhHour(h)}</text>}
          </g>
        ))}
        {/* 階段之間的連線 */}
        {segs.slice(1).map((x, i) => {
          const p = segs[i]
          if (x.s - p.e > 180 || p.st === x.st) return null
          const xa = xOf(x.s), y1 = Math.min(yMid(p.st), yMid(x.st)), y2 = Math.max(yMid(p.st), yMid(x.st))
          const id = `gl${i}`
          const topSt = yMid(p.st) < yMid(x.st) ? p.st : x.st, botSt = topSt === p.st ? x.st : p.st
          return (
            <g key={id}>
              <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color[topSt]} /><stop offset="1" stopColor={color[botSt]} /></linearGradient></defs>
              <rect x={xa - 2.5} y={y1} width="5" height={y2 - y1} rx="2.5" fill={`url(#${id})`} opacity=".35" />
            </g>
          )
        })}
        {/* 入睡與起床時間 */}
        <line x1="0.5" x2="0.5" y1={H} y2={H + AX + 6} stroke="var(--muted)" />
        <line x1={W - 0.5} x2={W - 0.5} y1={H} y2={H + AX + 6} stroke="var(--muted)" />
        <text x="0" y={H + AX + SE - 3} fontSize="11" fill="var(--text)">入睡 <tspan fontWeight="600">{hhmm(t0)}</tspan></text>
        <text x={W} y={H + AX + SE - 3} fontSize="11" fill="var(--text)" textAnchor="end">起床 <tspan fontWeight="600">{hhmm(t1)}</tspan></text>
        {segs.map((x, i) => {
          const xa = xOf(x.s), w = Math.max(2.5, xOf(x.e) - xa)
          return <rect key={i} x={xa} y={yMid(x.st) - BH / 2} width={w} height={BH} rx={Math.min(4, w / 2)} fill={color[x.st]} stroke="var(--card)" strokeWidth="1" />
        })}
      </svg>
      <p className="gm-legend center">{['deep', 'light', 'rem', 'awake'].map((k) => <span key={k}><i style={{ background: color[k as Stage] }} />{label[k as Stage]}</span>)}</p>
    </div>
  )
}
