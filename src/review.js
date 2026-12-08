// 對局回顧：著法評級
import { MATE } from './ai.js'
import { inBounds, opponent } from './chess.js'

export const CLASSES = {
  brilliant: { zh: '妙手', en: 'Brilliant', icon: '!!', color: '#1baca6', desc: '非常隱蔽、難以發現的最佳著法，透過棄子換取決定性的優勢。' },
  great: { zh: '好棋', en: 'Great Move', icon: '!', color: '#5c8bb0', desc: '扭轉局勢的關鍵一步，或是局面中唯一能維持優勢／避免落敗的「唯一解」。' },
  best: { zh: '最佳著法', en: 'Best Move', icon: '★', color: '#81b64c', desc: '引擎認為在該局面下評估分數最高的走法。' },
  excellent: { zh: '極佳', en: 'Excellent', icon: '👍', color: '#96bc4b', desc: '非常接近最佳著法，幾乎沒有損失任何局勢優勢。' },
  good: { zh: '不錯', en: 'Good', icon: '✔', color: '#96af8b', desc: '合理、穩健的走法，但還有更精準或更具主動性的選擇。' },
  book: { zh: '理論著法', en: 'Book', icon: '📖', color: '#a88865', desc: '開局階段符合棋譜庫（理論定式）的標準走法。' },
  inaccuracy: { zh: '不精確', en: 'Inaccuracy', icon: '?!', color: '#f7c045', desc: '略微削弱己方優勢或讓對手獲得喘息空間，但還不至於陷入敗勢。' },
  mistake: { zh: '失誤', en: 'Mistake', icon: '?', color: '#e58f2a', desc: '明顯的錯誤，大幅拉低己方勝率、丟掉戰術機會或損失子力。' },
  miss: { zh: '錯過勝機', en: 'Miss', icon: '✕', color: '#ee6b55', desc: '對手剛犯錯，你卻沒有抓到懲罰對手的最佳反擊，白白放過贏棋或擴大優勢的機會。' },
  blunder: { zh: '漏著', en: 'Blunder', icon: '??', color: '#ca3431', desc: '毀滅性的嚴重失誤，例如白白送掉大子，或直接讓對手將死／陷入必敗局面。' },
}

export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

// ---------------- 開局棋譜庫 ----------------
const BOOK_LINES = [
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6',
  'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 b4',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6',
  'e4 e5 Nf3 Nc6 Nc3 Nf6',
  'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4',
  'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6',
  'e4 e5 Nc3 Nf6 f4',
  'e4 e5 f4 exf4 Nf3 g5',
  'e4 e5 Bc4 Nf6 d3',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6',
  'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5',
  'e4 c5 Nf3 Nc6 Bb5',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6',
  'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7',
  'e4 c5 c3 Nf6 e5 Nd5 d4',
  'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7',
  'e4 e6 d4 d5 Nc3 Bb4 e5 c5',
  'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3',
  'e4 e6 d4 d5 Nd2 Nf6',
  'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6',
  'e4 c6 d4 d5 e5 Bf5 Nf3 e6',
  'e4 c6 d4 d5 exd5 cxd5 c4',
  'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6',
  'e4 d5 exd5 Nf6 d4',
  'e4 d6 d4 Nf6 Nc3 g6 Be3',
  'e4 Nf6 e5 Nd5 d4 d6 Nf3',
  'e4 g6 d4 Bg7 Nc3 d6',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O',
  'd4 d5 c4 e6 Nf3 Nf6 g3',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4',
  'd4 d5 c4 c6 Nc3 Nf6 e3',
  'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5',
  'd4 d5 c4 dxc4 e4',
  'd4 d5 Nf3 Nf6 Bf4 e6 e3',
  'd4 d5 Nf3 Nf6 c4',
  'd4 d5 Bf4 Nf6 e3 c5',
  'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O',
  'd4 Nf6 c4 e6 Nc3 Bb4 Qc2',
  'd4 Nf6 c4 e6 Nf3 b6 g3',
  'd4 Nf6 c4 e6 Nf3 d5 Nc3',
  'd4 Nf6 c4 e6 g3 d5 Bg2',
  'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
  'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4',
  'd4 Nf6 c4 c5 d5 e6',
  'd4 Nf6 c4 c5 d5 b5',
  'd4 Nf6 Nf3 g6 g3 Bg7',
  'd4 Nf6 Nf3 e6 c4',
  'd4 Nf6 Bg5',
  'd4 f5 g3 Nf6 Bg2',
  'd4 e6 c4',
  'c4 e5 Nc3 Nf6 g3 d5',
  'c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7',
  'c4 Nf6 Nc3 e5',
  'c4 Nf6 Nc3 d5 cxd5 Nxd5',
  'c4 c5 Nc3 Nc6 g3',
  'c4 e6 Nc3 d5 d4',
  'Nf3 d5 g3 Nf6 Bg2',
  'Nf3 d5 d4 Nf6 c4',
  'Nf3 Nf6 c4 g6',
  'Nf3 c5 c4',
  'g3 d5 Bg2 Nf6',
  'b3 e5 Bb2 Nc6',
  'f4 d5 Nf3 Nf6',
]
const BOOK = new Set()
for (const line of BOOK_LINES) {
  const ms = line.split(' ')
  for (let i = 1; i <= ms.length; i++) BOOK.add(ms.slice(0, i).join(' '))
}
const cleanSan = (san) => san.replace(/[+#]/g, '')

// ---------------- 子力 / 棄子判定 ----------------
const PVAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

// 找出 color 方所有攻擊 (r, c) 的棋子價值
function attackers(board, r, c, color) {
  const res = []
  const pr = r + (color === 'w' ? 1 : -1)
  for (const dc of [-1, 1]) {
    if (inBounds(pr, c + dc)) {
      const p = board[pr][c + dc]
      if (p && p.color === color && p.type === 'p') res.push(PVAL.p)
    }
  }
  for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    if (!inBounds(r + dr, c + dc)) continue
    const p = board[r + dr][c + dc]
    if (p && p.color === color && p.type === 'n') res.push(PVAL.n)
  }
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if ((!dr && !dc) || !inBounds(r + dr, c + dc)) continue
      const p = board[r + dr][c + dc]
      if (p && p.color === color && p.type === 'k') res.push(PVAL.k)
    }
  const rays = [
    [[1, 0], [-1, 0], [0, 1], [0, -1]],
    [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  ]
  rays.forEach((dirs, diag) => {
    for (const [dr, dc] of dirs) {
      let nr = r + dr
      let nc = c + dc
      while (inBounds(nr, nc)) {
        const p = board[nr][nc]
        if (p) {
          if (p.color === color && (p.type === 'q' || p.type === (diag ? 'b' : 'r'))) res.push(PVAL[p.type])
          break
        }
        nr += dr
        nc += dc
      }
    }
  })
  return res
}

// 棋子是否「掛著」：可被對手以有利方式吃掉
function enPrise(board, r, c) {
  const p = board[r][c]
  if (!p) return false
  const opp = opponent(p.color)
  const defenders = attackers(board, r, c, p.color)
  let atk = attackers(board, r, c, opp)
  if (defenders.length) atk = atk.filter((v) => v !== PVAL.k) // 有保護時國王不能吃
  if (!atk.length) return false
  if (!defenders.length) return true
  return Math.min(...atk) < PVAL[p.type]
}

// 該走法是否為棄子：走完後己方有價值 ≥ 3 的子（新）被掛著，且價值大於吃到的子
function isSacrifice(before, move, after) {
  const mover = before.board[move.from.r][move.from.c].color
  const capturedVal = after.captured ? PVAL[after.captured.type] : 0
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = after.board[r][c]
      if (!p || p.color !== mover || PVAL[p.type] < 3 || p.type === 'k') continue
      const isMoved = r === move.to.r && c === move.to.c
      if (!enPrise(after.board, r, c)) continue
      if (!isMoved && enPrise(before.board, r, c)) continue // 原本就掛著的不算
      if (PVAL[p.type] > capturedVal) return true
    }
  return false
}

// ---------------- 勝率與評級 ----------------
const isMateScore = (s) => Math.abs(s) > MATE - 1000

// 分數（以走棋方視角，百分之一兵）轉為期望得分 0~1
export function winProb(score) {
  if (isMateScore(score)) return score > 0 ? 1 : 0
  return 1 / (1 + Math.pow(10, -score / 400))
}

/**
 * 依分析資料替每一步評級
 * plies[i] = { before, after, move, promo, san, bestMove, bestPromo, bestScore, playedScore, secondScore, legalCount }
 * 分數皆為白方視角
 */
export function classifyGame(plies) {
  const out = []
  let inBook = true
  const sans = []
  for (let i = 0; i < plies.length; i++) {
    const p = plies[i]
    const mover = p.before.turn
    const sgn = mover === 'w' ? 1 : -1
    const best = sgn * p.bestScore
    const played = sgn * p.playedScore
    const wpBest = winProb(best)
    const wpPlayed = winProb(played)
    const loss = Math.max(0, wpBest - wpPlayed)
    const isBest = loss <= 0.005 || (p.bestMove && sameMv(p, p.bestMove, p.bestPromo))

    sans.push(cleanSan(p.san))
    if (inBook && !BOOK.has(sans.join(' '))) inBook = false

    const prevCls = i > 0 ? out[i - 1].cls : null
    let cls

    const allowsMate = isMateScore(played) && played < 0 && !(isMateScore(best) && best < 0)

    if (inBook) cls = 'book'
    else if (allowsMate) cls = 'blunder' // 本來不會被將死，卻走出讓對手能強制將死的棋
    else if (isBest) {
      const second = p.secondScore == null ? null : sgn * p.secondScore
      const wpSecond = second == null ? null : winProb(second)
      // 直接將死，或早已在強制殺棋的過程中 → 只算最佳著法
      const deliversMate = played === MATE - 1
      const prevOwn = i >= 2 ? sgn * plies[i - 2].bestScore : null
      const alreadyMating = prevOwn != null && isMateScore(prevOwn) && prevOwn > 0
      if (isSacrifice(p.before, p.move, p.after) && wpBest < 0.9 && wpPlayed >= 0.5) cls = 'brilliant'
      else if (
        !deliversMate && !alreadyMating &&
        wpSecond != null && p.legalCount > 1 && wpBest - wpSecond >= 0.15 && wpSecond < 0.9
      ) cls = 'great'
      else cls = 'best'
    } else if (loss <= 0.02) cls = 'excellent'
    else if (loss <= 0.05) cls = 'good'
    else {
      if (loss <= 0.1) cls = 'inaccuracy'
      else if (loss <= 0.2) cls = 'mistake'
      else cls = 'blunder'
      // 錯過勝機：對手剛犯錯（或有殺棋可走），自己卻沒抓到
      const opponentErred = prevCls === 'mistake' || prevCls === 'blunder' || prevCls === 'miss'
      const missedMate = isMateScore(best) && best > 0 && !(isMateScore(played) && played > 0)
      // 只要沒有因此直接落入敗勢，就判為錯過勝機
      if ((opponentErred || missedMate) && wpBest >= 0.6 && wpPlayed >= 0.3) cls = 'miss'
    }

    out.push({ cls, loss, wpBest, wpPlayed })
  }
  return out
}

function sameMv(p, m, promo) {
  const a = p.move
  return a.from.r === m.from.r && a.from.c === m.from.c && a.to.r === m.to.r && a.to.c === m.to.c &&
    (!a.promotion || (p.promo || 'q') === (promo || 'q'))
}

// 準確度（參考 chess.com 公式）：依每步損失的勝率換算後取平均
export function accuracy(results, plies, color) {
  const list = results.filter((_, i) => plies[i].before.turn === color)
  if (!list.length) return null
  const accs = list.map(({ loss }) => {
    const a = 103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669
    return Math.max(0, Math.min(100, a))
  })
  return accs.reduce((s, v) => s + v, 0) / accs.length
}
