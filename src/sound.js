// 以 Web Audio API 即時合成音效，不需要音檔
let ctx = null

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

// 瀏覽器要求使用者互動後才能播放聲音：第一次點擊時先喚醒 AudioContext
export function unlockAudio() {
  getCtx()
}

// 一下木頭敲擊聲：短促的濾波噪音 + 快速衰減的低音
function knock(ac, t, { freq = 180, noiseFreq = 1800, gain = 0.5, decay = 0.08 } = {}) {
  // 噪音部分（棋子碰到棋盤的「喀」）
  const len = Math.floor(ac.sampleRate * decay)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4)
  const noise = ac.createBufferSource()
  noise.buffer = buf
  const bp = ac.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = noiseFreq
  bp.Q.value = 1.2
  const ng = ac.createGain()
  ng.gain.value = gain
  noise.connect(bp).connect(ng).connect(ac.destination)
  noise.start(t)

  // 低音部分（木頭的「咚」）
  const osc = ac.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq * 1.6, t)
  osc.frequency.exponentialRampToValueAtTime(freq, t + 0.03)
  const og = ac.createGain()
  og.gain.setValueAtTime(0.0001, t)
  og.gain.exponentialRampToValueAtTime(gain * 0.9, t + 0.004)
  og.gain.exponentialRampToValueAtTime(0.0001, t + decay * 1.5)
  osc.connect(og).connect(ac.destination)
  osc.start(t)
  osc.stop(t + decay * 1.6)
}

export function playMove() {
  const ac = getCtx()
  if (!ac) return
  knock(ac, ac.currentTime, { freq: 170, noiseFreq: 1500, gain: 0.45, decay: 0.07 })
}

export function playCapture() {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime
  // 吃子：較響亮、較清脆，且有兩下碰撞聲
  knock(ac, t, { freq: 240, noiseFreq: 2600, gain: 0.7, decay: 0.09 })
  knock(ac, t + 0.055, { freq: 150, noiseFreq: 1300, gain: 0.45, decay: 0.08 })
}
