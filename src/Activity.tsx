import { useEffect, useRef, useState } from 'react'
import { fetchGarminSteps, garminAvailable, garminGranted } from './garmin'
import type { useStore } from './store'
import type { GarminDay } from './types'
import { ACTIVITIES } from './exercise-data'
import { addDays, fmtDate, parseISO, sortedWeights, todayISO, uid } from './util'
import { dayActivity, STEP_BASELINE } from './activity'
import { friendlyError, maxImages, readSteps, type StepRead } from './ai'
import { extractFrames } from './video'
import { ask, toast } from './dialogs'
import { Icon } from './icons'
import { Bar, DateButton, NavArrows, PageHead, Seg, Sheet, dateLabel, fmt, useSwipeNav } from './ui'

type Store = ReturnType<typeof useStore>
type Range = 'week' | 'month' | 'quarter'
/** 這次開啟 App 是否已經自動同步過 Garmin */
let syncedOnce = false
const fmtShort = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`

export default function Activity({ store }: { store: Store }) {
  const { data, update } = store
  const p = data.profile!
  const kg = sortedWeights(data.weights).pop()?.kg ?? p.goalWeight
  const goal = p.stepGoal ?? 8000
  const [date, setDate] = useState(todayISO())
  const [range, setRange] = useState<Range>('week')
  const [sheet, setSheet] = useState<'import' | 'manual' | 'exercise' | null>(null)

  // Garmin（athletedata 連接器）：允許過就開頁自動同步，否則按按鈕時才詢問
  const [garmin, setGarmin] = useState<'off' | 'idle' | 'busy'>('off')
  const syncGarmin = async (quiet = false) => {
    setGarmin('busy')
    const r = await fetchGarminSteps(14)
    setGarmin('idle')
    if (!r.ok) { if (!quiet || r.code === 'parse') toast(r.message); return }
    const n = new Set([...Object.keys(r.days), ...Object.keys(r.health)]).size
    if (n) update((d) => ({ ...d, steps: { ...d.steps, ...r.days }, garmin: { ...d.garmin, ...r.health } }))
    if (!quiet) toast(n ? `已從 Garmin 同步 ${n} 天資料${r.sleepError ? `（${r.sleepError}）` : ''}` : 'Garmin 最近 14 天沒有資料')
  }
  useEffect(() => {
    let live = true
    garminAvailable().then(async (ok) => {
      if (!live || !ok) return
      setGarmin('idle')
      if (!syncedOnce && (await garminGranted())) { syncedOnce = true; if (live) syncGarmin(true) }
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const a = dayActivity(data, date, kg)
  const st = data.steps?.[date]
  const exs = data.exercises.filter((e) => e.date === date)
  const isToday = date === todayISO()

  // 統計區間（可以左右滑動看前後幾期）
  const days = range === 'week' ? 7 : range === 'month' ? 30 : 91
  const [offset, setOffset] = useState(0)
  const end = addDays(todayISO(), -days * offset)
  const list = Array.from({ length: days }, (_, i) => addDays(end, i - days + 1))
  const firstStep = Object.keys(data.steps ?? {}).concat(data.exercises.map((e) => e.date)).sort()[0] ?? todayISO()
  const canPrev = list[0] > firstStep
  const swipe = useSwipeNav((n) => {
    if (n > 0 ? offset === 0 : !canPrev) return false
    setOffset(offset - n); setTip(null); return true
  })
  const [tip, setTip] = useState<number | null>(null)
  const periodLabel = offset === 0 ? (range === 'week' ? '最近 7 天' : range === 'month' ? '最近 30 天' : '最近三個月') : `${fmtShort(list[0])} – ${fmtShort(list[list.length - 1])}`
  const stepsOf = (d: string) => data.steps?.[d]?.steps ?? 0
  const totSteps = list.reduce((s, d) => s + stepsOf(d), 0)
  const logged = list.filter((d) => stepsOf(d) > 0).length
  const totKcal = list.reduce((s, d) => s + dayActivity(data, d, kg).total, 0)
  // 近三月以週為單位
  const bars = range === 'quarter'
    ? Array.from({ length: 13 }, (_, w) => {
        const ds = list.slice(w * 7, w * 7 + 7)
        const n = ds.filter((d) => stepsOf(d) > 0).length
        return { key: ds[0], label: `${+ds[0].slice(5, 7)}/${+ds[0].slice(8)}`, v: n ? ds.reduce((s, d) => s + stepsOf(d), 0) / n : 0, hit: false }
      })
    : list.map((d) => ({ key: d, label: range === 'week' ? '日一二三四五六'[parseISO(d).getDay()] : String(+d.slice(8)), v: stepsOf(d), hit: stepsOf(d) >= goal }))
  // 點長條時的小對話框內容
  const tipInfo = (i: number) => {
    if (range === 'quarter') {
      const ds = list.slice(i * 7, i * 7 + 7)
      return { title: `${fmtShort(ds[0])} – ${fmtShort(ds[ds.length - 1])}`, lines: [`平均 ${fmt(bars[i].v)} 步／天`, `共 ${fmt(ds.reduce((s, d) => s + stepsOf(d), 0))} 步`, `消耗 ${fmt(ds.reduce((s, d) => s + dayActivity(data, d, kg).total, 0))} kcal`] }
    }
    const d = list[i], act = dayActivity(data, d, kg)
    return { title: fmtDate(d), lines: [`${fmt(act.steps)} 步${act.steps >= goal ? '・達標' : ''}`, `消耗 ${fmt(act.total)} kcal${act.ex ? `（含運動 ${fmt(act.ex)}）` : ''}`] }
  }

  const removeSteps = async () => {
    if (await ask(`刪除 ${fmtDate(date)} 的步數？`, '刪除')) update((d) => { const s = { ...d.steps }; delete s[date]; return { ...d, steps: s } })
  }
  const removeEx = async (id: string, name: string) => {
    if (await ask(`刪除「${name}」？`, '刪除')) update((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }))
  }

  return (
    <>
      <PageHead title="日常活動" en="Movement" right={<DateButton value={date} onChange={setDate} />} />

      <section className="hero-move">
        <Leaves />
        <div className="duo">
          <div><div className="label">步數</div><div className="big">{fmt(a.steps)}<span className="unit">步</span></div></div>
          <div className="vr" aria-hidden="true" />
          <div><div className="label">消耗熱量</div><div className="big">{fmt(a.total)}<span className="unit">kcal</span></div></div>
        </div>
        <div className="hero-bar"><Bar value={a.steps} max={goal} /></div>
        <div className="sub">
          目標 {fmt(goal)} 步・{a.steps >= goal ? '今天達標了！' : `還差 ${fmt(goal - a.steps)} 步`}
          {a.bonus > 0 && <span className="muted">・可多吃 {a.bonus} kcal</span>}
        </div>
      </section>

      {garmin !== 'off' && (
        <button className="btn-soft garmin-sync" disabled={garmin === 'busy'} onClick={() => { syncedOnce = true; syncGarmin() }}><Icon name="download" size={18} />{garmin === 'busy' ? '同步中…' : '從 Garmin 同步'}</button>
      )}
      <div className="btn-pair">
        <button className="btn-soft" onClick={() => setSheet('import')}><Icon name="image" size={18} />匯入步數</button>
        <button className="btn-line" onClick={() => setSheet('manual')}><Icon name="pencil" size={18} />手動輸入</button>
      </div>

      <section className="block">
        <div className="sec-row">
          <h2 className="sec">{isToday ? '今日活動紀錄' : '當日活動紀錄'}</h2>
          <button className="link-add" onClick={() => setSheet('exercise')}><Icon name="plus" size={16} />新增運動</button>
        </div>
        {st && (
          <div className="act">
            <span className="act-icon"><Icon name="walk" size={24} /></span>
            <div className="grow">
              <b>走路</b>
              <small>{fmt(st.steps)} 步{st.km ? `・${st.km} km` : ''}・{a.walk} kcal・{st.source === 'garmin' ? 'Garmin 同步' : st.source === 'screenshot' ? '截圖匯入' : '手動輸入'}</small>
            </div>
            <button className="icon-btn sm" onClick={removeSteps} aria-label="刪除步數"><Icon name="close" size={16} /></button>
          </div>
        )}
        {exs.map((e) => (
          <div className="act" key={e.id}>
            <span className="act-icon"><Icon name="dumbbell" size={24} /></span>
            <div className="grow"><b>{e.name}</b><small>{e.minutes ? `${e.minutes} min・` : ''}{e.kcal} kcal</small></div>
            <button className="icon-btn sm" onClick={() => removeEx(e.id, e.name)} aria-label={`刪除 ${e.name}`}><Icon name="close" size={16} /></button>
          </div>
        ))}
        {!st && !exs.length && <p className="empty">還沒有紀錄。用健康 App 或 Garmin 的截圖、螢幕錄影匯入最快。</p>}
      </section>

      {data.garmin && <GarminCard all={data.garmin} date={date} />}

      <section className="block">
        <h2 className="sec">活動統計</h2>
        <Seg label="統計區間" value={range} onChange={(v) => { setRange(v); setOffset(0); setTip(null) }} options={[{ v: 'week', label: '本週' }, { v: 'month', label: '本月' }, { v: 'quarter', label: '近三月' }]} />
        <div className="act-swipe" ref={swipe.ref} {...swipe.handlers}>
        <div className="act-period"><NavArrows label={periodLabel} onPrev={canPrev ? () => swipe.move(-1) : undefined} onNext={offset > 0 ? () => swipe.move(1) : undefined} /></div>
        <div className="stat-row">
          <div><small>總步數</small><b>{fmt(totSteps)}<span>步</span></b></div>
          <div><small>平均每日</small><b>{fmt(logged ? totSteps / logged : 0)}<span>步</span></b></div>
          <div><small>消耗熱量</small><b>{fmt(totKcal)}<span>kcal</span></b></div>
        </div>
        <StepBars bars={bars} goal={goal} tip={tip} onTip={setTip} info={tip != null ? tipInfo(tip) : null} />
        </div>
      </section>

      <p className="note">
        每天約 {fmt(STEP_BASELINE)} 步的日常走動已算在每日消耗裡；超過的部分和運動，會依「我的 → 個人資料與目標」設定的比例加回可吃的熱量。
      </p>

      {sheet === 'import' && <StepImport store={store} onClose={() => setSheet(null)} />}
      {sheet === 'manual' && <StepManual store={store} date={date} onClose={() => setSheet(null)} />}
      {sheet === 'exercise' && <ExerciseAdd store={store} date={date} kg={kg} onClose={() => setSheet(null)} />}
    </>
  )
}

/** 背景的葉影裝飾 */
const QUAL: Record<string, string> = { EXCELLENT: '極佳', GOOD: '良好', FAIR: '尚可', POOR: '較差' }
const stressLabel = (v: number) => (v <= 25 ? '休息' : v <= 50 ? '低' : v <= 75 ? '中' : '高')
const hm = (min: number) => `${Math.floor(min / 60)} 小時 ${String(min % 60).padStart(2, '0')} 分`

/** Garmin 健康數據（身體能量、睡眠、壓力、熱血時間、心率、卡路里） */
function GarminCard({ all, date }: { all: Record<string, GarminDay>; date: string }) {
  const g = all[date]
  // 熱血時間是週目標（週一到週日，150 分鐘）
  const dow = (parseISO(date).getDay() + 6) % 7
  const week = Array.from({ length: dow + 1 }, (_, i) => all[addDays(date, i - dow)]?.im ?? 0).reduce((s, v) => s + v, 0)
  const tiles: { k: string; label: string; v: string; unit?: string; sub?: string; bar?: number }[] = []
  if (g?.bb && (g.bb.hi != null || g.bb.now != null)) tiles.push({ k: 'bb', label: '身體能量指標', v: String(g.bb.now ?? g.bb.hi), sub: [g.bb.hi != null && `最高 ${g.bb.hi}`, g.bb.lo != null && `最低 ${g.bb.lo}`].filter(Boolean).join('・') + (g.bb.chg != null ? `\n充電 +${g.bb.chg}・消耗 −${g.bb.drn ?? 0}` : ''), bar: (g.bb.now ?? g.bb.hi ?? 0) / 100 })
  if (g?.sleep) tiles.push({ k: 'sleep', label: '睡眠分數', v: g.sleep.score != null ? String(g.sleep.score) : '—', unit: g.sleep.q ? QUAL[g.sleep.q] ?? '' : '', sub: [g.sleep.min ? hm(g.sleep.min) : '', g.sleep.deep != null ? `深眠 ${hm(g.sleep.deep).replace(' 小時 ', ':').replace(' 分', '')}・REM ${hm(g.sleep.rem ?? 0).replace(' 小時 ', ':').replace(' 分', '')}` : ''].filter(Boolean).join('\n'), bar: (g.sleep.score ?? 0) / 100 })
  if (g?.stress != null) tiles.push({ k: 'stress', label: '平均壓力', v: String(g.stress), unit: stressLabel(g.stress), sub: '0–25 休息・26–50 低\n51–75 中・76–100 高', bar: g.stress / 100 })
  if (g?.im != null) tiles.push({ k: 'im', label: '熱血時間', v: String(g.im), unit: '分鐘', sub: `本週 ${week} / 150 分鐘${g.imVig ? `\n中強度 ${g.imMod ?? 0}・高強度 ${g.imVig}` : ''}`, bar: Math.min(1, week / 150) })
  if (g?.hr && (g.hr.rest || g.hr.avg)) tiles.push({ k: 'hr', label: '心率', v: String(g.hr.rest ?? g.hr.avg), unit: 'bpm', sub: [g.hr.rest && '靜止心率', [g.hr.avg && `平均 ${g.hr.avg}`, g.hr.max && `最高 ${g.hr.max}`].filter(Boolean).join('・')].filter(Boolean).join('\n') })
  if (g?.kcal && (g.kcal.active != null || g.kcal.bmr != null)) tiles.push({ k: 'kcal', label: '燃燒卡路里', v: fmt((g.kcal.active ?? 0) + (g.kcal.bmr ?? 0)), unit: 'kcal', sub: `活動 ${fmt(g.kcal.active ?? 0)}・靜態 ${fmt(g.kcal.bmr ?? 0)}` })
  return (
    <section className="block">
      <h2 className="sec">Garmin 健康數據</h2>
      {tiles.length ? (
        <div className="gm-grid">
          {tiles.map((x) => (
            <div className={`gm-tile gm-${x.k}`} key={x.k}>
              <small>{x.label}</small>
              <b>{x.v}{x.unit && <span>{x.unit}</span>}</b>
              {x.bar != null && <i className="gm-bar"><i style={{ width: `${Math.max(0, Math.min(1, x.bar)) * 100}%` }} /></i>}
              {x.sub && <p>{x.sub}</p>}
            </div>
          ))}
        </div>
      ) : <p className="empty">這天沒有 Garmin 數據。</p>}
      {g?.kcal && <p className="gm-note">Garmin 的卡路里只供參考；可多吃的熱量仍依步數與運動計算，避免重複計算。</p>}
    </section>
  )
}

function Leaves() {
  return (
    <svg className="leaves" viewBox="0 0 200 140" aria-hidden="true">
      <g fill="currentColor">
        <path d="M150 10c22 4 36 18 40 40-22-2-38-16-40-40z" />
        <path d="M120 30c18 8 26 22 24 42-18-6-28-20-24-42z" opacity=".7" />
        <path d="M170 60c16 8 24 22 22 40-16-6-26-20-22-40z" opacity=".8" />
        <path d="M100 0c14 10 18 24 12 40-12-10-16-24-12-40z" opacity=".5" />
      </g>
      <path d="M95 -5C130 30 160 60 205 110" stroke="currentColor" strokeWidth="1.2" fill="none" opacity=".6" />
    </svg>
  )
}

function StepBars({ bars, goal, tip, onTip, info }: { bars: { key: string; label: string; v: number; hit: boolean }[]; goal: number; tip: number | null; onTip: (i: number | null) => void; info: { title: string; lines: string[] } | null }) {
  const W = 320, H = 150, top = 10, bottom = 22, left = 30
  const max = Math.max(goal, ...bars.map((b) => b.v)) * 1.1
  const ticks = [0, max / 3, (max * 2) / 3].map((v) => Math.round(v / 1000) * 1000).filter((v, i, a) => a.indexOf(v) === i)
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max)
  const bw = (W - left) / bars.length
  const every = bars.length > 14 ? Math.ceil(bars.length / 8) : 1
  const tipX = tip != null ? ((left + tip * bw + bw / 2) / W) * 100 : 0
  return (
    <div className="bars-wrap" onClick={(e) => { if (!(e.target as Element).closest('.bar-hit')) onTip(null) }}>
    <svg className="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="每日步數長條圖，點長條看當天數字">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="grid" />
          <text x={left - 6} y={y(t) + 3} textAnchor="end" className="tick">{t >= 1000 ? `${t / 1000}k` : t}</text>
        </g>
      ))}
      <line x1={left} x2={W} y1={y(goal)} y2={y(goal)} className="goal" />
      {bars.map((b, i) => {
        const x = left + i * bw + bw * 0.2
        const h = b.v ? Math.max(2, y(0) - y(b.v)) : 0
        return (
          <g key={b.key}>
            {tip === i && <rect x={left + i * bw} y={top} width={bw} height={y(0) - top} className="bar-sel" />}
            {h > 0 && <rect x={x} y={y(0) - h} width={bw * 0.6} height={h} rx={Math.min(3, bw * 0.2)} className={(b.hit ? 'bar hit' : 'bar') + (tip === i ? ' on' : '')} />}
            {i % every === 0 && <text x={x + bw * 0.3} y={H - 6} textAnchor="middle" className="tick">{b.label}</text>}
            <rect x={left + i * bw} y={0} width={bw} height={H} className="bar-hit" onClick={() => onTip(tip === i ? null : i)} />
          </g>
        )
      })}
    </svg>
    {info && (
      <div className="bar-tip" style={{ left: `${Math.min(80, Math.max(20, tipX))}%` }} role="status">
        <b>{info.title}</b>
        {info.lines.map((l) => <span key={l}>{l}</span>)}
      </div>
    )}
    </div>
  )
}

function StepImport({ store, onClose }: { store: Store; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [res, setRes] = useState<{ days: StepRead[]; source: string; note: string } | null>(null)
  const [sel, setSel] = useState<boolean[]>([])
  const existing = store.data.steps ?? {}

  const run = async (file: File) => {
    setErr(''); setRes(null)
    try {
      let r: { days: StepRead[]; source: string; note: string }
      if (file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name)) {
        setBusy('擷取錄影畫面中…')
        const max = await maxImages()
        const frames = await extractFrames(file, max * 3, (d, t) => setBusy(`擷取錄影畫面中…（${d}/${t}）`))
        if (!frames.length) throw new Error('錄影裡沒有擷取到畫面，請換一段再試。')
        // 一次能傳的張數有限，長錄影分批（最多 3 批）再合併
        const batches = Array.from({ length: Math.ceil(frames.length / max) }, (_, i) => frames.slice(i * max, i * max + max))
        const merged = new Map<string, StepRead>()
        let source = '', note = ''
        for (let i = 0; i < batches.length; i++) {
          setBusy(batches.length > 1 ? `Claude 讀取中（第 ${i + 1}/${batches.length} 批），約 20–60 秒…` : 'Claude 讀取中，約 20–60 秒…')
          const part = await readSteps(batches[i], todayISO())
          for (const d of part.days) {
            const old = merged.get(d.date)
            if (!old || d.steps > old.steps) merged.set(d.date, d)
          }
          source ||= part.source
          note ||= part.note
        }
        r = { days: [...merged.values()], source, note }
      } else {
        setBusy('Claude 讀取中，約 10–40 秒…')
        r = await readSteps(file, todayISO())
      }
      r.days.sort((a, b) => b.date.localeCompare(a.date))
      setRes(r); setSel(r.days.map(() => true))
    } catch (e) { setErr(friendlyError(e)) }
    setBusy('')
  }
  const setSteps = (i: number, v: string) => setRes(res && { ...res, days: res.days.map((d, j) => (j === i ? { ...d, steps: Math.max(0, Math.round(Number(v.replace(/\D/g, '')) || 0)) } : d)) })
  const save = () => {
    if (!res) return
    const chosen = res.days.filter((_, i) => sel[i] && res.days[i].steps > 0)
    store.update((d) => ({ ...d, steps: { ...d.steps, ...Object.fromEntries(chosen.map((x) => [x.date, { steps: x.steps, ...(x.km ? { km: x.km } : {}), source: 'screenshot' as const }])) } }))
    toast(`已匯入 ${chosen.length} 天的步數`)
    onClose()
  }

  return (
    <Sheet title="匯入步數" onClose={onClose}>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f) }} />
      <input ref={videoRef} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f) }} />
      {!res && (
        <>
          <h3 className="sec">方法一：截圖（補一週）</h3>
          <ol className="steps-howto">
            <li><b>iPhone 健康 App</b>：瀏覽 → 活動 → 步數 → 選「週」，截圖。</li>
            <li><b>Garmin Connect</b>：「步數」卡片 → 切到「7 天」，截圖。</li>
          </ol>
          <h3 className="sec">方法二：螢幕錄影（一次補很多天）</h3>
          <ol className="steps-howto">
            <li><b>iPhone 健康 App</b>：步數 → 滑到最下面「顯示所有資料」，開始螢幕錄影，慢慢往下滑過想補的日期。</li>
            <li><b>Garmin Connect</b>：步數 → 切到「4 週」，開始錄影，左右切換每一週。</li>
            <li>錄 10–30 秒就好，每個畫面停留約 1 秒，讓數字清楚。</li>
          </ol>
          <p className="note">網頁 App 無法直接連到健康 App 或 Garmin，所以用截圖或錄影匯入。錄影只在手機上擷取畫面，只有擷取的畫面會傳給 Claude。</p>
          {busy ? (
            <button className="btn-dark" disabled>{busy}</button>
          ) : (
            <div className="btn-pair">
              <button className="btn-dark" onClick={() => fileRef.current?.click()}><Icon name="image" size={18} />選擇截圖</button>
              <button className="btn-dark" onClick={() => videoRef.current?.click()}><Icon name="video" size={18} />選擇錄影</button>
            </div>
          )}
        </>
      )}
      {err && <div className="alert">{err}</div>}
      {res && (
        <>
          {res.source && <p className="muted small">來源：{res.source}</p>}
          {res.days.length === 0 && <p>{res.note || '沒有讀到步數，請換一張截圖。'}</p>}
          {res.days.map((d, i) => (
            <label className="item" key={d.date}>
              <input type="checkbox" checked={sel[i]} onChange={(e) => setSel(sel.map((v, j) => (j === i ? e.target.checked : v)))} />
              <span className="grow">{dateLabel(d.date)}{existing[d.date] && <small className="muted">（取代 {fmt(existing[d.date].steps)} 步）</small>}</span>
              <input className="inline steps-in" inputMode="numeric" value={d.steps} onChange={(e) => setSteps(i, e.target.value)} aria-label={`${d.date} 步數`} />
              <span className="muted small">步</span>
            </label>
          ))}
          {res.note && res.days.length > 0 && <p className="note">{res.note}</p>}
          <div className="btn-pair">
            <button className="btn-line" onClick={() => fileRef.current?.click()}>換一張</button>
            <button className="btn-dark" onClick={save} disabled={!sel.some(Boolean)}>匯入</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function StepManual({ store, date: d0, onClose }: { store: Store; date: string; onClose: () => void }) {
  const cur = store.data.steps?.[d0]
  const [date, setDate] = useState(d0)
  const [steps, setSteps] = useState(cur ? String(cur.steps) : '')
  const [km, setKm] = useState(cur?.km ? String(cur.km) : '')
  const save = () => {
    const n = Math.round(Number(steps))
    if (!(n > 0 && n < 200000)) return toast('請輸入步數')
    const k = parseFloat(km)
    store.update((d) => ({ ...d, steps: { ...d.steps, [date]: { steps: n, ...(k > 0 ? { km: k } : {}), source: 'manual' } } }))
    toast(`已記錄 ${fmt(n)} 步`)
    onClose()
  }
  return (
    <Sheet title="手動輸入步數" onClose={onClose}>
      <div className="grid2">
        <label className="field">日期<input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field">步數<input inputMode="numeric" value={steps} onChange={(e) => setSteps(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
        <label className="field">距離 km（選填）<input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} /></label>
      </div>
      <button className="btn-dark" onClick={save}>儲存</button>
    </Sheet>
  )
}

function ExerciseAdd({ store, date: d0, kg, onClose }: { store: Store; date: string; kg: number; onClose: () => void }) {
  const [date, setDate] = useState(d0)
  const [act, setAct] = useState(ACTIVITIES[1].name)
  const [min, setMin] = useState('30')
  const [manual, setManual] = useState('')
  const [custom, setCustom] = useState('')
  const met = ACTIVITIES.find((x) => x.name === act)?.met ?? 0
  const est = Math.round((met * kg * (parseFloat(min) || 0)) / 60)
  const kcal = manual ? Math.max(0, Math.round(parseFloat(manual) || 0)) : est
  const save = () => {
    const name = act === '其他' ? custom.trim() || '其他運動' : act
    if (!kcal) return toast('請輸入時間或消耗熱量')
    store.update((d) => ({ ...d, exercises: [...d.exercises, { id: uid(), date, name, minutes: parseFloat(min) || 0, kcal }] }))
    toast(`已記錄${name} ${kcal} kcal`)
    onClose()
  }
  return (
    <Sheet title="新增運動" onClose={onClose}>
      <div className="grid2">
        <label className="field">日期<input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field">運動
          <select value={act} onChange={(e) => setAct(e.target.value)}>
            {ACTIVITIES.map((x) => <option key={x.name}>{x.name}</option>)}
            <option>其他</option>
          </select>
        </label>
        {act === '其他' && <label className="field">名稱<input value={custom} onChange={(e) => setCustom(e.target.value)} /></label>}
        <label className="field">時間 (分鐘)<input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <label className="field">消耗 (kcal)<input inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} placeholder={act === '其他' ? '請輸入' : `估計 ${est}`} /></label>
      </div>
      <p className="note">走路請用「匯入步數截圖」，這裡記錄其他運動。有運動手錶的話可以直接填手錶顯示的消耗。</p>
      <button className="btn-dark" onClick={save}>記錄 {kcal} kcal</button>
    </Sheet>
  )
}

