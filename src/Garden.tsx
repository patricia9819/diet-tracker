import { useEffect, useMemo, useRef, useState } from 'react'
import type { useStore } from './store'
import { addDays, fmtDate, parseISO, sortedWeights, sumLogs, targets, toISO, todayISO } from './util'
import { dayActivity } from './activity'
import { collection, dayFlower, dayTasks, DEX_ORDER, FLOWERS, flowerOf, flowerSrc, GROUPS, spriteStyle, stageStyle, bloomCropStyle, STAGES, stageOf, type Flower } from './garden'
import WaterPlant, { FlowerSprite } from './WaterPlant'
import { streak } from './habits'
import { getSample } from './ai'
import { Icon } from './icons'
import { NavArrows, Sheet, fmt, useSwipeNav } from './ui'
import type React from 'react'
import GardenScene from './GardenScene'
import { places } from './places'
import { POTS, potOf } from './greenhouse'

type Store = ReturnType<typeof useStore>

export default function Garden({ store }: { store: Store }) {
  const { data } = store
  const goal = data.profile!.waterGoal ?? 2000
  const today = todayISO()
  const got = useMemo(() => collection(data), [data])
  const [dex, setDex] = useState<Flower | null>(null)
  // 今日花朵與今日任務：可以左右滑動看前後天
  const firstDay = useMemo(() => [...Object.keys(data.water), ...data.logs.map((l) => l.date), ...data.weights.map((w) => w.date)].sort()[0] ?? today, [data, today])
  const [gDate, setGDate] = useState(today)
  const isToday = gDate === today
  const swipe = useSwipeNav((n) => {
    const d = addDays(gDate, n)
    if (d > today || d < firstDay) return false
    setGDate(d); return true
  })
  const navLabel = isToday ? '今天' : fmtDate(gDate)
  const navProps = { label: navLabel, onPrev: addDays(gDate, -1) >= firstDay ? () => swipe.move(-1) : undefined, onNext: !isToday ? () => swipe.move(1) : undefined }
  const { tasks, done } = dayTasks(data, gDate)
  // 開好的花種在花園（花圃、噴水池、藤蔓）和花房各有幾叢
  const planted = useMemo(() => [...places(data, today)].filter(([d]) => stageOf(data.water[d], goal) === 4).map(([, s]) => s), [data, today, goal])
  const inPots = planted.filter((s) => potOf(s)).length
  const bloomsThisMonth = Object.keys(data.water).filter((d) => d.startsWith(today.slice(0, 7)) && stageOf(data.water[d], goal) === 4).length

  return (
    <div className="garden">
      <header className="plaque">
        <span className="plaque-leaf l" aria-hidden="true" /><span className="plaque-leaf r" aria-hidden="true" />
        <h1>我的花園</h1>
        <small>My Garden</small>
      </header>

      <GardenScene store={store} />
      <div className="scene-stats">
        <span>{+today.slice(5, 7)} 月開 <b>{bloomsThisMonth}</b> 朵</span>
        <span>花園 <b>{planted.length - inPots}</b> 叢</span>
        <span>花房 <b>{inPots}</b>/{POTS.length}</span>
        <span>圖鑑 <b>{got.size}</b>/{FLOWERS.length}</span>
      </div>

      <div className="g-swipe" ref={swipe.ref} {...swipe.handlers}>
      <section className="g-card layered">
        <h2 className="g-sec g-sec-nav">{isToday ? '今日花朵' : '當天花朵'}<NavArrows {...navProps} /></h2>
        {isToday && <p className="g-sub">每天第一次澆水時抽一種花，隨機種在花園或花房</p>}
        <WaterPlant key={gDate} store={store} date={gDate} variant="garden" />
      </section>

      <section className="g-card">
        <h2 className="g-sec g-sec-nav">{isToday ? '今日任務' : '當天任務'}<NavArrows {...navProps} /></h2>
        {done && <div className="stamp" aria-label={isToday ? '今日完成' : '當天完成'}>{isToday ? '今日' : '當天'}<br />完成<small>{+gDate.slice(5, 7)}.{+gDate.slice(8)}</small></div>}
        <div className="checks">
          {tasks.map((t) => (
            <div key={t.key} className={t.done ? 'ok' : ''}>
              <i>{t.done ? <Icon name="check" size={18} /> : null}</i>{t.label}
            </div>
          ))}
        </div>
        <p className="g-hint">{done ? (isToday ? '今天五項都完成了，月曆上也蓋了一個小印記。' : '這天五項都完成了。') : isToday ? '三餐、體重、喝水都完成時，會蓋下「今日完成」印章。' : `這天完成了 ${tasks.filter((t) => t.done).length} / ${tasks.length} 項。`}</p>
      </section>
      </div>

      <WeekReview store={store} />

      <section className="g-card">
        <h2 className="g-sec">花卉圖鑑<em>已收集 {got.size} / {FLOWERS.length}</em></h2>
        <div className="dex">
          {DEX_ORDER.map((f) => (
            <button key={f.id} className={got.has(f.id) ? '' : 'lock'} onClick={() => setDex(f)}>
              <img src={flowerSrc(f.id, 'p')} alt="" loading="lazy" />
              <span>{got.has(f.id) ? f.name : '？？？'}</span>
            </button>
          ))}
        </div>
        <p className="g-hint">還沒收集的花是灰色剪影。每天第一次澆水時，會優先抽還沒收集過的花。每天的花會隨機種在花園的花圃或花房的盆栽裡，喝水達標開了花就會留下來。種過紫藤花或玫瑰，花房兩側的藤蔓也會開花。</p>
      </section>

      {dex && <DexSheet f={dex} info={got.get(dex.id)} onClose={() => setDex(null)} />}
    </div>
  )
}

/** 花漾日誌：小月曆（每天的花）＋點日期看當天的儀表板。放在飲食頁 */
export function FlowerDiary({ store }: { store: Store }) {
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  return (
    <>
      <Calendar store={store} month={month} setMonth={setMonth} onPick={setDay} />
      {day && <DaySheet store={store} date={day} setDate={(d) => { setDay(d); setMonth(d.slice(0, 7)) }} onClose={() => setDay(null)} />}
    </>
  )
}

function Calendar({ store, month, setMonth, onPick }: { store: Store; month: string; setMonth: (m: string) => void; onPick: (d: string) => void }) {
  const { data } = store
  const goal = data.profile!.waterGoal ?? 2000
  const today = todayISO()
  const first = parseISO(month + '-01')
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = first.getDay()
  const canNext = month < today.slice(0, 7)
  const [dir, setDir] = useState<'l' | 'r' | ''>('')
  const shift = (n: number) => {
    if (n > 0 && !canNext) { setDir(''); return }
    const d = new Date(first); d.setMonth(d.getMonth() + n)
    setDir(n > 0 ? 'l' : 'r')
    setMonth(toISO(d).slice(0, 7))
  }
  // 左右滑動切換月份：往左滑看下個月、往右滑看上個月
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = touch.current; touch.current = null
      if (!t) return
      const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1)
    }
  }
  return (
    <section className="g-card diary">
      <h2 className="g-sec">花漾日誌
        <span className="g-month">
          <button onClick={() => shift(-1)} aria-label="上個月"><Icon name="chevronLeft" size={18} /></button>
          {first.getFullYear()} 年 {first.getMonth() + 1} 月
          <button onClick={() => shift(1)} disabled={!canNext} aria-label="下個月"><Icon name="chevron" size={18} /></button>
        </span>
      </h2>
      <div className={'cal slide-' + dir} key={month} {...swipe}>
        {'日一二三四五六'.split('').map((w) => <div className="h" key={w}>{w}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={'b' + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`
          const future = date > today
          const st = stageOf(data.water[date] ?? 0, goal)
          const f = flowerOf(dayFlower(data, date))
          const stamped = !future && dayTasks(data, date).done
          return (
            <button key={date} className={'d' + (future ? ' future' : '') + (date === today ? ' today' : '') + (st === 4 ? ' bloom' : '') + (st < 0 && !future ? ' empty' : '')}
              disabled={future} onClick={() => onPick(date)} aria-label={`${fmtDate(date)}${f && st >= 0 ? `，${f.name}・${STAGES[st]}` : '，沒有喝水紀錄'}`}>
              <small>{i + 1}</small>
              {f && st >= 0 && (() => {
                const crop = st === 4 ? bloomCropStyle(f) : undefined
                if (crop) { const { ratio, ...bg } = crop; return <span className="cal-spr fit" style={{ ...bg, aspectRatio: String(ratio), ['--r' as string]: ratio }} /> }
                return <span className={'cal-spr s' + st} style={{ ...stageStyle(f, st), aspectRatio: `${f.sizes[st][0]} / ${f.sizes[st][1]}`, ['--r' as string]: f.sizes[st][0] / f.sizes[st][1] }} />
              })()}
              {stamped && <span className="mini-stamp" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div className="legend"><span className="swipe-note">左右滑動切換月份</span><span><i className="lg bloom" />開花＝喝水達標</span><span><i className="lg grow" />小株＝沒喝夠</span><span><i className="lg lg-stamp" />今日完成</span></div>
    </section>
  )
}

/** 數字平滑過渡到新數值 */
function useTween(target: number, ms = 450) {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now(), a = from.current, b = target
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3)
      const cur = a + (b - a) * e
      from.current = cur; setV(cur)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

function Meter({ label, icon, value, goal, unit, tone, more }: { label: string; icon: string; value: number; goal: number; unit: string; tone: string; more?: boolean }) {
  const v = useTween(value)
  const pct = goal ? Math.min(1.25, value / goal) : 0
  return (
    <div className={'dm ' + tone + (value > goal * 1.1 ? (more ? ' great' : ' over') : '')}>
      <div className="dm-top"><span><Icon name={icon} size={15} />{label}</span><b>{fmt(v)}<small> / {fmt(goal)} {unit}</small></b></div>
      <div className="dm-bar"><span style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
    </div>
  )
}

function DaySheet({ store, date, setDate, onClose }: { store: Store; date: string; setDate: (d: string) => void; onClose: () => void }) {
  const { data } = store
  const p = data.profile!
  const goal = p.waterGoal ?? 2000
  const water = data.water[date] ?? 0
  const st = stageOf(water, goal)
  const f = flowerOf(dayFlower(data, date))
  const t = dayTasks(data, date)
  // 當天的熱量與三大營養素（目標依那天以前最近的體重計算，含活動加回）
  const ws = sortedWeights(data.weights).filter((w) => w.date <= date)
  const kg = ws[ws.length - 1]?.kg ?? sortedWeights(data.weights)[0]?.kg ?? p.goalWeight
  const tg = targets(p, kg, data.weights.filter((w) => w.date <= date))
  const budget = tg.kcal + dayActivity(data, date, kg).bonus
  const tot = sumLogs(data.logs.filter((l) => l.date === date))
  const kcal = useTween(tot.kcal)
  const ring = budget ? Math.min(1, tot.kcal / budget) : 0
  const ringT = useTween(ring)
  const today = todayISO()
  const first = [...Object.keys(data.water), ...data.logs.map((l) => l.date)].sort()[0] ?? today
  const prev = addDays(date, -1), next = addDays(date, 1)
  const swipe = useSwipeNav((n) => { const d = addDays(date, n); if (d > today || d < first) return false; setDate(d); return true })
  const R = 46, C = 2 * Math.PI * R
  return (
    <Sheet title={date === today ? `今天・${fmtDate(date)}` : fmtDate(date)} onClose={onClose} pop>
      <div className="day-sheet" ref={swipe.ref} {...swipe.handlers}>
        <div className="ds-hero">
          <div className="day-flower">{f && st >= 0 ? <FlowerSprite key={date} f={f} stage={st} scale={1.05} /> : <span className="empty-soil">沒有種花</span>}</div>
          <div className="ds-ring">
            <svg viewBox="0 0 110 110" aria-hidden="true">
              <circle cx="55" cy="55" r={R} className="rg-track" />
              <circle cx="55" cy="55" r={R} className={'rg-val' + (tot.kcal > budget * 1.05 ? ' over' : '')} strokeDasharray={C} strokeDashoffset={C * (1 - ringT)} />
            </svg>
            <div className="rg-txt"><b>{fmt(kcal)}</b><small>/ {fmt(budget)} 大卡</small></div>
          </div>
        </div>
        {f && st >= 0 ? <p className="ds-name"><b>{f.name}</b><span className="muted">・{STAGES[st]}</span></p> : null}
        <div className="ds-meters">
          <Meter label="蛋白質" icon="bean" value={tot.protein} goal={tg.protein} unit="g" tone="protein" />
          <Meter label="碳水" icon="wheat" value={tot.carbs} goal={tg.carbs} unit="g" tone="carbs" />
          <Meter label="脂肪" icon="drop" value={tot.fat} goal={tg.fat} unit="g" tone="fat" />
          <Meter label="喝水" icon="drop" value={water} goal={goal} unit="ml" tone="water" more />
        </div>
        <div className="checks small">
          {t.tasks.map((x) => <div key={x.key} className={x.done ? 'ok' : ''}><i>{x.done ? <Icon name="check" size={16} /> : null}</i>{x.label}</div>)}
        </div>
        <div className="ds-nav"><NavArrows label="左右滑動看前後一天" onPrev={prev >= first ? () => swipe.move(-1) : undefined} onNext={next <= today ? () => swipe.move(1) : undefined} /></div>
      </div>
    </Sheet>
  )
}

function DexSheet({ f, info, onClose }: { f: Flower; info?: { first: string; count: number }; onClose: () => void }) {
  return (
    <Sheet title={info ? f.name : '還沒收集的花'} onClose={onClose}>
      <div className="dex-sheet">
        <img className={'bloom-portrait' + (info ? '' : ' lock')} src={flowerSrc(f.id, 'p')} alt={info ? f.name : ''} />
        {info ? (
          <>
            <h3>{f.name}</h3>
            <p>{f.words}</p>
            <p className="muted small">第一次開花：{fmtDate(info.first)}・共開了 {info.count} 次</p>
          </>
        ) : <p className="muted">喝水達標、讓它開花就能收集。每天第一次澆水會優先抽還沒收集的花。</p>}
        <div className="stages">
          {STAGES.map((s, i) => (
            <div key={s} className={info ? '' : 'lock'}>
              <span className="st-img"><FlowerSprite f={f} stage={i} scale={0.55} /></span>
              <small>{s}</small>
            </div>
          ))}
        </div>
        <p className="muted small">{GROUPS[f.group]}</p>
      </div>
    </Sheet>
  )
}

function WeekReview({ store }: { store: Store }) {
  const { data } = store
  const goal = data.profile!.waterGoal ?? 2000
  const today = todayISO()
  const [tip, setTip] = useState('')
  // 這週：星期天到星期六；左右滑動看前後週
  const [wOff, setWOff] = useState(0)
  const sun = addDays(addDays(today, -parseISO(today).getDay()), wOff * 7)
  const firstDay = [...Object.keys(data.water), ...data.logs.map((l) => l.date)].sort()[0] ?? today
  const wSwipe = useSwipeNav((n) => {
    if (n > 0 ? wOff >= 0 : addDays(sun, -1) < firstDay) return false
    setWOff(wOff + n); setTip(''); return true
  })
  const week = Array.from({ length: 7 }, (_, i) => addDays(sun, i))
  const days = week.filter((d) => d <= today)
  const blooms = days.filter((d) => stageOf(data.water[d] ?? 0, goal) === 4)
  const waters = days.map((d) => data.water[d] ?? 0).filter((v) => v > 0)
  const avg = waters.length ? waters.reduce((a, b) => a + b, 0) / waters.length : 0
  const best = days.reduce<{ d: string; s: number } | null>((b, d) => { const s = data.steps?.[d]?.steps ?? 0; return s > (b?.s ?? 0) ? { d, s } : b }, null)
  const st = streak(data)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const askGoal = async () => {
    setBusy(true); setErr('')
    try {
      const sample = await getSample()
      if (!sample) throw new Error('只能在 Claude App 或 claude.ai 裡使用')
      const prompt = [
        '你是溫和的減重教練。依下面這週的數據，給使用者下週 2 個具體、容易做到的小目標，每個 25 字以內，用「・」開頭，各佔一行，不要其他文字。',
        `使用者吃奶蛋素、不吃五辛。喝水目標每天 ${goal} ml。`,
        `這週：喝水達標 ${blooms.length}/7 天，平均喝水 ${Math.round(avg)} ml；步數最多 ${best ? best.s : 0} 步；連續記錄 ${st} 天。`
      ].join('\n')
      const r = await sample(prompt, { modelTier: 'quick', cache: false })
      setTip(r.text.trim())
    } catch (e) {
      setErr((e as { code?: string }).code === 'not_granted' ? '需要允許這個頁面使用 Claude。' : e instanceof Error ? e.message : '暫時無法取得，請稍後再試。')
    }
    setBusy(false)
  }

  return (
    <section className="g-card layered wk-swipe" ref={wSwipe.ref} {...wSwipe.handlers}>
      <h2 className="g-sec g-sec-nav">{wOff === 0 ? '本週回顧' : '那週回顧'}<NavArrows label={`${+week[0].slice(5, 7)}/${+week[0].slice(8)} – ${+week[6].slice(5, 7)}/${+week[6].slice(8)}`} onPrev={addDays(sun, -1) >= firstDay ? () => wSwipe.move(-1) : undefined} onNext={wOff < 0 ? () => wSwipe.move(1) : undefined} /></h2>
      <div className="week-row">
        {week.map((d, i) => {
          const f = d <= today && stageOf(data.water[d] ?? 0, goal) === 4 ? flowerOf(dayFlower(data, d)) : undefined
          return (
            <div key={d} className={'wk-day' + (d === today ? ' today' : '') + (d > today ? ' future' : '')}>
              <div className="wk-pot">{f ? <span className="wk-flower" style={{ ...spriteStyle(f, 'g4'), aspectRatio: `${(f.gsizes ?? f.sizes.slice(2))[2][0]} / ${(f.gsizes ?? f.sizes.slice(2))[2][1]}`, ['--r' as string]: (f.gsizes ?? f.sizes.slice(2))[2][0] / (f.gsizes ?? f.sizes.slice(2))[2][1] }} title={f.name} /> : <i className="wk-empty" />}</div>
              <small>{'日一二三四五六'[i]}</small>
            </div>
          )
        })}
      </div>
      {!blooms.length && <p className="g-hint wk-hint">這週還沒有開花，喝水達標就會開出第一朵。</p>}
      <div className="week">
        <div><small>開了幾朵花</small><b>{blooms.length} / 7 朵</b></div>
        <div><small>平均喝水</small><b>{fmt(avg)} ml</b></div>
        <div><small>步數最多</small><b>{best ? `週${'日一二三四五六'[parseISO(best.d).getDay()]} ${fmt(best.s)}` : '—'}</b></div>
        <div><small>連續記錄</small><b>{st} 天</b></div>
      </div>
      {tip ? <div className="week-tip"><Icon name="sparkle" size={18} /><p>{tip}</p></div> : (
        <button className="g-btn" onClick={askGoal} disabled={busy}><Icon name="sparkle" size={16} />{busy ? 'Claude 思考中…' : '請 Claude 給下週小目標'}</button>
      )}
      {err && <p className="g-hint warn">{err}</p>}
    </section>
  )
}
