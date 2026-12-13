import { useEffect, useRef, type ReactNode } from 'react'
import type React from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'
import { parseISO, todayISO } from './util'

export function PageHead({ title, en, right }: { title: string; en: string; right?: ReactNode }) {
  return (
    <header className="ph">
      <div>
        <h1>{title}</h1>
        <div className="en">{en}</div>
      </div>
      {right && <div className="ph-right">{right}</div>}
    </header>
  )
}

export function dateLabel(s: string) {
  const d = parseISO(s)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日（${'日一二三四五六'[d.getDay()]}）`
}

/** 看起來像標籤的日期選擇器 */
export function DateButton({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="datebtn">
      <span>{value === todayISO() ? '今天' : dateLabel(value)}</span>
      <Icon name="chevronDown" size={16} />
      <input type="date" value={value} max={todayISO()} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label="選擇日期" />
    </label>
  )
}

export function Sheet({ title, onClose, children, full, pop }: { title: string; onClose: () => void; children: ReactNode; full?: boolean; pop?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  // 用 portal 放到最上層，避免被頁面的圖層或底部功能列蓋住
  return createPortal(
    <div className={'sheet-bg' + (pop ? ' pop' : '')} onClick={onClose}>
      <div className={(full ? 'sheet full' : 'sheet') + (pop ? ' pop' : '')} ref={ref} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <b>{title}</b>
          <button className="icon-btn" onClick={onClose} aria-label="關閉"><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  )
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  )
}

export function Bar({ value, max, tone = 'accent' }: { value: number; max: number; tone?: 'accent' | 'blue' | 'bad' | 'protein' | 'fat' | 'carbs' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return <div className="bar-track"><div className={'bar-fill ' + tone} style={{ width: `${pct}%` }} /></div>
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** 每日目標的調整依據（依身體狀況評估） */
export function PlanNote({ plan }: { plan: { name: string; why: string[] } }) {
  return (
    <div className="plan-note">
      <b>依身體狀況評估：{plan.name}</b>
      {plan.why.length > 0 && <ul>{plan.why.map((w) => <li key={w}>{w}</li>)}</ul>}
    </div>
  )
}

/** 左右滑動切換（前一個／下一個）。go(n) 回傳 false 代表到底了，畫面輕輕彈一下 */
export function useSwipeNav(go: (n: number) => boolean, opts?: { fromButtons?: boolean }) {
  /** 剛滑過時，擋掉接著觸發的點擊 */
  const swiped = useRef(0)
  const ref = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const move = (n: number) => {
    const ok = go(n)
    const el = ref.current
    if (!el) return
    if (!ok) el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${n > 0 ? -12 : 12}px)` }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' })
    else el.animate([{ transform: `translateX(${n > 0 ? 32 : -32}px)`, opacity: 0.25 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 240, easing: 'ease-out' })
  }
  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      const tg = e.target as Element, inSheet = !!(e.currentTarget as Element).closest('.sheet-bg')
      touch.current = (!opts?.fromButtons && tg.closest('button')) || tg.closest('input') || (!inSheet && tg.closest('.sheet-bg')) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = touch.current; touch.current = null
      if (!t) return
      const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y
      if (Math.abs(dx) > (opts?.fromButtons ? 40 : 60) && Math.abs(dx) > Math.abs(dy) * (opts?.fromButtons ? 1.2 : 1.6)) { swiped.current = Date.now(); move(dx < 0 ? 1 : -1) } // 往左滑看下一個
    },
    onClickCapture: (e: React.MouseEvent) => { if (Date.now() - swiped.current < 400) { e.stopPropagation(); e.preventDefault() } },
  }
  return { ref, handlers, move }
}

/** ‹ 標籤 › 切換列 */
export function NavArrows({ label, onPrev, onNext }: { label: string; onPrev?: () => void; onNext?: () => void }) {
  return (
    <span className="rec-nav">
      <button onClick={onPrev} disabled={!onPrev} aria-label="前一個"><Icon name="chevronLeft" size={16} /></button>
      <span>{label}</span>
      <button onClick={onNext} disabled={!onNext} aria-label="下一個"><Icon name="chevron" size={16} /></button>
    </span>
  )
}
