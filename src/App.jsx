import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FILES,
  createInitialState,
  legalMovesFrom,
  applyMove,
  getStatus,
  findKing,
  toSAN,
  opponent,
} from './chess.js'
import { MATE } from './ai.js'
import { playMove, playCapture, unlockAudio } from './sound.js'
import ReviewPanel, { Badge } from './Review.jsx'
import { classifyGame } from './review.js'
import { PieceSVG } from './pieces.jsx'

const NAME = { k: '國王', q: '皇后', r: '城堡', b: '主教', n: '騎士', p: '士兵' }
const COLOR_NAME = { w: '白方', b: '黑方' }
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

const TIME_CONTROL = 10 * 60 * 1000 // 每人 10 分鐘

const LEVELS = {
  easy: { label: '簡單', options: { maxDepth: 1, timeLimit: 500, randomness: 180 } },
  // 約 Elo 1300：深度 3 搜尋，多數時候走好棋，偶爾走次佳著法，每局約 1~2 次漏著
  medium: {
    label: '中等',
    elo: 1300,
    options: {
      maxDepth: 3,
      timeLimit: 2500,
      skill: { temperature: 45, maxLoss: 150, blunder: 0.06, blunderWindow: 400 },
    },
  },
  hard: { label: '困難', options: { maxDepth: 5, timeLimit: 3000, randomness: 0 } },
}

// 電腦落子速度：delay = 最少思考時間、anim = 棋子滑動動畫時間（毫秒）
const AI_SPEEDS = {
  slow: { label: '慢', delay: 1000, anim: 500 },
  normal: { label: '中', delay: 500, anim: 320 },
  fast: { label: '快', delay: 250, anim: 200 },
}
const HUMAN_ANIM = 120

const EVAL_OPTIONS = { maxDepth: 4, timeLimit: 1200 }

const newGameEntry = () => [{ state: createInitialState(), lastMove: null, san: null, captured: null }]

// 判斷該方是否還有足以將死的子力（超時判定用）
function hasMatingMaterial(board, color) {
  let minors = 0
  for (const row of board)
    for (const p of row) {
      if (!p || p.color !== color) continue
      if (p.type === 'p' || p.type === 'r' || p.type === 'q') return true
      if (p.type === 'b' || p.type === 'n') minors++
    }
  return minors >= 2
}

function formatTime(ms) {
  const t = Math.max(0, ms)
  if (t < 10000) {
    // 少於 10 秒顯示十分位
    return `0:0${Math.floor(t / 1000)}.${Math.floor((t % 1000) / 100)}`
  }
  const total = Math.ceil(t / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function Piece({ piece, anim }) {
  // anim = { dx, dy, ms }：從相對位置滑到目前格子
  const style = anim ? { '--dx': anim.dx, '--dy': anim.dy, '--dur': `${anim.ms}ms` } : undefined
  return (
    <span
      className={`piece ${piece.color === 'w' ? 'white' : 'black'}${anim ? ' moving' : ''}`}
      style={style}
      title={COLOR_NAME[piece.color] + NAME[piece.type]}
    >
      <PieceSVG type={piece.type} color={piece.color} />
    </span>
  )
}

export default function App() {
  const [settings, setSettings] = useState({ mode: 'ai', humanColor: 'w', level: 'medium' })
  const [showSetup, setShowSetup] = useState(true)
  const [history, setHistory] = useState(newGameEntry)
  const [selected, setSelected] = useState(null)
  const [pendingPromotion, setPendingPromotion] = useState(null)
  const [flipped, setFlipped] = useState(false)
  const [clocks, setClocks] = useState({ w: TIME_CONTROL, b: TIME_CONTROL })
  const [flag, setFlag] = useState(null) // 超時的一方
  const [thinking, setThinking] = useState(false)
  const [evalInfo, setEvalInfo] = useState({ score: 0, depth: 0 })
  const [showEval, setShowEval] = useState(true)
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem('chess-sound') !== 'off')
  const [aiSpeed, setAiSpeed] = useState(() => localStorage.getItem('chess-ai-speed') || 'normal')
  const speedRef = useRef(AI_SPEEDS[aiSpeed] ?? AI_SPEEDS.normal)
  speedRef.current = AI_SPEEDS[aiSpeed] ?? AI_SPEEDS.normal
  useEffect(() => localStorage.setItem('chess-ai-speed', aiSpeed), [aiSpeed])
  const [resigned, setResigned] = useState(null) // 認輸的一方
  // 對局回顧
  const [reviewing, setReviewing] = useState(false)
  const [reviewIdx, setReviewIdx] = useState(0)
  const [reviewData, setReviewData] = useState([])
  const [reviewFinal, setReviewFinal] = useState(null)

  const current = history[history.length - 1]

  // ---------- 音效：只在新增一步棋時播放（悔棋、重新開始不播放） ----------
  const prevLenRef = useRef(history.length)
  useEffect(() => {
    const grew = history.length > prevLenRef.current
    prevLenRef.current = history.length
    if (!grew || !soundOn) return
    const play = current.captured ? playCapture : playMove
    // 電腦的棋等棋子滑到定位才發出聲音
    const byAI = settings.mode === 'ai' && current.state.turn === settings.humanColor
    if (!byAI) return play()
    const t = setTimeout(play, speedRef.current.anim * 0.85)
    return () => clearTimeout(t)
  }, [history, current, soundOn, settings])

  useEffect(() => {
    localStorage.setItem('chess-sound', soundOn ? 'on' : 'off')
  }, [soundOn])
  const { state } = current
  const status = useMemo(() => getStatus(state), [state])
  const boardOver = ['checkmate', 'stalemate', 'insufficient', 'fifty'].includes(status)
  const gameOver = boardOver || !!flag || !!resigned
  const isAI = settings.mode === 'ai'
  const aiColor = isAI ? opponent(settings.humanColor) : null
  const aiTurn = isAI && state.turn === aiColor
  const running = !showSetup && !gameOver

  // ---------- 計時器 ----------
  const lastTickRef = useRef(null)
  useEffect(() => {
    if (!running) {
      lastTickRef.current = null
      return
    }
    lastTickRef.current = performance.now()
    const turn = state.turn
    const id = setInterval(() => {
      const now = performance.now()
      const elapsed = now - lastTickRef.current
      lastTickRef.current = now
      setClocks((c) => {
        const left = c[turn] - elapsed
        if (left <= 0) setFlag(turn)
        return { ...c, [turn]: Math.max(0, left) }
      })
    }, 100)
    return () => {
      // 換手時把最後一小段時間扣掉
      if (lastTickRef.current != null) {
        const elapsed = performance.now() - lastTickRef.current
        setClocks((c) => ({ ...c, [turn]: Math.max(0, c[turn] - elapsed) }))
      }
      clearInterval(id)
    }
  }, [running, state])

  // ---------- 人機 Worker ----------
  const aiWorkerRef = useRef(null)
  const evalWorkerRef = useRef(null)
  const aiReqRef = useRef(0)
  const evalReqRef = useRef(0)
  const aiBaseRef = useRef(null)
  const aiStartRef = useRef(0)
  const aiTimerRef = useRef(null)

  useEffect(() => {
    const aiW = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' })
    const evW = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' })
    aiWorkerRef.current = aiW
    evalWorkerRef.current = evW
    aiW.onmessage = (e) => {
      const { id, move, promo } = e.data
      if (id !== aiReqRef.current || !move) return
      // 保證電腦至少「想」一段時間，讓玩家看得清楚
      const wait = Math.max(0, speedRef.current.delay - (performance.now() - aiStartRef.current))
      aiTimerRef.current = setTimeout(() => {
        if (id !== aiReqRef.current) return
        setThinking(false)
        commitMove(aiBaseRef.current, move, promo || 'q')
      }, wait)
    }
    evW.onmessage = (e) => {
      const { id, score, depth } = e.data
      if (id !== evalReqRef.current) return
      setEvalInfo({ score, depth })
    }
    return () => {
      aiW.terminate()
      evW.terminate()
    }
  }, [])

  // 輪到電腦時請求走法
  useEffect(() => {
    if (!aiTurn || !running) return
    const id = ++aiReqRef.current
    aiBaseRef.current = state
    aiStartRef.current = performance.now()
    setThinking(true)
    aiWorkerRef.current.postMessage({ id, state, options: LEVELS[settings.level].options })
    return () => {
      if (aiReqRef.current === id) aiReqRef.current++ // 作廢這次請求
      clearTimeout(aiTimerRef.current)
      setThinking(false)
    }
  }, [aiTurn, running, state, settings.level])

  // 每步之後更新局勢評估
  useEffect(() => {
    const id = ++evalReqRef.current
    if (status === 'checkmate') {
      setEvalInfo({ score: state.turn === 'w' ? -MATE : MATE, depth: 0 })
      return
    }
    if (boardOver) {
      setEvalInfo({ score: 0, depth: 0 })
      return
    }
    evalWorkerRef.current?.postMessage({ id, state, options: EVAL_OPTIONS })
  }, [state, status, boardOver])

  const moves = useMemo(
    () => (selected ? legalMovesFrom(state, selected.r, selected.c) : []),
    [state, selected],
  )


  const captured = useMemo(() => {
    const res = { w: [], b: [] } // res.w = 白方吃掉的子
    for (const h of history) {
      if (h.captured) res[h.captured.color === 'w' ? 'b' : 'w'].push(h.captured)
    }
    const order = ['q', 'r', 'b', 'n', 'p']
    res.w.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
    res.b.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
    return res
  }, [history])
  const score = (list) => list.reduce((s, p) => s + VALUE[p.type], 0)
  const diff = score(captured.w) - score(captured.b)

  function commitMove(base, move, promoteTo = 'q') {
    const next = applyMove(base, move, promoteTo)
    const san = toSAN(base, move, promoteTo, next)
    const { captured: cap, ...nextState } = next
    const promo = move.promotion ? promoteTo : undefined
    setHistory((h) => [...h, { state: nextState, lastMove: move, san, captured: cap, promo }])
    setSelected(null)
    setPendingPromotion(null)
  }

  function handleSquare(r, c) {
    if (gameOver || pendingPromotion || aiTurn || showSetup || reviewing) return
    const piece = state.board[r][c]
    if (selected) {
      const move = moves.find((m) => m.to.r === r && m.to.c === c)
      if (move) {
        if (move.promotion) setPendingPromotion(move)
        else commitMove(state, move)
        return
      }
      if (selected.r === r && selected.c === c) {
        setSelected(null)
        return
      }
    }
    if (piece && piece.color === state.turn) setSelected({ r, c })
    else setSelected(null)
  }

  // 人機模式下悔棋要退回到玩家的回合（輪到玩家時退兩步，電腦思考中退一步）
  const undoCount = isAI && !aiTurn ? 2 : 1
  const canUndo = !flag && !resigned && history.length > undoCount

  function undo() {
    if (!canUndo) return
    setHistory((h) => h.slice(0, -undoCount))
    setSelected(null)
    setPendingPromotion(null)
  }

  function startGame(next) {
    const s = next ?? settings
    let humanColor = s.humanColor
    if (humanColor === 'random') humanColor = Math.random() < 0.5 ? 'w' : 'b'
    setSettings({ ...s, humanColor })
    setHistory(newGameEntry())
    setSelected(null)
    setPendingPromotion(null)
    setClocks({ w: TIME_CONTROL, b: TIME_CONTROL })
    setFlag(null)
    setResigned(null)
    stopReview()
    setEvalInfo({ score: 0, depth: 0 })
    setFlipped(s.mode === 'ai' && humanColor === 'b')
    setShowSetup(false)
  }

  // ---------- 對局回顧 ----------
  const reviewWorkerRef = useRef(null)

  function stopReview() {
    reviewWorkerRef.current?.terminate()
    reviewWorkerRef.current = null
    setReviewing(false)
    setReviewData([])
    setReviewFinal(null)
  }

  function startReview() {
    stopReview()
    const w = new Worker(new URL('./review.worker.js', import.meta.url), { type: 'module' })
    reviewWorkerRef.current = w
    const items = history.slice(1).map((h, i) => ({ state: history[i].state, move: h.lastMove, promo: h.promo }))
    w.onmessage = (e) => {
      if (reviewWorkerRef.current !== w) return
      const d = e.data
      if (d.final) {
        setReviewFinal(d.score)
        w.terminate()
      } else setReviewData((arr) => [...arr, d])
    }
    w.postMessage({ id: 1, items, finalState: state })
    setReviewIdx(history.length - 1)
    setReviewing(true)
  }

  useEffect(() => () => reviewWorkerRef.current?.terminate(), [])

  function resign() {
    if (gameOver || showSetup) return
    setResigned(isAI ? settings.humanColor : state.turn)
    setSelected(null)
    setPendingPromotion(null)
  }

  const reviewPlies = useMemo(() => {
    if (!reviewing) return []
    return reviewData.map((d, i) => ({
      ...d,
      before: history[i].state,
      after: { board: history[i + 1].state.board, captured: history[i + 1].captured },
      move: history[i + 1].lastMove,
      promo: history[i + 1].promo,
      san: history[i + 1].san,
    }))
  }, [reviewing, reviewData, history])
  const reviewResults = useMemo(() => classifyGame(reviewPlies), [reviewPlies])
  const reviewEvals = useMemo(() => {
    if (!reviewing) return []
    const ev = history.map((_, k) => (k < reviewData.length ? reviewData[k].bestScore : null))
    // 終局局面：將死時直接給滿分
    const last = history.length - 1
    if (status === 'checkmate') ev[last] = state.turn === 'w' ? -MATE : MATE
    else if (reviewFinal != null) ev[last] = reviewFinal
    return ev
  }, [reviewing, reviewData, reviewFinal, history, status, state])

  // 畫面上顯示的局面（回顧時可切換到任一步）
  const view = reviewing ? history[reviewIdx] : current
  const viewState = view.state
  const viewLast = view.lastMove
  const viewStatus = useMemo(() => getStatus(viewState), [viewState])
  const viewChecked =
    viewStatus === 'check' || viewStatus === 'checkmate' ? findKing(viewState.board, viewState.turn) : null
  const viewResult = reviewing && reviewIdx > 0 ? reviewResults[reviewIdx - 1] : null
  const viewPly = reviewing && reviewIdx > 0 ? reviewPlies[reviewIdx - 1] : null
  const showBestArrow =
    viewResult && viewPly?.bestMove && !['best', 'brilliant', 'great', 'book'].includes(viewResult.cls)
  const barScore = reviewing ? (reviewEvals[reviewIdx] ?? evalInfo.score) : evalInfo.score

  let message
  if (resigned) {
    message = `${COLOR_NAME[resigned]}認輸，${COLOR_NAME[opponent(resigned)]}獲勝 🎉`
  } else if (flag) {
    const winner = opponent(flag)
    message = hasMatingMaterial(state.board, winner)
      ? `${COLOR_NAME[flag]}超時！${COLOR_NAME[winner]}獲勝 🎉`
      : `${COLOR_NAME[flag]}超時，但${COLOR_NAME[winner]}子力不足，和局`
  } else {
    switch (status) {
      case 'checkmate':
        message = `將死！${COLOR_NAME[opponent(state.turn)]}獲勝 🎉`
        break
      case 'stalemate':
        message = `逼和！${COLOR_NAME[state.turn]}無棋可走，和局`
        break
      case 'insufficient':
        message = '雙方子力不足以將死，和局'
        break
      case 'fifty':
        message = '五十步規則，和局'
        break
      case 'check':
        message = `${COLOR_NAME[state.turn]}被將軍！`
        break
      default:
        message = `輪到${COLOR_NAME[state.turn]}`
    }
    if (aiTurn && thinking && !gameOver) message += '（電腦思考中…）'
  }

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]
  const topColor = flipped ? 'w' : 'b'
  const bottomColor = flipped ? 'b' : 'w'

  const playerLabel = (color) => {
    if (!isAI) return COLOR_NAME[color]
    return color === aiColor ? `🤖 電腦（${LEVELS[settings.level].label}）` : '🙂 你'
  }

  // 記譜分組成「回合」
  const movePairs = []
  for (let i = 1; i < history.length; i += 2) {
    movePairs.push([history[i].san, history[i + 1]?.san])
  }

  // 最新一步的滑動動畫（回顧模式不播放）
  const animMap = {}
  if (!reviewing && current.lastMove) {
    const mv = current.lastMove
    const byAI = isAI && current.state.turn === settings.humanColor
    const ms = byAI ? speedRef.current.anim : HUMAN_ANIM
    const f = flipped ? -1 : 1
    const add = (from, to) => {
      animMap[`${to.r}-${to.c}`] = { dx: (from.c - to.c) * f, dy: (from.r - to.r) * f, ms }
    }
    add(mv.from, mv.to)
    if (mv.castle) {
      const row = mv.from.r
      if (mv.castle === 'K') add({ r: row, c: 7 }, { r: row, c: 5 })
      else add({ r: row, c: 0 }, { r: row, c: 3 })
    }
  }

  const isLast = (r, c) =>
    viewLast && ((viewLast.from.r === r && viewLast.from.c === c) || (viewLast.to.r === r && viewLast.to.c === c))

  const playerBar = (color) => (
    <div className="player-bar">
      <div className="player-info">
        <span className={`turn-dot ${color}`} />
        <span className="player-name">{playerLabel(color)}</span>
        <CapturedRow pieces={captured[color]} adv={color === 'w' ? diff : -diff} />
      </div>
      <Clock ms={clocks[color]} active={running && state.turn === color} flagged={flag === color} />
    </div>
  )

  return (
    <div className="app" onPointerDown={unlockAudio}>
      <h1>♞ 西洋棋</h1>
      <div className={`status ${flag || resigned ? 'checkmate' : status}`}>
        <span className={`turn-dot ${state.turn}`} />
        {message}
      </div>

      <div className="layout">
        <div className="board-area">
          {playerBar(topColor)}
          <div className="board-row">
            <div className="board-wrap">
              <div className="board">
                {rows.map((r) =>
                  cols.map((c) => {
                    const piece = viewState.board[r][c]
                    const light = (r + c) % 2 === 0 // h1（右下角）為白格
                    const target = moves.find((m) => m.to.r === r && m.to.c === c)
                    const isSel = selected && selected.r === r && selected.c === c
                    const isCheck = viewChecked && viewChecked.r === r && viewChecked.c === c
                    const hasBadge = viewResult && viewLast && viewLast.to.r === r && viewLast.to.c === c
                    let cls = [
                      'square',
                      light ? 'light' : 'dark',
                      isSel && 'selected',
                      isLast(r, c) && 'last',
                      isCheck && 'in-check',
                    ]
                      .filter(Boolean)
                      .join(' ')
                    if (hasBadge) cls += ' badge-' + viewResult.cls
                    return (
                      <div key={`${r}-${c}`} className={cls} onClick={() => handleSquare(r, c)}>
                        {c === cols[0] && <span className="coord rank">{8 - r}</span>}
                        {r === rows[7] && <span className="coord file">{FILES[c]}</span>}
                        {piece && (
                          <Piece
                            key={animMap[`${r}-${c}`] ? `m${history.length}` : 'p'}
                            piece={piece}
                            anim={animMap[`${r}-${c}`]}
                          />
                        )}
                        {target && <span className={piece || target.enPassant ? 'hint capture' : 'hint'} />}
                        {hasBadge && (
                          <span className="square-badge">
                            <Badge cls={viewResult.cls} />
                          </span>
                        )}
                      </div>
                    )
                  }),
                )}
              </div>
              {showBestArrow && <Arrow move={viewPly.bestMove} flipped={flipped} />}

              {pendingPromotion && (
                <div className="overlay">
                  <div className="promo">
                    <p>士兵升變為：</p>
                    <div className="promo-choices">
                      {['q', 'r', 'b', 'n'].map((t) => (
                        <button key={t} onClick={() => commitMove(state, pendingPromotion, t)} title={NAME[t]}>
                          <Piece piece={{ type: t, color: state.turn }} />
                        </button>
                      ))}
                    </div>
                    <button className="link" onClick={() => setPendingPromotion(null)}>取消</button>
                  </div>
                </div>
              )}

              {gameOver && !showSetup && !reviewing && (
                <div className="overlay">
                  <div className="promo">
                    <p className="big">{message}</p>
                    <div className="row-buttons">
                      <button className="primary" onClick={startReview} disabled={history.length <= 1}>📊 對局回顧</button>
                      <button onClick={() => startGame()}>再來一局</button>
                      <button onClick={() => setShowSetup(true)}>更換模式</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {showEval && <EvalBar score={barScore} flipped={flipped} />}
          </div>
          {playerBar(bottomColor)}
        </div>

        {reviewing ? (
          <ReviewPanel
            plies={reviewPlies}
            results={reviewResults}
            evals={reviewEvals}
            analyzedCount={reviewData.length}
            total={history.length - 1}
            index={reviewIdx}
            setIndex={setReviewIdx}
            onExit={() => stopReview()}
            history={history}
          />
        ) : (
        <aside className="panel">
          <div className="mode-tag">
            {isAI
              ? `人機對弈 · ${LEVELS[settings.level].label} · 你執${settings.humanColor === 'w' ? '白' : '黑'}`
              : '雙人對弈'}
            <span className="tc">⏱ 每人 10 分鐘</span>
          </div>
          <div className="buttons">
            <button onClick={() => setShowSetup(true)}>＋ 新對局 / 選擇模式</button>
            <button onClick={undo} disabled={!canUndo}>
              ↶ 悔棋
            </button>
            {gameOver ? (
              <button onClick={startReview} disabled={history.length <= 1}>📊 對局回顧</button>
            ) : (
              <button onClick={resign} disabled={showSetup}>🏳 認輸</button>
            )}
            <button onClick={() => setFlipped((f) => !f)}>⇅ 翻轉棋盤</button>
            <button onClick={() => setShowEval((v) => !v)}>{showEval ? '隱藏評估條' : '顯示評估條'}</button>
            <button onClick={() => setSoundOn((v) => !v)}>{soundOn ? '🔊 音效：開' : '🔇 音效：關'}</button>
            {isAI && (
              <button
                onClick={() => setAiSpeed((v) => (v === 'slow' ? 'normal' : v === 'normal' ? 'fast' : 'slow'))}
                title="電腦落子的速度"
              >
                🐢 電腦速度：{AI_SPEEDS[aiSpeed]?.label ?? '中'}
              </button>
            )}
          </div>
          {showEval && (
            <div className="eval-text">
              局勢評估：<b>{formatEval(evalInfo.score)}</b>
              {evalInfo.depth > 0 && <span className="muted">（深度 {evalInfo.depth}）</span>}
            </div>
          )}
          <h2>棋譜</h2>
          <ol className="moves">
            {movePairs.length === 0 && <li className="empty">尚未落子，白方先行</li>}
            {movePairs.map(([w, b], i) => (
              <li key={i}>
                <span className="num">{i + 1}.</span>
                <span className="mv">{w}</span>
                <span className="mv">{b ?? ''}</span>
              </li>
            ))}
          </ol>
        </aside>
        )}
      </div>

      <div className="version">版本：{__BUILD_TIME__}</div>

      {showSetup && (
        <SetupModal
          initial={settings}
          onStart={startGame}
          onCancel={() => setShowSetup(false)}
          firstTime={history.length === 1 && clocks.w === TIME_CONTROL}
        />
      )}
    </div>
  )
}

function formatEval(score) {
  if (Math.abs(score) > MATE - 1000) {
    const plies = MATE - Math.abs(score)
    const n = Math.max(1, Math.ceil(plies / 2))
    if (plies === 0) return score > 0 ? '1-0' : '0-1'
    return `${score > 0 ? '' : '-'}M${n}`
  }
  const v = score / 100
  return (v > 0 ? '+' : '') + v.toFixed(1)
}

function EvalBar({ score, flipped }) {
  let whitePct
  if (Math.abs(score) > MATE - 1000) whitePct = score > 0 ? 100 : 0
  else whitePct = 100 / (1 + Math.pow(10, -score / 400))
  if (Math.abs(score) <= MATE - 1000) whitePct = Math.min(97, Math.max(3, whitePct))
  const label = formatEval(score)
  const whiteAhead = score >= 0
  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''}`} title={`局勢評估 ${label}`}>
      <div className="eval-white" style={{ height: `${whitePct}%` }} />
      <span className={`eval-label ${whiteAhead ? 'on-white' : 'on-black'}`}>{label}</span>
    </div>
  )
}

// 在棋盤上畫出最佳著法箭頭
function Arrow({ move, flipped }) {
  const pos = (r, c) => {
    const rr = flipped ? 7 - r : r
    const cc = flipped ? 7 - c : c
    return [cc + 0.5, rr + 0.5]
  }
  const [x1, y1] = pos(move.from.r, move.from.c)
  const [x2, y2] = pos(move.to.r, move.to.c)
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const ex = x2 - (dx / len) * 0.3
  const ey = y2 - (dy / len) * 0.3
  return (
    <svg className="arrow-layer" viewBox="0 0 8 8">
      <defs>
        <marker id="best-arrow" markerWidth="3" markerHeight="3" refX="1.5" refY="1.5" orient="auto" markerUnits="strokeWidth">
          <path d="M0,0 L3,1.5 L0,3 z" fill="rgba(129,182,76,0.9)" />
        </marker>
      </defs>
      <line x1={x1} y1={y1} x2={ex} y2={ey} stroke="rgba(129,182,76,0.85)" strokeWidth="0.18" strokeLinecap="round" markerEnd="url(#best-arrow)" />
    </svg>
  )
}

function Clock({ ms, active, flagged }) {
  const cls = ['clock', active && 'active', ms < 30000 && 'low', flagged && 'flagged'].filter(Boolean).join(' ')
  return <div className={cls}>{formatTime(ms)}</div>
}

function CapturedRow({ pieces, adv }) {
  return (
    <div className="captured">
      {pieces.map((p, i) => (
        <Piece key={i} piece={p} />
      ))}
      {adv > 0 && <span className="adv">+{adv}</span>}
    </div>
  )
}

function Opt({ value, cur, set, children }) {
  return (
    <button className={`opt ${cur === value ? 'on' : ''}`} onClick={() => set(value)}>
      {children}
    </button>
  )
}

function SetupModal({ initial, onStart, onCancel, firstTime }) {
  const [mode, setMode] = useState(initial.mode)
  const [humanColor, setHumanColor] = useState(initial.humanColor)
  const [level, setLevel] = useState(initial.level)

  return (
    <div className="modal-bg">
      <div className="modal">
        <h2 className="modal-title">新對局</h2>

        <div className="field">
          <div className="field-label">對戰模式</div>
          <div className="opts">
            <Opt value="ai" cur={mode} set={setMode}>🤖 人機對弈</Opt>
            <Opt value="pvp" cur={mode} set={setMode}>👥 雙人對弈</Opt>
          </div>
        </div>

        {mode === 'ai' && (
          <>
            <div className="field">
              <div className="field-label">你執</div>
              <div className="opts">
                <Opt value="w" cur={humanColor} set={setHumanColor}>♔ 白方（先手）</Opt>
                <Opt value="b" cur={humanColor} set={setHumanColor}>♚ 黑方</Opt>
                <Opt value="random" cur={humanColor} set={setHumanColor}>🎲 隨機</Opt>
              </div>
            </div>
            <div className="field">
              <div className="field-label">電腦難度</div>
              <div className="opts">
                {Object.entries(LEVELS).map(([k, v]) => (
                  <Opt key={k} value={k} cur={level} set={setLevel}>
                    {v.label}
                    {v.elo && <span className="elo">約 {v.elo}</span>}
                  </Opt>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="field">
          <div className="field-label">時間</div>
          <div className="muted">每人 10 分鐘倒數，時間用完即判負</div>
        </div>

        <div className="row-buttons">
          <button className="primary" onClick={() => onStart({ mode, humanColor, level })}>開始對局</button>
          {!firstTime && <button onClick={onCancel}>取消</button>}
        </div>
      </div>
    </div>
  )
}
