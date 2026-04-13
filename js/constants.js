/* ═══════════════════════════════════════════
   LUNO — Constants & Data
   ═══════════════════════════════════════════ */
const L = window.LUNO = {};

L.COLORS = ['red', 'green', 'yellow', 'blue'];
L.NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
L.EMOJI = ['🔴', '🟢', '🟡', '🔵'];

L.HEX = { red: '#ff3b5c', green: '#00c853', yellow: '#ffd600', blue: '#448aff' };
L.DARK = { red: '#991f35', green: '#00642e', yellow: '#9e8600', blue: '#1a47b8' };
L.LITE = { red: '#ff6b8a', green: '#69f0ae', yellow: '#fff176', blue: '#82b1ff' };

// ── Board Path (52 squares, clockwise from Red start) ──
L.PATH = [
  [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],       // 0-5   Red zone ↑
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],             // 6-11  →left arm down
  [0, 7], [0, 6],                                      // 12-13 left edge
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],                   // 14-18 Yellow zone →
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],             // 19-24 ↑ top arm
  [7, 0], [8, 0],                                      // 25-26 top edge
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],                   // 27-31 Green zone ↓
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],        // 32-37 →right arm
  [14, 7], [14, 8],                                    // 38-39 right edge
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],               // 40-44 Blue zone ←
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],        // 45-50 ↓ bottom arm
  [7, 14],                                           // 51   bottom edge
];

L.STARTS = [0, 13, 26, 39];  // where each player enters
L.HOME_ENTRY = [51, 12, 25, 38]; // last main-path index before home column

L.HOME_COL = [
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],   // Red   (col 7 going up)
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],       // Green (row 7 going right) — NOTE: index 1 = green
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],       // Yellow(col 7 going down)  — index 2 = yellow
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],   // Blue  (row 7 going left)
];

L.BASE_POS = [
  [[1.5, 10.5], [3.5, 10.5], [1.5, 12.5], [3.5, 12.5]],  // Red   (BL)
  [[1.5, 1.5], [3.5, 1.5], [1.5, 3.5], [3.5, 3.5]],      // Green (TL)
  [[10.5, 1.5], [12.5, 1.5], [10.5, 3.5], [12.5, 3.5]],  // Yellow(TR)
  [[10.5, 10.5], [12.5, 10.5], [10.5, 12.5], [12.5, 12.5]], // Blue (BR)
];

L.BASE_RECT = [
  [0, 9, 5, 14], [0, 0, 5, 5], [9, 0, 14, 5], [9, 9, 14, 14],
];

L.SAFE = [0, 8, 13, 21, 26, 34, 39, 47]; // safe zone indices

L.zoneOf = i => i < 0 ? null : L.COLORS[Math.floor(i / 13)];

// ── Card utilities ──
L.mkDeck = () => {
  const d = [];
  for (const c of L.COLORS) {
    d.push({ t: 'num', c, v: 0 });
    for (let v = 1; v <= 9; v++) { d.push({ t: 'num', c, v }); d.push({ t: 'num', c, v }); }
    for (let i = 0; i < 2; i++) { d.push({ t: 'skip', c, v: null }); d.push({ t: 'rev', c, v: null }); d.push({ t: 'd2', c, v: null }); }
  }
  for (let i = 0; i < 4; i++) { d.push({ t: 'wild', c: null, v: null }); d.push({ t: 'w4', c: null, v: null }); }
  return d;
};

L.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = 0 | Math.random() * (i + 1);[a[i], a[j]] = [a[j], a[i]] } return a; };

L.cLabel = cd => {
  if (!cd) return '?';
  if (cd.t === 'num') return String(cd.v);
  if (cd.t === 'skip') return '⊘';
  if (cd.t === 'rev') return '⟳';
  if (cd.t === 'd2') return '+2';
  if (cd.t === 'wild') return '★';
  if (cd.t === 'w4') return '+4';
  return '?';
};

L.cType = cd => {
  if (!cd) return '';
  const m = { skip: 'Skip', rev: 'Reverse', d2: 'Draw 2', wild: 'Wild', w4: 'Wild +4' };
  return m[cd.t] || '';
};

L.cClass = cd => {
  if (!cd) return '';
  if (cd.c) return 'c' + cd.c[0].toUpperCase();
  return 'cW';
};
