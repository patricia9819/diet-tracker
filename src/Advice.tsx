import { useMemo, useState, type ReactNode } from 'react'
import type { useStore } from './store'
import { friendlyError, getAdvice } from './ai'
import { Icon } from './icons'
import { PageHead } from './ui'
import { dietBrief } from './diet'
import type { AdviceArea } from './types'
import { addDays, fmtDate, todayISO } from './util'
import { buildReport, GRADE_TEXT, overview, type Area, type Grade } from './review'

type Store = ReturnType<typeof useStore>

/** 簡單的 Markdown 顯示（只處理小標題、條列、粗體） */
function Md({ text }: { text: string }) {
  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))
  const out: ReactNode[] = []
  let list: ReactNode[] = []
  const flush = () => { if (list.length) { out.push(<ul key={out.length}>{list}</ul>); list = [] } }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (/^[-*•]\s+/.test(line)) { list.push(<li key={list.length}>{bold(line.replace(/^[-*•]\s+/, ''))}</li>); continue }
    flush()
    if (!line) continue
    if (/^#{1,4}\s/.test(line)) out.push(<h3 key={out.length}>{bold(line.replace(/^#+\s*/, ''))}</h3>)
    else out.push(<p key={out.length}>{bold(line)}</p>)
  }
  flush()
  return <div className="md">{out}</div>
}

export default function Advice({ store }: { store: Store }) {
  const { data, update } = store
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [idx, setIdx] = useState(0)
  const [more, setMore] = useState(false)
  const list = [...data.advice].reverse()
  const loggedDays = new Set(data.logs.filter((l) => l.date > addDays(todayISO(), -7)).map((l) => l.date)).size
  const areas = useMemo(() => overview(data), [data])

  const run = async () => {
    setBusy(true); setErr('')
    try {
      const r = await getAdvice(dietBrief(data.profile!), buildReport(data))
      update((d) => ({ ...d, advice: [...d.advice, { date: todayISO(), text: r.detail, title: r.title, summary: r.summary, tips: r.tips, areas: r.areas, links: r.links, priorities: r.priorities, plan: r.plan }].slice(-20) }))
      setIdx(0); setMore(false)
    } catch (e) { setErr(friendlyError(e)) }
    setBusy(false)
  }

  const cur = list[idx]
  return (
    <>
      <PageHead title="整體建議" en="Insights" />
      <div className="insight-hero"><BowlArt /></div>

      {cur ? (
        <section className="insight">
          <span className="tag-pill">{cur.date === todayISO() ? '今日建議' : `${fmtDate(cur.date)} 的建議`}</span>
          <h2 className="insight-title">{(cur.title ?? '整體建議').split(/[，,]/).map((x, i, a) => <span key={i}>{x}{i < a.length - 1 ? '，' : ''}</span>)}</h2>
          {cur.summary && <p className="insight-sum">{cur.summary}</p>}
        </section>
      ) : (
        <section className="insight">
          <span className="tag-pill">開始使用</span>
          <h2 className="insight-title"><span>飲食、體態、活動，</span><span>一次看整體</span></h2>
          <p className="insight-sum">下面是 App 依你最近的紀錄算出的三大面向評估。按「產生整體建議」，Claude 會以全方位體態管理顧問的角度，綜合飲食、體重體脂、步數、運動、睡眠、壓力與心率的所有紀錄，找出數據之間的因果關聯，排出最優先的調整，並給你兩週行動計畫。</p>
        </section>
      )}

      <h3 className="sec">三大面向評估</h3>
      <div className="rv-list">
        {areas.map((a) => <AreaCard key={a.key} a={a} ai={cur?.areas?.[a.key]} />)}
      </div>
      <p className="note">評估依最近 7–14 天的紀錄計算（不含今天）；{cur?.areas ? `Claude 的評語來自${cur.date === todayISO() ? '今天' : fmtDate(cur.date)}的建議。` : '按下方按鈕後會加上 Claude 的評語。'}</p>

      {cur?.priorities?.length ? (
        <section className="block">
          <h3 className="sec">最優先的調整</h3>
          <ol className="rv-pri">
            {cur.priorities.map((x, i) => (
              <li key={i}><span className="rv-no">{i + 1}</span><div><b>{x.title}</b><p>{x.why}</p>{x.target && <span className="chip-s accent"><Icon name="target" size={14} />{x.target}</span>}</div></li>
            ))}
          </ol>
        </section>
      ) : null}
      {cur?.links?.length ? (
        <section className="block">
          <h3 className="sec">數據之間的關聯</h3>
          <div className="rv-links">
            {cur.links.map((x, i) => (
              <div className="rv-link" key={i}>
                <div className="rv-chain"><span>{x.from}</span><Icon name="chevron" size={16} /><span>{x.to}</span></div>
                <p>{x.finding}</p>
                {x.action && <p className="rv-do"><Icon name="check" size={15} />{x.action}</p>}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {cur?.plan?.length ? (
        <section className="block">
          <h3 className="sec">兩週行動計畫</h3>
          {cur.plan.map((w) => (
            <div className="rv-week" key={w.when}><b>{w.when}</b><ul>{w.items.map((it) => <li key={it}>{it}</li>)}</ul></div>
          ))}
        </section>
      ) : null}
      {cur?.tips?.length ? (
        <section className="block">
          <h3 className="sec">明天就能做的事</h3>
          {cur.tips.map((t) => (
            <div className="tip" key={t.text}><Icon name={t.icon} size={22} /><span>{t.text}</span></div>
          ))}
        </section>
      ) : null}
      {cur?.text && (
        <section className="block">
          <button className="link-add" onClick={() => setMore(!more)} aria-expanded={more}>{more ? '收起完整顧問報告' : '看完整顧問報告'}<Icon name={more ? 'chevronDown' : 'chevron'} size={16} /></button>
          {more && <Md text={cur.text} />}
        </section>
      )}
      {list.length > 1 && (
        <div className="hist">
          <button className="btn-line" disabled={idx >= list.length - 1} onClick={() => { setIdx(idx + 1); setMore(false) }}><Icon name="chevronLeft" size={16} />較舊</button>
          <span className="muted small">{idx + 1} / {list.length}</span>
          <button className="btn-line" disabled={idx === 0} onClick={() => { setIdx(idx - 1); setMore(false) }}>較新<Icon name="chevron" size={16} /></button>
        </div>
      )}

      <section className="block">
        {loggedDays < 3 && <p className="note">目前飲食紀錄還不多，建議記錄滿 3 天再產生，會比較準。</p>}
        <button className="btn-dark" onClick={run} disabled={busy}>
          <Icon name="sparkle" size={18} />{busy ? '顧問分析中，約 1–3 分鐘…' : cur ? '重新產生整體建議' : '產生整體建議'}
        </button>
        {err && <div className="alert">{err}</div>}
      </section>
      <p className="note">建議由 Claude 產生，會用到你 Claude 方案的使用額度。內容僅供參考，不能取代醫師或營養師的專業建議。</p>
    </>
  )
}

function AreaCard({ a, ai }: { a: Area; ai?: AdviceArea }) {
  const grade: Grade = ai?.grade ?? a.grade
  return (
    <article className="rv-card">
      <header className="rv-head">
        <span className="rv-ic"><Icon name={a.icon} size={20} /></span>
        <h4>{a.title}</h4>
        <span className={`rv-grade ${grade}`}>{GRADE_TEXT[grade]}</span>
      </header>
      <p className="rv-verdict">{ai?.headline || a.verdict}</p>
      {a.metrics.length > 0 && (
        <div className="rv-metrics">
          {a.metrics.map((m) => (
            <div key={m.label} className={`rv-m ${m.tone}`}>
              <span className="rv-l">{m.label}</span>
              <b>{m.value}</b>
              {m.note && <span className="rv-n">{m.note}</span>}
            </div>
          ))}
        </div>
      )}
      {ai && (ai.good.length > 0 || ai.improve.length > 0) && (
        <div className="rv-ai">
          {ai.good.map((x) => <p key={x} className="rv-pt good"><Icon name="check" size={16} />{x}</p>)}
          {ai.improve.map((x) => <p key={x} className="rv-pt fix"><Icon name="target" size={16} />{x}</p>)}
        </div>
      )}
    </article>
  )
}

/** 首圖：一碗優格與穀物（向量插畫） */
function BowlArt() {
  return (
    <svg viewBox="0 0 360 200" className="bowl-art" role="img" aria-label="一碗優格搭配藍莓與穀物">
      <defs>
        <radialGradient id="ba-light" cx="70%" cy="20%" r="80%"><stop offset="0" stopColor="var(--art-light)" /><stop offset="1" stopColor="var(--art-bg)" /></radialGradient>
        <linearGradient id="ba-bowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--art-bowl)" /><stop offset="1" stopColor="var(--art-bowl-2)" /></linearGradient>
      </defs>
      <rect width="360" height="200" fill="url(#ba-light)" />
      <g fill="var(--art-leaf)" opacity=".5">
        <path d="M300 -10c30 10 46 34 44 64-28-8-44-32-44-64z" />
        <path d="M262 8c22 14 28 34 20 56-20-14-28-34-20-56z" opacity=".7" />
        <path d="M330 60c22 14 28 34 20 56-20-14-28-34-20-56z" opacity=".6" />
      </g>
      <path d="M0 150 C80 135 200 135 360 160 L360 200 L0 200z" fill="var(--art-cloth)" />
      <ellipse cx="170" cy="168" rx="104" ry="14" fill="var(--art-shadow)" />
      <path d="M62 100h216c0 48-48 72-108 72S62 148 62 100z" fill="url(#ba-bowl)" />
      <ellipse cx="170" cy="100" rx="108" ry="26" fill="var(--art-rim)" />
      <ellipse cx="170" cy="102" rx="98" ry="21" fill="var(--art-yogurt)" />
      <g fill="var(--art-granola)">
        <circle cx="150" cy="95" r="5" /><circle cx="162" cy="100" r="4" /><circle cx="140" cy="102" r="4.5" /><circle cx="175" cy="94" r="4" />
        <circle cx="132" cy="96" r="3.5" /><circle cx="155" cy="106" r="3.5" /><circle cx="168" cy="108" r="3" /><circle cx="186" cy="101" r="3.5" />
      </g>
      <g fill="var(--art-berry)">
        <circle cx="198" cy="96" r="7" /><circle cx="212" cy="103" r="6.5" /><circle cx="206" cy="91" r="6" /><circle cx="222" cy="95" r="5.5" />
        <circle cx="120" cy="104" r="5" />
      </g>
      <g fill="var(--art-berry-hi)"><circle cx="196" cy="94" r="1.6" /><circle cx="210" cy="101" r="1.5" /><circle cx="204" cy="89" r="1.4" /></g>
    </svg>
  )
}
