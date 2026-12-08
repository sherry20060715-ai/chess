// 棋盤座標：board[r][c]，r = 0 為第 8 橫列（黑方底線），r = 7 為第 1 橫列（白方底線）
// c = 0 為 a 直行，c = 7 為 h 直行

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

const BACK_RANK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'] // 皇后在 d 行、國王在 e 行

export function createInitialState() {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null))
  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: BACK_RANK[c], color: 'b' }
    board[1][c] = { type: 'p', color: 'b' }
    board[6][c] = { type: 'p', color: 'w' }
    board[7][c] = { type: BACK_RANK[c], color: 'w' }
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null, // 可被吃過路兵的目標格 { r, c }
    halfmove: 0,
  }
}

export const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8
export const opponent = (color) => (color === 'w' ? 'b' : 'w')
export const squareName = (r, c) => FILES[c] + (8 - r)

// 判斷 (r, c) 是否被 byColor 方攻擊
export function isAttacked(board, r, c, byColor) {
  // 兵
  const pawnDir = byColor === 'w' ? 1 : -1 // 攻擊方兵所在的列相對位置
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir
    const pc = c + dc
    if (inBounds(pr, pc)) {
      const p = board[pr][pc]
      if (p && p.color === byColor && p.type === 'p') return true
    }
  }
  // 騎士
  for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const nr = r + dr
    const nc = c + dc
    if (inBounds(nr, nc)) {
      const p = board[nr][nc]
      if (p && p.color === byColor && p.type === 'n') return true
    }
  }
  // 國王
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue
      const nr = r + dr
      const nc = c + dc
      if (inBounds(nr, nc)) {
        const p = board[nr][nc]
        if (p && p.color === byColor && p.type === 'k') return true
      }
    }
  }
  // 直線（城堡、皇后）
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let nr = r + dr
    let nc = c + dc
    while (inBounds(nr, nc)) {
      const p = board[nr][nc]
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true
        break
      }
      nr += dr
      nc += dc
    }
  }
  // 斜線（主教、皇后）
  for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let nr = r + dr
    let nc = c + dc
    while (inBounds(nr, nc)) {
      const p = board[nr][nc]
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true
        break
      }
      nr += dr
      nc += dc
    }
  }
  return false
}

export function findKing(board, color) {
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (p && p.type === 'k' && p.color === color) return { r, c }
    }
  return null
}

export function isInCheck(board, color) {
  const k = findKing(board, color)
  return k ? isAttacked(board, k.r, k.c, opponent(color)) : false
}

// 產生不考慮自身國王是否被將軍的走法
export function pseudoMoves(state, r, c) {
  const { board, castling, enPassant } = state
  const piece = board[r][c]
  if (!piece) return []
  const moves = []
  const color = piece.color
  const add = (tr, tc, extra = {}) => moves.push({ from: { r, c }, to: { r: tr, c: tc }, ...extra })

  const slide = (dirs) => {
    for (const [dr, dc] of dirs) {
      let nr = r + dr
      let nc = c + dc
      while (inBounds(nr, nc)) {
        const t = board[nr][nc]
        if (!t) add(nr, nc)
        else {
          if (t.color !== color) add(nr, nc)
          break
        }
        nr += dr
        nc += dc
      }
    }
  }

  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? -1 : 1
      const startRow = color === 'w' ? 6 : 1
      const lastRow = color === 'w' ? 0 : 7
      const pushPawn = (tr, tc, extra = {}) => {
        if (tr === lastRow) add(tr, tc, { ...extra, promotion: true })
        else add(tr, tc, extra)
      }
      // 前進
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        pushPawn(r + dir, c)
        if (r === startRow && !board[r + 2 * dir][c]) add(r + 2 * dir, c, { double: true })
      }
      // 吃子
      for (const dc of [-1, 1]) {
        const tr = r + dir
        const tc = c + dc
        if (!inBounds(tr, tc)) continue
        const t = board[tr][tc]
        if (t && t.color !== color) pushPawn(tr, tc)
        else if (enPassant && enPassant.r === tr && enPassant.c === tc) add(tr, tc, { enPassant: true })
      }
      break
    }
    case 'n':
      for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        const nr = r + dr
        const nc = c + dc
        if (!inBounds(nr, nc)) continue
        const t = board[nr][nc]
        if (!t || t.color !== color) add(nr, nc)
      }
      break
    case 'b':
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1]])
      break
    case 'r':
      slide([[1, 0], [-1, 0], [0, 1], [0, -1]])
      break
    case 'q':
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]])
      break
    case 'k': {
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue
          const nr = r + dr
          const nc = c + dc
          if (!inBounds(nr, nc)) continue
          const t = board[nr][nc]
          if (!t || t.color !== color) add(nr, nc)
        }
      // 王車易位
      const row = color === 'w' ? 7 : 0
      const opp = opponent(color)
      if (r === row && c === 4 && !isAttacked(board, row, 4, opp)) {
        const kSide = color === 'w' ? castling.wK : castling.bK
        const qSide = color === 'w' ? castling.wQ : castling.bQ
        const rookAt = (cc) => {
          const p = board[row][cc]
          return p && p.type === 'r' && p.color === color
        }
        if (kSide && rookAt(7) && !board[row][5] && !board[row][6] &&
            !isAttacked(board, row, 5, opp) && !isAttacked(board, row, 6, opp)) {
          add(row, 6, { castle: 'K' })
        }
        if (qSide && rookAt(0) && !board[row][1] && !board[row][2] && !board[row][3] &&
            !isAttacked(board, row, 3, opp) && !isAttacked(board, row, 2, opp)) {
          add(row, 2, { castle: 'Q' })
        }
      }
      break
    }
  }
  return moves
}

// 套用走法，回傳新狀態（不修改原狀態）
export function applyMove(state, move, promoteTo = 'q') {
  const board = state.board.map((row) => row.slice())
  const { from, to } = move
  const piece = board[from.r][from.c]
  let captured = board[to.r][to.c]

  board[to.r][to.c] = piece
  board[from.r][from.c] = null

  if (move.enPassant) {
    captured = board[from.r][to.c]
    board[from.r][to.c] = null
  }
  if (move.castle) {
    const row = from.r
    if (move.castle === 'K') {
      board[row][5] = board[row][7]
      board[row][7] = null
    } else {
      board[row][3] = board[row][0]
      board[row][0] = null
    }
  }
  if (move.promotion) {
    board[to.r][to.c] = { type: promoteTo, color: piece.color }
  }

  const castling = { ...state.castling }
  if (piece.type === 'k') {
    if (piece.color === 'w') castling.wK = castling.wQ = false
    else castling.bK = castling.bQ = false
  }
  const touch = (r, c) => {
    if (r === 7 && c === 0) castling.wQ = false
    if (r === 7 && c === 7) castling.wK = false
    if (r === 0 && c === 0) castling.bQ = false
    if (r === 0 && c === 7) castling.bK = false
  }
  touch(from.r, from.c)
  touch(to.r, to.c)

  return {
    board,
    turn: opponent(state.turn),
    castling,
    enPassant: move.double ? { r: (from.r + to.r) / 2, c: from.c } : null,
    halfmove: piece.type === 'p' || captured ? 0 : state.halfmove + 1,
    captured,
  }
}

export function legalMovesFrom(state, r, c) {
  const piece = state.board[r][c]
  if (!piece || piece.color !== state.turn) return []
  return pseudoMoves(state, r, c).filter((m) => {
    const next = applyMove(state, m)
    return !isInCheck(next.board, piece.color)
  })
}

export function allLegalMoves(state) {
  const moves = []
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c]
      if (p && p.color === state.turn) moves.push(...legalMovesFrom(state, r, c))
    }
  return moves
}

function insufficientMaterial(board) {
  const minors = []
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (!p || p.type === 'k') continue
      if (p.type === 'b' || p.type === 'n') minors.push({ ...p, sq: (r + c) % 2 })
      else return false
    }
  if (minors.length <= 1) return true
  // 只剩同色格主教
  return minors.every((m) => m.type === 'b' && m.sq === minors[0].sq)
}

// 回傳遊戲狀態：playing / check / checkmate / stalemate / draw
export function getStatus(state) {
  const check = isInCheck(state.board, state.turn)
  const hasMoves = allLegalMoves(state).length > 0
  if (!hasMoves) return check ? 'checkmate' : 'stalemate'
  if (insufficientMaterial(state.board)) return 'insufficient'
  if (state.halfmove >= 100) return 'fifty'
  return check ? 'check' : 'playing'
}

const LETTER = { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' }

// 產生代數記譜
export function toSAN(state, move, promoteTo, nextState) {
  const piece = state.board[move.from.r][move.from.c]
  let san
  if (move.castle) san = move.castle === 'K' ? 'O-O' : 'O-O-O'
  else {
    const capture = !!state.board[move.to.r][move.to.c] || move.enPassant
    let disamb = ''
    if (piece.type === 'p') {
      if (capture) disamb = FILES[move.from.c]
    } else {
      const others = allLegalMoves(state).filter(
        (m) =>
          m.to.r === move.to.r && m.to.c === move.to.c &&
          !(m.from.r === move.from.r && m.from.c === move.from.c) &&
          state.board[m.from.r][m.from.c].type === piece.type,
      )
      if (others.length) {
        if (others.every((m) => m.from.c !== move.from.c)) disamb = FILES[move.from.c]
        else if (others.every((m) => m.from.r !== move.from.r)) disamb = String(8 - move.from.r)
        else disamb = squareName(move.from.r, move.from.c)
      }
    }
    san = LETTER[piece.type] + disamb + (capture ? 'x' : '') + squareName(move.to.r, move.to.c)
    if (move.promotion) san += '=' + LETTER[promoteTo]
  }
  const status = getStatus(nextState)
  if (status === 'checkmate') san += '#'
  else if (status === 'check' || (isInCheck(nextState.board, nextState.turn) && status !== 'checkmate')) san += '+'
  return san
}
