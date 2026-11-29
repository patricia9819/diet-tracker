import { useState } from 'react'
import type { useStore } from './store'
import { MEALS, type LogEntry } from './types'
import { uid } from './util'
import { MENU_TIPS, SHOPPING, WEEK_MENU, WEEKDAY, menuIndex, sumMenu, type MenuMeal } from './menu'
import { toast } from './dialogs'
import { Icon } from './icons'
import { Sheet, fmt } from './ui'

type Store = ReturnType<typeof useStore>
const label = (k: string) => MEALS.find((m) => m.key === k)!.label

/** 飲食頁：當天的高蛋白菜單，可一鍵記錄；點「整週」看七天 */
export default function MenuCard({ store, date }: { store: Store; date: string }) {
  const idx = menuIndex(date)
  const [week, setWeek] = useState<number | null>(null)
  const logs = store.data.logs.filter((l) => l.date === date)
  const done = (mm: MenuMeal) => mm.foods.every((x) => logs.some((l) => l.meal === mm.meal && l.name === x.name && l.unit === x.unit))
  const record = (mm: MenuMeal) => {
    const add: LogEntry[] = mm.foods.map((x) => ({ id: uid(), date, meal: mm.meal, name: x.name, unit: x.unit, servings: 1, kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat }))
    store.update((d) => ({ ...d, logs: [...d.logs, ...add] }))
    toast(`已記錄${label(mm.meal)}：${mm.dish}`)
  }
  const tot = sumMenu(WEEK_MENU[idx].flatMap((x) => x.foods))
  return (
    <section className="block menu-card">
      <div className="sec-row">
        <h2 className="sec">高蛋白菜單<span className="menu-day">週{WEEKDAY[idx]}</span></h2>
        <button className="link-add" onClick={() => setWeek(idx)}>看整週<Icon name="chevron" size={16} /></button>
      </div>
      <p className="muted small menu-sum">蛋奶素・不含五辛｜全天約 {fmt(tot.kcal)} 大卡、蛋白質 {Math.round(tot.protein)} g</p>
      {WEEK_MENU[idx].map((mm) => {
        const s = sumMenu(mm.foods), ok = done(mm)
        return (
          <div className="menu-row" key={mm.meal}>
            <span className="menu-meal">{label(mm.meal)}</span>
            <div className="grow">
              <div>{mm.dish}</div>
              <small className="muted">{fmt(s.kcal)} 大卡・蛋白質 {Math.round(s.protein)} g</small>
            </div>
            {ok ? <span className="menu-done"><Icon name="check" size={15} />已記錄</span>
              : <button className="chip menu-rec" onClick={() => record(mm)}>記錄</button>}
          </div>
        )
      })}
      {week !== null && <WeekSheet day={week} setDay={setWeek} onClose={() => setWeek(null)} />}
    </section>
  )
}

function WeekSheet({ day, setDay, onClose }: { day: number; setDay: (n: number) => void; onClose: () => void }) {
  const tot = sumMenu(WEEK_MENU[day].flatMap((x) => x.foods))
  return (
    <Sheet title="一週高蛋白菜單" onClose={onClose} full>
      <div className="row menu-days">
        {WEEKDAY.map((w, i) => <button key={w} className={i === day ? 'chip on' : 'chip'} onClick={() => setDay(i)}>週{w}</button>)}
      </div>
      <p className="preview">週{WEEKDAY[day]}全天 <b className="accent-num">{fmt(tot.kcal)}</b> 大卡・蛋白質 <b className="accent-num">{Math.round(tot.protein)}</b> g</p>
      {WEEK_MENU[day].map((mm) => {
        const s = sumMenu(mm.foods)
        return (
          <div className="menu-detail" key={mm.meal}>
            <div className="sec-row"><b>{label(mm.meal)}</b><small className="muted">{fmt(s.kcal)} 大卡・蛋白質 {Math.round(s.protein)} g</small></div>
            {mm.foods.map((x, i) => (
              <div className="menu-food" key={i}><span>{x.name}<small className="muted"> {x.unit}</small></span><small className="muted">{x.kcal} 大卡・{x.protein} g</small></div>
            ))}
          </div>
        )
      })}
      <h3 className="sec">小提醒</h3>
      <ul className="menu-tips">{MENU_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      <h3 className="sec">一週採購清單</h3>
      <p className="small">{SHOPPING}</p>
      <p className="note">數值依常見食材平均營養估算，品牌不同會有些差異。菜單依每日約 1,260 大卡、蛋白質約 95 g 設計。</p>
    </Sheet>
  )
}
