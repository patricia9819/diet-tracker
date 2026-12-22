import { useEffect, useState } from 'react'
import type { LogEntry, Meal } from './types'
import { addDays, sumLogs } from './util'
import { NavArrows, fmt, useSwipeNav } from './ui'
import { Icon } from './icons'

/** 由下往上的堆疊順序與顏色：早餐 奶油黃、午餐 玫瑰粉、晚餐 冰霧藍、點心 薄荷綠 */
export const MEAL_COLORS: { key: Meal; label: string; color: string }[] = [
  { key: 'breakfast', label: '早餐', color: '#E8C681' },
  { key: 'lunch', label: '午餐', color: '#D8A0A8' },
  { key: 'dinner', label: '晚餐', color: '#8FAFD0' },
  { key: 'snack', label: '點心', color: '#83B7AD' }
]

const md = (s: string) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`
const wd = (s: string) => '日一二三四五六'[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay()]

/** 最近 7 天卡路里：每天一根依餐別堆疊的長條、7 天平均，左右滑看前後週 */
export default function WeekKcal({ logs, end, target }: { logs: LogEntry[]; end: string; target: number }) {
  const [w, setW] = useState(0)
  const [sel, setSel] = useState<{ i: number; x: number } | null>(null)
  useEffect(() => setW(0), [end])
  useEffect(() => setSel(null), [w, end])
  useEffect(() => {
    if (!sel) return
    const off = (e: PointerEvent) => { if (!(e.target as Element).closest('.kw-col, .kw-pop')) setSel(null) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [sel])
  const last = addDays(end, -7 * w)
  const days = Array.from({ length: 7 }, (_, i) => addDays(last, i - 6))
  const rows = days.map((date) => {
    const ls = logs.filter((l) => l.date === date)
    const parts = MEAL_COLORS.map((m) => Math.round(sumLogs(ls.filter((l) => l.meal === m.key)).kcal))
    const tot = sumLogs(ls)
    return { date, parts, kcal: Math.round(tot.kcal), protein: tot.protein, carbs: tot.carbs, fat: tot.fat }
  })
  const logged = rows.filter((r) => r.kcal > 0)
  const avg = logged.length ? Math.round(logged.reduce((a, r) => a + r.kcal, 0) / logged.length) : null
  const avgP = logged.length ? Math.round(logged.reduce((a, r) => a + r.protein, 0) / logged.length) : null
  const top = Math.max(target * 1.2, ...rows.map((r) => r.kcal * 1.06), 1)
  const pct = (v: number) => `${(v / top) * 100}%`

  const go = (n: number) => {
    if (n > 0 && w === 0) return false
    setW((x) => x - n)
    return true
  }
  const sw = useSwipeNav(go, { fromButtons: true })
  const pick = (i: number, el: HTMLElement) => {
    if (sel?.i === i) { setSel(null); return }
    const c = sw.ref.current!.getBoundingClientRect(), b = el.getBoundingClientRect()
    setSel({ i, x: b.left + b.width / 2 - c.left })
  }
  const POP_W = 172
  const cw = sw.ref.current?.clientWidth ?? 0
  const sr = sel ? rows[sel.i] : null

  return (
    <section className="block kw">
      <div className="sec-row">
        <h2 className="sec">{w === 0 ? '最近 7 天卡路里' : '前幾週卡路里'}</h2>
        <NavArrows label={`${md(days[0])} – ${md(last)}`} onPrev={() => sw.move(-1)} onNext={w > 0 ? () => sw.move(1) : undefined} />
      </div>
      <div className="kw-card kw-swipe" ref={sw.ref} {...sw.handlers}>
        <div className="kw-sum">
          <span className="kw-lbl">平均 kcal</span>
          <span className="kw-avg">{avg === null ? '—' : fmt(avg)}</span>
          <span className="kw-p">蛋白質 {avgP === null ? '—' : avgP} g</span>
          <span className="kw-days">{logged.length ? `${logged.length} 天有記錄` : '這週還沒有記錄'}</span>
        </div>
        <div className="kw-chart">
          <div className={sel ? 'kw-plot picking' : 'kw-plot'}>
            <div className="kw-goal" style={{ bottom: pct(target) }}><span>{fmt(target)}</span></div>
            {rows.map((r, i) => (
              <button type="button" className={sel?.i === i ? 'kw-col on' : 'kw-col'} key={r.date} onClick={(e) => pick(i, e.currentTarget)} aria-label={`${md(r.date)} 詳細`}>
                <div className={r.kcal ? 'kw-bar' : 'kw-bar none'} style={{ height: r.kcal ? pct(r.kcal) : undefined }}>
                  {r.parts.map((v, i) => v > 0 && <i key={i} style={{ flexGrow: v, background: MEAL_COLORS[i].color }} />)}
                </div>
              </button>
            ))}
          </div>
          <div className="kw-days-row">
            {rows.map((r, i) => <span key={r.date} className={w === 0 && i === 6 ? 'on' : ''}>{wd(r.date)}</span>)}
          </div>
        </div>
        {sr && sel && (
          <div className="kw-pop" role="dialog" style={{ width: POP_W, left: sel.x - 18 - POP_W >= 6 ? sel.x - 18 - POP_W : Math.min(sel.x + 18, cw - POP_W - 6) }}>
            <div className="kw-pop-d">{md(sr.date)}（{wd(sr.date)}）</div>
            {sr.kcal ? (
              <>
                <div className="kw-pop-k">{fmt(sr.kcal)}<small> kcal</small></div>
                <div className="kw-pop-m"><Icon name="bean" size={15} />蛋白質<b>{Math.round(sr.protein)} g</b></div>
                <div className="kw-pop-m"><Icon name="drop" size={15} />脂肪<b>{Math.round(sr.fat)} g</b></div>
                <div className="kw-pop-m"><Icon name="wheat" size={15} />碳水<b>{Math.round(sr.carbs)} g</b></div>
              </>
            ) : <div className="kw-pop-none">這天沒有記錄</div>}
          </div>
        )}
      </div>
      <div className="kw-legend">
        {MEAL_COLORS.map((m) => <span key={m.key}><i style={{ background: m.color }} />{m.label}</span>)}
        <span><i className="dash" />目標</span>
      </div>
    </section>
  )
}
