import { useEffect, useRef } from 'react'
import { CLASSES, CLASS_ORDER, accuracy, winProb } from './review.js'
import { applyMove, toSAN } from './chess.js'

export function Badge({ cls, size = 'md' }) {
  const c = CLASSES[cls]
  if (!c) return null
  return (
    <span className={`badge badge-${size}`} style={{ background: c.color }} title={`${c.zh} (${c.en})`}>
      {c.icon}
    </span>
  )
}

function EvalGraph({ evals, results, index, onSelect }) {
  const W = 260
  const H = 80
  const n = evals.length
  if (n < 2) return null
  const x = (i) => (i / (n - 1)) * W
  const y = (s) => (s == null ? H / 2 : H - winProb(s) * H)
  const known = evals.map((s, i) => [i, s]).filter(([, s]) => s != null)
  const line = known.map(([i, s]) => `${x(i).toFixed(1)},${y(s).toFixed(1)}`).join(' ')
  const area = known.length ? `0,${H} ${line} ${x(known[known.length - 1][0]).toFixed(1)},${H}` : ''

  const handle = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - rect.left) / rect.width) * (n - 1))
    onSelect(Math.max(0, Math.min(n - 1, i)))
  }

  return (
    <svg className="eval-graph" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={handle}>
      <rect x="0" y="0" width={W} height={H} fill="#403d39" />
      {area && <polygon points={area} fill="#f2f2f2" />}
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#888" strokeWidth="0.5" strokeDasharray="3 3" />
      <line x1={x(index)} y1="0" x2={x(index)} y2={H} stroke="#3b82f6" strokeWidth="1.5" />
      {results.map((r, i) => {
        if (!['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(r.cls)) return null
        const s = evals[i + 1]
        return <circle key={i} cx={x(i + 1)} cy={y(s)} r="3" fill={CLASSES[r.cls].color} stroke="#222" strokeWidth="0.6" />
      })}
    </svg>
  )
}

export default function ReviewPanel({ plies, results, evals, analyzedCount, total, index, setIndex, onExit, history }) {
  const done = analyzedCount >= total
  const listRef = useRef(null)

  // 鍵盤左右鍵切換
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') setIndex((i) => Math.min(total, i + 1))
      else if (e.key === 'Home') setIndex(0)
      else if (e.key === 'End') setIndex(total)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setIndex, total])

  // 讓目前這步保持在可視範圍
  useEffect(() => {
    const el = listRef.current?.querySelector('.mv.current')
    el?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const counts = { w: {}, b: {} }
  results.forEach((r, i) => {
    const color = plies[i].before.turn
    counts[color][r.cls] = (counts[color][r.cls] || 0) + 1
  })
  const accW = accuracy(results, plies, 'w')
  const accB = accuracy(results, plies, 'b')

  // 目前這一步的說明
  const plyIdx = index - 1
  const cur = plyIdx >= 0 ? results[plyIdx] : null
  const curPly = plyIdx >= 0 ? plies[plyIdx] : null
  let bestSan = null
  if (cur && curPly?.bestMove && !['best', 'brilliant', 'great', 'book'].includes(cur.cls)) {
    try {
      const after = applyMove(curPly.before, curPly.bestMove, curPly.bestPromo || 'q')
      bestSan = toSAN(curPly.before, curPly.bestMove, curPly.bestPromo || 'q', after)
    } catch {
      bestSan = null
    }
  }

  const movePairs = []
  for (let i = 1; i < history.length; i += 2) movePairs.push([i, i + 1 < history.length ? i + 1 : null])

  const moveCell = (h) => {
    if (h == null) return <span className="mv" />
    const r = results[h - 1]
    return (
      <span className={`mv clickable ${h === index ? 'current' : ''}`} onClick={() => setIndex(h)}>
        {r && <Badge cls={r.cls} size="sm" />}
        {history[h].san}
      </span>
    )
  }

  return (
    <aside className="panel review-panel">
      <div className="review-head">
        <h2>📊 對局回顧</h2>
        <button className="small" onClick={onExit}>返回</button>
      </div>

      {!done && (
        <div className="progress">
          <div className="progress-text">引擎分析中… {analyzedCount} / {total}</div>
          <div className="progress-bar"><div style={{ width: `${(analyzedCount / Math.max(1, total)) * 100}%` }} /></div>
        </div>
      )}

      <EvalGraph evals={evals} results={results} index={index} onSelect={setIndex} />

      {/* 本步說明 */}
      <div className="explain">
        {index === 0 && <div className="muted">起始局面。使用 ◀ ▶ 或鍵盤方向鍵逐步檢視。</div>}
        {index > 0 && !cur && <div className="muted">這一步還在分析中…</div>}
        {cur && (
          <>
            <div className="explain-title" style={{ color: CLASSES[cur.cls].color }}>
              <Badge cls={cur.cls} />
              <span>
                {Math.ceil(index / 2)}{curPly.before.turn === 'w' ? '.' : '...'} {curPly.san} 是{CLASSES[cur.cls].zh}
                <span className="en">（{CLASSES[cur.cls].en}）</span>
              </span>
            </div>
            <div className="explain-desc">{CLASSES[cur.cls].desc}</div>
            {bestSan && <div className="explain-best">★ 最佳著法：<b>{bestSan}</b>（棋盤上的綠色箭頭）</div>}
          </>
        )}
      </div>

      <div className="nav">
        <button onClick={() => setIndex(0)} disabled={index === 0}>⏮</button>
        <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>◀</button>
        <button onClick={() => setIndex((i) => Math.min(total, i + 1))} disabled={index === total}>▶</button>
        <button onClick={() => setIndex(total)} disabled={index === total}>⏭</button>
      </div>

      <ol className="moves review-moves" ref={listRef}>
        {movePairs.map(([a, b], i) => (
          <li key={i}>
            <span className="num">{i + 1}.</span>
            {moveCell(a)}
            {moveCell(b)}
          </li>
        ))}
      </ol>

      <table className="summary">
        <thead>
          <tr>
            <th>白方</th>
            <th />
            <th>黑方</th>
          </tr>
        </thead>
        <tbody>
          <tr className="acc">
            <td>{accW == null ? '—' : accW.toFixed(1)}</td>
            <td>準確度</td>
            <td>{accB == null ? '—' : accB.toFixed(1)}</td>
          </tr>
          {CLASS_ORDER.map((k) => (
            <tr key={k}>
              <td style={{ color: CLASSES[k].color }}>{counts.w[k] || 0}</td>
              <td className="cls-name">
                <Badge cls={k} size="sm" />
                {CLASSES[k].zh}
              </td>
              <td style={{ color: CLASSES[k].color }}>{counts.b[k] || 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  )
}
