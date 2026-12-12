// 簡易西洋棋引擎：負極大值 + Alpha-Beta 剪枝 + 靜態搜尋 + 迭代加深
import { pseudoMoves, applyMove, isInCheck, opponent } from './chess.js'

export const MATE = 100000

const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// 位置分數表（白方視角，第 0 列為第 8 橫列）
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
  kEnd: [
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50,
  ],
}

// 靜態評估，正值代表白方佔優（單位：百分之一兵）
export function evaluate(board) {
  let score = 0
  let nonPawn = 0
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (p && p.type !== 'p' && p.type !== 'k') nonPawn += VAL[p.type]
    }
  const endgame = nonPawn <= 1600
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (!p) continue
      const table = p.type === 'k' && endgame ? PST.kEnd : PST[p.type]
      const idx = p.color === 'w' ? r * 8 + c : (7 - r) * 8 + c
      const v = VAL[p.type] + table[idx]
      score += p.color === 'w' ? v : -v
    }
  return score
}

// 產生合法走法（升變展開為 q / r / b / n）
function genMoves(state, capturesOnly = false) {
  const res = []
  const color = state.turn
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c]
      if (!p || p.color !== color) continue
      for (const m of pseudoMoves(state, r, c)) {
        const victim = m.enPassant ? { type: 'p' } : state.board[m.to.r][m.to.c]
        if (capturesOnly && !victim && !m.promotion) continue
        const promos = m.promotion ? ['q', 'n', 'r', 'b'] : [undefined]
        for (const promo of promos) {
          const next = applyMove(state, m, promo)
          if (isInCheck(next.board, color)) continue
          let order = 0
          if (victim) order += 10 * VAL[victim.type] - VAL[p.type] + 10000
          if (promo) order += VAL[promo] + 5000
          res.push({ move: m, promo, next, order })
        }
      }
    }
  res.sort((a, b) => b.order - a.order)
  return res
}

class Timeout extends Error {}

export const sameMove = (a, aPromo, b, bPromo) =>
  a.from.r === b.from.r && a.from.c === b.from.c && a.to.r === b.to.r && a.to.c === b.to.c &&
  (!a.promotion || (aPromo || 'q') === (bPromo || 'q'))

// options.only：只搜尋指定走法（用來評估實際走出的棋）
// options.exclude：排除指定走法（用來找次佳著法）
// options.skill：模擬人類棋力，{ temperature, maxLoss, blunder, blunderWindow }（分數單位：百分之一兵）
export function search(state, { maxDepth = 3, timeLimit = 2000, randomness = 0, only = null, exclude = null, skill = null } = {}) {
  const start = Date.now()
  let nodes = 0
  const checkTime = () => {
    if ((++nodes & 1023) === 0 && Date.now() - start > timeLimit) throw new Timeout()
  }
  const sign = (s) => (s.turn === 'w' ? 1 : -1)

  function quiesce(s, alpha, beta, qdepth) {
    checkTime()
    const standPat = sign(s) * evaluate(s.board)
    if (standPat >= beta) return beta
    if (alpha < standPat) alpha = standPat
    if (qdepth <= 0) return alpha
    for (const { next } of genMoves(s, true)) {
      const score = -quiesce(next, -beta, -alpha, qdepth - 1)
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    }
    return alpha
  }

  function negamax(s, depth, alpha, beta, ply) {
    checkTime()
    const moves = genMoves(s)
    if (moves.length === 0) return isInCheck(s.board, s.turn) ? -MATE + ply : 0
    if (s.halfmove >= 100) return 0
    if (depth === 0) return quiesce(s, alpha, beta, 6)
    let best = -Infinity
    for (const { next } of moves) {
      const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1)
      if (score > best) best = score
      if (score > alpha) alpha = score
      if (alpha >= beta) break
    }
    return best
  }

  let rootMoves = genMoves(state)
  const legalCount = rootMoves.length
  if (only) rootMoves = rootMoves.filter((m) => sameMove(m.move, m.promo, only.move, only.promo))
  if (exclude) rootMoves = rootMoves.filter((m) => !sameMove(m.move, m.promo, exclude.move, exclude.promo))
  if (legalCount > 0 && rootMoves.length === 0) return { move: null, score: null, depth: 0, legalCount }
  if (rootMoves.length === 0) {
    return { move: null, score: isInCheck(state.board, state.turn) ? -MATE * sign(state) : 0, depth: 0 }
  }

  let bestResult = { move: rootMoves[0].move, promo: rootMoves[0].promo, score: 0, depth: 0 }
  let completed = null
  const skillMargin = skill ? (skill.blunder ? skill.blunderWindow ?? 350 : skill.maxLoss ?? 150) : 0
  try {
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -Infinity
      const scored = []
      for (const rm of rootMoves) {
        // 有 skill 時，只要和目前最佳差距在 margin 內的走法都要拿到精確分數（才能挑「次佳」著法），
        // 差更多的走法可以直接剪掉
        const lower = skill ? alpha - skillMargin : alpha
        const score = -negamax(rm.next, depth - 1, -Infinity, -lower, 1)
        // 加入少許隨機性讓低難度不那麼死板
        const noisy = score + (randomness ? (Math.random() - 0.5) * randomness : 0)
        scored.push({ ...rm, score, noisy })
        if (score > alpha) alpha = score
      }
      scored.sort((a, b) => b.noisy - a.noisy)
      rootMoves = scored // 下一輪先搜最佳走法
      bestResult = { move: scored[0].move, promo: scored[0].promo, score: scored[0].score, depth }
      completed = scored
      if (Math.abs(scored[0].score) > MATE - 100) break // 已找到殺棋
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e
  }
  if (skill && completed) {
    const pick = pickWithSkill(completed, skill)
    bestResult = { ...bestResult, move: pick.move, promo: pick.promo, score: pick.score }
  }
  // score 轉為白方視角
  return { ...bestResult, score: bestResult.score * sign(state), legalCount }
}

// 依棋力設定挑選著法：
// - 大多數時候在「與最佳著法差距 ≤ maxLoss」的走法中，依分數加權隨機挑選（差越多越不可能被選）
// - 偶爾（機率 blunder）走出差距在 maxLoss ~ blunderWindow 之間的壞棋，模擬人類的失誤
// - 有強制殺棋時一定會走
function pickWithSkill(scored, { temperature = 50, maxLoss = 150, blunder = 0, blunderWindow = 350 }) {
  const list = [...scored].sort((a, b) => b.score - a.score)
  const best = list[0].score
  if (best > MATE - 100) return list[0]
  if (blunder && Math.random() < blunder) {
    const bad = list.filter((m) => best - m.score > maxLoss && best - m.score <= blunderWindow)
    if (bad.length) return bad[Math.floor(Math.random() * bad.length)]
  }
  const pool = list.filter((m) => best - m.score <= maxLoss)
  const weights = pool.map((m) => Math.exp(-(best - m.score) / temperature))
  let r = Math.random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]
    if (r <= 0) return pool[i]
  }
  return pool[0]
}
