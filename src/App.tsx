import { useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import Today from './Today'
import WeightView from './WeightView'
import Activity from './Activity'
import Advice from './Advice'
import Garden from './Garden'
import { dayTasks } from './garden'
import { gardenAssets } from './GardenScene'
import ProfilePage, { ProfileForm } from './Settings'
import { sortedWeights } from './util'
import { celebrate, Dialogs } from './dialogs'
import { Icon } from './icons'
import { PageHead, Sheet } from './ui'

type Tab = 'food' | 'body' | 'move' | 'garden' | 'insight' | 'me'

const TABS: { key: Tab; icon: string; label: string }[] = [
  { key: 'food', icon: 'food', label: '飲食' },
  { key: 'body', icon: 'body', label: '體態' },
  { key: 'move', icon: 'walk', label: '活動' },
  { key: 'garden', icon: 'flower', label: '花園' },
  { key: 'insight', icon: 'sparkle', label: '建議' },
  { key: 'me', icon: 'user', label: '我的' }
]

export default function App() {
  const store = useStore()
  const { data } = store
  const [tab, setTab] = useState<Tab>('food')

  // 今日任務剛好全部完成時，蓋下「今日完成」印章
  const ready = store.status === 'cloud' || store.status === 'local'
  const allDone = ready && !!data.profile && dayTasks(data).done
  const prevDone = useRef<boolean | null>(null)
  useEffect(() => {
    if (!ready) return
    if (prevDone.current === false && allDone) celebrate('stamp')
    prevDone.current = allDone
  }, [allDone, ready])

  // 閒置時先把花園主圖的圖片下載好，切到花園分頁就能馬上顯示
  const preloaded = useRef(false)
  useEffect(() => {
    if (!ready || !data.profile || preloaded.current) return
    preloaded.current = true
    const run = () => {
      const list = gardenAssets(data)
      let i = 0
      const next = () => {
        if (i >= list.length) return
        const img = new Image(); img.decoding = 'async'
        img.onload = img.onerror = next
        img.src = list[i++]
      }
      for (let k = 0; k < 4; k++) next() // 同時 4 張，不搶其他請求
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    const t = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : run()), 1200)
    return () => clearTimeout(t)
  }, [ready, data])

  if (store.status === 'loading' || store.status === 'error') {
    return (
      <div className="app">
        <main className="splash">
          <Icon name="leaf" size={40} className="accent" />
          {store.status === 'loading'
            ? <p className="muted">讀取你的紀錄…</p>
            : <p>暫時連不上你的資料。請確認網路連線，稍後再重新打開這個頁面。</p>}
        </main>
      </div>
    )
  }

  if (!data.profile) {
    return (
      <div className="app">
        <main>
          <PageHead title="歡迎" en="Welcome" />
          <p className="lead">先建立你的資料。紀錄會存在你 Claude 帳號的私人空間，只有你看得到。之前的 App 有資料的話，完成後到「我的 → 資料與隱私」匯入備份。</p>
          <ProfileForm store={store} onboarding />
        </main>
        <Dialogs />
      </div>
    )
  }

  const currentKg = sortedWeights(data.weights).pop()?.kg ?? data.profile.goalWeight
  const go = (t: Tab) => { setTab(t); document.getElementById('root')?.scrollTo(0, 0) }

  return (
    <div className={tab === 'garden' ? 'app garden-app' : 'app'}>
      <main>
        {store.saveError && <div className="alert">{store.saveError}</div>}
        {tab === 'food' && (
          <>
            {!data.profile.diet && (
              <div className="alert">
                請到「我的 → 個人資料與目標」設定飲食習慣（例如奶蛋素），食物清單和 Claude 的建議都會依此調整。
              </div>
            )}
            <Today store={store} currentKg={currentKg} goBody={() => go('body')} goGarden={() => go('garden')} />
          </>
        )}
        {tab === 'body' && <WeightView store={store} />}
        {tab === 'move' && <Activity store={store} />}
        {tab === 'garden' && <Garden store={store} />}
        {tab === 'insight' && <Advice store={store} />}
        {tab === 'me' && <ProfilePage store={store} />}
        <NavFix />
      </main>
      <nav className="tabs" aria-label="主要功能">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => go(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
            <Icon name={t.icon} size={24} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <Dialogs />
    </div>
  )
}

/** 看不到下方功能列時：手動把功能列往上移，並顯示診斷資訊方便回報 */
function NavFix() {
  const [open, setOpen] = useState(false)
  const read = () => { try { return Number(localStorage.getItem('nav-lift') || 0) || 0 } catch { return 0 } }
  const [lift, setLift] = useState(read)
  const w = window as unknown as { __navAuto?: number; __navInfo?: Record<string, unknown>; __navApply?: () => void }
  const set = (v: number) => {
    setLift(v)
    try { v ? localStorage.setItem('nav-lift', String(v)) : localStorage.removeItem('nav-lift') } catch { /* 無法儲存 */ }
    w.__navApply?.()
  }
  const vv = window.visualViewport
  const info = {
    inner: `${window.innerWidth}×${window.innerHeight}`, screen: `${screen.width}×${screen.height}`, outer: `${window.outerWidth}×${window.outerHeight}`,
    vv: vv ? `${Math.round(vv.width)}×${Math.round(vv.height)} @${Math.round(vv.offsetTop)}` : '-', dpr: window.devicePixelRatio,
    frame: window.top === window ? 'top' : 'iframe', auto: w.__navAuto ?? 0, manual: lift, ...w.__navInfo
  }
  return (
    <>
      <button className="navfix-link" onClick={() => setOpen(true)}>看不到下方功能列？</button>
      {open && (
        <Sheet title="調整功能列位置" onClose={() => setOpen(false)} pop>
          <p className="lead">如果螢幕最下面的功能列被切掉，把它往上移到完整出現為止。這個設定只存在這支手機。</p>
          <label className="field">往上移 {lift} px
            <input type="range" min={0} max={200} step={5} value={lift} onChange={(e) => set(Number(e.target.value))} />
          </label>
          <div className="btn-pair">
            <button className="btn-line" onClick={() => set(0)}>恢復預設</button>
            <button className="btn-dark" onClick={() => setOpen(false)}>完成</button>
          </div>
          <p className="note">診斷資訊（截圖給 Claude 可幫助修正）：{Object.entries(info).map(([k, v]) => `${k} ${v}`).join('・')}</p>
        </Sheet>
      )}
    </>
  )
}
