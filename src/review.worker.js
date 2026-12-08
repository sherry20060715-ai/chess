// 對局分析 Worker：逐步計算最佳著法、實際著法與次佳著法的分數
import { search, sameMove } from './ai.js'

const OPTS = { maxDepth: 3, timeLimit: 6000 }

self.onmessage = (e) => {
  const { id, items, finalState } = e.data
  for (let i = 0; i < items.length; i++) {
    const { state, move, promo } = items[i]
    const best = search(state, OPTS)
    const playedIsBest = best.move && sameMove(move, promo, best.move, best.promo)
    let playedScore = best.score
    let secondScore = null
    if (playedIsBest) {
      const second = search(state, { ...OPTS, exclude: { move: best.move, promo: best.promo } })
      secondScore = second.score
    } else {
      playedScore = search(state, { ...OPTS, only: { move, promo } }).score
    }
    self.postMessage({
      id,
      i,
      bestMove: best.move,
      bestPromo: best.promo,
      bestScore: best.score,
      playedScore,
      secondScore,
      legalCount: best.legalCount,
    })
  }
  const fin = search(finalState, OPTS)
  self.postMessage({ id, final: true, score: fin.score })
}
