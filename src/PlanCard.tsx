import { useState } from 'react'
import type { useStore } from './store'
import type { WeightPlan } from './types'
import { daysBetween, paceLevel, planStats } from './plan'
import { addDays, fmtDate, r1, sortedWeights, todayISO } from './util'
import { ask, toast } from './dialogs'
import { Icon } from './icons'
import { Bar, Sheet } from './ui'

type Store = ReturnType<typeof useStore>

/** 體態頁：區間減重計劃，顯示每天要減多少與依實際體重算的達成率 */
export default function PlanCard({ store }: { store: Store }) {
  const p = store.data.profile!
  const [edit, setEdit] = useState(false)
  const [all, setAll] = useState(false)
  // 每日達成列表預設收合，記住使用者上次的選擇
  const [open, setOpenRaw] = useState(() => { try { return localStorage.getItem('plan-rows-open') === '1' } catch { return false } })
  const setOpen = (v: boolean) => { setOpenRaw(v); try { localStorage.setItem('plan-rows-open', v ? '1' : '0') } catch { /* 無法儲存也沒關係 */ } }
  const plan = p.plan
  if (!plan) {
    return (
      <section className="block plan-empty">
        <div>
          <h2 className="sec">減重計劃</h2>
          <p className="muted small">設定開始日、目標日和目標體重，就會算出每天要減多少，並依你每天量的體重計算達成率。</p>
        </div>
        <button className="btn-soft" onClick={() => setEdit(true)}><Icon name="target" size={18} />設定計劃</button>
        {edit && <PlanSheet store={store} onClose={() => setEdit(false)} />}
      </section>
    )
  }
  const today = todayISO()
  const s = planStats(plan, store.data.weights, today)
  const lv = s.latest ? paceLevel(s.diff) : ''
  const rows = all ? s.rows : s.rows.slice(0, 5)
  return (
    <section className="block plan-card">
      <div className="sec-row">
        <h2 className="sec">減重計劃</h2>
        <button className="link-add" onClick={() => setEdit(true)}><Icon name="pencil" size={15} />調整</button>
      </div>
      <p className="muted small plan-range">
        {fmtDate(plan.start)} → {fmtDate(plan.end)}・{plan.startKg} → {plan.goalKg} kg・
        {!s.started ? `還有 ${daysBetween(today, plan.start)} 天開始` : s.done ? '計劃已結束' : `第 ${s.dayN} / ${s.totalDays} 天`}
      </p>

      <div className="plan-nums">
        <div><small>今日目標</small><b>{s.todayPlan.toFixed(1)}<span>kg</span></b></div>
        <div><small>{s.latest ? (s.latest.date === today ? '今日實際' : `實際（${+s.latest.date.slice(5, 7)}/${+s.latest.date.slice(8)}）`) : '實際'}</small><b>{s.latest ? s.latest.kg.toFixed(1) : '—'}<span>kg</span></b></div>
        <div className={'plan-rate ' + lv}>
          <small>目標達成率</small><b>{s.rate != null ? s.rate : '—'}<span>%</span></b>
          {s.latest && <em className="plan-pace">{s.diff < -0.05 ? `比計劃超前 ${r1(-s.diff)} kg` : s.diff <= 0.05 ? '符合計劃進度' : `落後計劃 ${r1(s.diff)} kg`}</em>}
        </div>
      </div>

      <div className="plan-need">
        {s.done ? (
          <span>{s.latest && s.latest.kg <= plan.goalKg ? '恭喜達成目標體重！' : `計劃結束，距離目標還差 ${r1(Math.max(0, (s.latest?.kg ?? plan.startKg) - plan.goalKg))} kg，可以設定下一段計劃。`}</span>
        ) : (
          <>
            <span>原計劃每天減 <b>{s.dailyG}</b> g</span>
            <span>依目前體重，接下來每天需減 <b>{s.needG}</b> g（每週約 {r1((s.needG * 7) / 1000)} kg）</span>
          </>
        )}
      </div>
      {!s.done && s.needG * 7 > 1000 && <p className="warn small">每週超過 1 公斤，超出一般建議的安全速度，可以考慮把目標日往後延。</p>}

      <div className="plan-prog">
        <small className="muted">已減 {r1(Math.max(0, s.lost))} / {s.toLose} kg</small>
        <Bar value={s.overall} max={1} />
      </div>

      {s.rows.length > 0 && (
        <>
          <button className={'plan-toggle' + (open ? ' open' : '')} onClick={() => setOpen(!open)} aria-expanded={open}>
            <span className="sec">每日達成</span>
            <span className="muted small">{s.rows.length} 筆{!open && s.rows[0]?.rate != null ? `・最新 ${s.rows[0].rate}%` : ''}</span>
            <Icon name="chevronDown" size={18} />
          </button>
          {open && (
            <div className="plan-rows-wrap">
            <div className="plan-rows">
              <div className="plan-row head"><span>日期</span><span>計劃</span><span>實際</span><span>差距</span><span>達成率</span></div>
              {rows.map((r) => (
                <div className="plan-row" key={r.date}>
                  <span>{+r.date.slice(5, 7)}/{+r.date.slice(8)}</span>
                  <span>{r.plan.toFixed(1)}</span>
                  <span>{r.kg.toFixed(1)}</span>
                  <span className={r.diff <= 0 ? 'ok' : 'bad'}>{Math.abs(r.diff) < 0.05 ? '0.0' : `${r.diff > 0 ? '+' : '−'}${Math.abs(r.diff).toFixed(1)}`}</span>
                  <span className={'lv-chip ' + paceLevel(r.diff)}>{r.rate != null ? `${r.rate}%` : '—'}</span>
                </div>
              ))}
            </div>
            {s.rows.length > 5 && <button className="link-add" onClick={() => setAll(!all)}>{all ? '收起' : `看全部 ${s.rows.length} 筆`}<Icon name="chevronDown" size={16} /></button>}
            <p className="note">達成率 = 已減的重量 ÷ 到目標體重總共要減的重量（開始 0%、達到目標 100%）。顏色看那天有沒有跟上計劃：綠色是跟上或超前，黃色落後 0.3 kg 以內，紅色落後更多。體重每天自然會有 0.5–1 kg 的起伏，看趨勢就好。</p>
            </div>
          )}
        </>
      )}
      {edit && <PlanSheet store={store} onClose={() => setEdit(false)} />}
    </section>
  )
}

function PlanSheet({ store, onClose }: { store: Store; onClose: () => void }) {
  const p = store.data.profile!
  const latest = sortedWeights(store.data.weights).pop()
  const old = p.plan
  const [f, setF] = useState({
    start: old?.start ?? todayISO(),
    startKg: String(old?.startKg ?? latest?.kg ?? ''),
    end: old?.end ?? addDays(todayISO(), 60),
    goalKg: String(old?.goalKg ?? p.goalWeight),
  })
  const sk = parseFloat(f.startKg), gk = parseFloat(f.goalKg)
  const days = daysBetween(f.start, f.end)
  const ok = isFinite(sk) && isFinite(gk) && sk > 20 && gk > 20 && gk < sk && days >= 7
  const perDay = ok ? ((sk - gk) / days) * 1000 : 0
  const perWeek = (perDay * 7) / 1000
  const save = () => {
    if (!ok) return toast(days < 7 ? '計劃至少要 7 天' : '請確認體重：目標要比開始時輕')
    const plan: WeightPlan = { start: f.start, end: f.end, startKg: sk, goalKg: gk }
    // 每週減重速度同步到熱量目標（介於 0.25–1 kg 之間）
    const weekly = Math.min(1, Math.max(0.25, Math.round(perWeek * 20) / 20))
    store.update((d) => ({ ...d, profile: { ...d.profile!, plan, goalWeight: gk, weeklyLossKg: weekly } }))
    toast('已儲存減重計劃')
    onClose()
  }
  const remove = async () => {
    if (!(await ask('刪除這個減重計劃？（體重紀錄不會刪除）', '刪除'))) return
    store.update((d) => { const { plan: _, ...rest } = d.profile!; return { ...d, profile: rest } })
    onClose()
  }
  return (
    <Sheet title="減重計劃" onClose={onClose}>
      <div className="form">
        <div className="grid2">
          <label className="field">開始日<input type="date" value={f.start} onChange={(e) => e.target.value && setF({ ...f, start: e.target.value })} /></label>
          <label className="field">開始體重（kg）<input inputMode="decimal" value={f.startKg} onChange={(e) => setF({ ...f, startKg: e.target.value })} /></label>
          <label className="field">目標日<input type="date" value={f.end} min={addDays(f.start, 7)} onChange={(e) => e.target.value && setF({ ...f, end: e.target.value })} /></label>
          <label className="field">目標體重（kg）<input inputMode="decimal" value={f.goalKg} onChange={(e) => setF({ ...f, goalKg: e.target.value })} /></label>
        </div>
        <div className="row plan-quick">
          {[30, 60, 90, 120].map((n) => <button key={n} className={days === n ? 'chip on' : 'chip'} onClick={() => setF({ ...f, end: addDays(f.start, n) })}>{n} 天</button>)}
        </div>
        {ok ? (
          <div className="preview">
            共 {days} 天、要減 <b className="accent-num">{r1(sk - gk)}</b> kg
            <div>每天約減 <b className="accent-num">{Math.round(perDay)}</b> g・每週約 {r1(perWeek)} kg</div>
            {perWeek > 1 ? <div className="warn small">每週超過 1 公斤，速度太快容易流失肌肉，建議延後目標日。</div>
              : perWeek < 0.25 ? <div className="muted small">速度很溫和，適合長期維持。</div>
              : <div className="muted small">在每週 0.25–1 公斤的建議範圍內。</div>}
            <div className="muted small">儲存後，目標體重與每日熱量目標也會跟著這個速度調整（仍會依身體狀況評估設上限）。</div>
          </div>
        ) : <p className="note">{days < 7 ? '目標日至少要在開始日 7 天之後。' : '填好開始體重與目標體重（目標要比較輕）。'}</p>}
        <div className="btn-pair">
          {old ? <button className="btn-line" onClick={remove}><Icon name="trash" size={16} />刪除計劃</button> : <button className="btn-line" onClick={onClose}>取消</button>}
          <button className="btn-dark" onClick={save}>儲存</button>
        </div>
      </div>
    </Sheet>
  )
}
