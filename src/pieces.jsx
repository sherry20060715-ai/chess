// 以 SVG 繪製棋子，避免不同裝置把 Unicode 棋子（特別是 ♟）顯示成固定顏色的 emoji
const BASE = <rect x="24" y="80" width="52" height="10" rx="4" />

const SHAPES = {
  p: (detail) => (
    <>
      <circle cx="50" cy="30" r="12" />
      <rect x="38" y="43" width="24" height="7" rx="3" />
      <path d="M41 50 C41 62 34 70 31 80 H69 C66 70 59 62 59 50 Z" />
      {BASE}
    </>
  ),
  r: (detail) => (
    <>
      <path d="M30 20 H39 V28 H45.5 V20 H54.5 V28 H61 V20 H70 V40 H30 Z" />
      <rect x="30" y="40" width="40" height="7" rx="2" />
      <path d="M35 47 L33 80 H67 L65 47 Z" />
      <path d="M38 58 H62" fill="none" stroke={detail} strokeWidth="2.5" />
      {BASE}
    </>
  ),
  n: (detail) => (
    <>
      <path d="M34 80 C34 67 40 59 47 52 C41 54 35 57 31 61 C25 59 24 52 28 47 C36 39 42 29 45 19 L50 12 L54 21 C67 25 73 40 71 56 C70 66 67 74 67 80 Z" />
      <circle cx="45" cy="32" r="3" fill={detail} stroke="none" />
      <path d="M52 24 C62 30 66 42 64 56" fill="none" stroke={detail} strokeWidth="2.5" />
      {BASE}
    </>
  ),
  b: (detail) => (
    <>
      <circle cx="50" cy="13" r="5" />
      <path d="M50 18 C37 30 36 43 42 51 H58 C64 43 63 30 50 18 Z" />
      <path d="M55 28 L46 39" fill="none" stroke={detail} strokeWidth="3" />
      <rect x="38" y="51" width="24" height="7" rx="3" />
      <path d="M42 58 C42 67 36 73 33 80 H67 C64 73 58 67 58 58 Z" />
      {BASE}
    </>
  ),
  q: (detail) => (
    <>
      <path d="M29 64 L21 30 L37 50 L36 24 L46 48 L50 19 L54 48 L64 24 L63 50 L79 30 L71 64 Z" />
      <circle cx="21" cy="28" r="4.5" />
      <circle cx="36" cy="22" r="4.5" />
      <circle cx="50" cy="16" r="4.5" />
      <circle cx="64" cy="22" r="4.5" />
      <circle cx="79" cy="28" r="4.5" />
      <rect x="28" y="63" width="44" height="8" rx="3" />
      <path d="M31 71 L28 80 H72 L69 71 Z" />
      {BASE}
    </>
  ),
  k: (detail) => (
    <>
      <path d="M46.5 6 H53.5 V13 H60 V20 H53.5 V30 H46.5 V20 H40 V13 H46.5 Z" />
      <path d="M30 62 C22 46 33 34 44 39 C46 32 54 32 56 39 C67 34 78 46 70 62 Z" />
      <path d="M50 38 V60" fill="none" stroke={detail} strokeWidth="2.5" />
      <rect x="29" y="61" width="42" height="8" rx="3" />
      <path d="M32 69 L28 80 H72 L68 69 Z" />
      {BASE}
    </>
  ),
}

const STYLE = {
  w: { fill: '#fafafa', stroke: '#1e1e1e', detail: '#1e1e1e' },
  b: { fill: '#2b2b2b', stroke: '#050505', detail: '#d8d8d8' },
}

export function PieceSVG({ type, color }) {
  const s = STYLE[color]
  return (
    <svg viewBox="0 0 100 100" className="piece-svg" aria-hidden="true">
      <g fill={s.fill} stroke={s.stroke} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {SHAPES[type](s.detail)}
      </g>
    </svg>
  )
}
