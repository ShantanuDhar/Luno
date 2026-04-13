/* =============================================
   LUNO — Constants & Data
   ============================================= */
window.LUNO = {};

// ─── Player Colors ─────────────────────────
LUNO.PLAYER_COLORS = ['red', 'green', 'yellow', 'blue'];
LUNO.PLAYER_NAMES  = ['Red', 'Green', 'Yellow', 'Blue'];
LUNO.PLAYER_EMOJIS = ['🔴', '🟢', '🟡', '🔵'];

LUNO.COLOR_HEX = {
  red:    '#ff4757',
  green:  '#2ed573',
  yellow: '#ffa502',
  blue:   '#3742fa',
};
LUNO.COLOR_DARK = {
  red:    '#8b1a2b',
  green:  '#157a3e',
  yellow: '#8b5a00',
  blue:   '#1a237e',
};
LUNO.COLOR_LIGHT = {
  red:    '#ff6b81',
  green:  '#7bed9f',
  yellow: '#ffd32a',
  blue:   '#6c7aff',
};
LUNO.COLOR_BG = {
  red:    '#ff475718',
  green:  '#2ed57318',
  yellow: '#ffa50218',
  blue:   '#3742fa18',
};

// ─── Board Path (52 positions, [col, row] on 15×15 grid) ───
// Clockwise, starting from Red's start.
// Arms: bottom=Red, left=Yellow, top=Green, right=Blue
LUNO.MAIN_PATH = [
  // Bottom arm ↑ left lane (Red zone)
  [6,14],[6,13],[6,12],[6,11],[6,10],[6,9],
  // Left arm ← bottom lane
  [5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
  // Left edge ↑
  [0,7],[0,6],
  // Left arm → top lane (Yellow zone starts at 13)
  [1,6],[2,6],[3,6],[4,6],[5,6],
  // Top arm ↑ left lane
  [6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
  // Top edge →
  [7,0],[8,0],
  // Top arm ↓ right lane (Green zone starts at 26)
  [8,1],[8,2],[8,3],[8,4],[8,5],
  // Right arm → top lane
  [9,6],[10,6],[11,6],[12,6],[13,6],[14,6],
  // Right edge ↓
  [14,7],[14,8],
  // Right arm ← bottom lane (Blue zone starts at 39)
  [13,8],[12,8],[11,8],[10,8],[9,8],
  // Bottom arm ↓ right lane
  [8,9],[8,10],[8,11],[8,12],[8,13],[8,14],
  // Bottom edge ←
  [7,14],
  // position 51 wraps back toward position 0
];

// Player start indices on MAIN_PATH
LUNO.PLAYER_STARTS       = [0, 13, 26, 39];
// Last main-path index before entering home column
LUNO.PLAYER_HOME_ENTRIES = [51, 12, 25, 38];

// ─── Home Columns (6 squares each, toward center) ───
LUNO.HOME_COLUMNS = [
  /* Red   (bottom, col 7 going up)    */ [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  /* Yellow (left, row 7 going right)   */ [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  /* Green  (top, col 7 going down)     */ [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  /* Blue   (right, row 7 going left)   */ [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
];

// ─── Base Token Positions (4 tokens in each base quadrant) ───
LUNO.BASE_POSITIONS = [
  /* Red   (bottom-left)  */ [[1.5,10.5],[3.5,10.5],[1.5,12.5],[3.5,12.5]],
  /* Yellow (top-left)     */ [[1.5,1.5],[3.5,1.5],[1.5,3.5],[3.5,3.5]],
  /* Green  (top-right)    */ [[10.5,1.5],[12.5,1.5],[10.5,3.5],[12.5,3.5]],
  /* Blue   (bottom-right) */ [[10.5,10.5],[12.5,10.5],[10.5,12.5],[12.5,12.5]],
];

// ─── Base Quadrant Bounds [colStart, rowStart, colEnd, rowEnd] ───
LUNO.BASE_BOUNDS = [
  [0, 9, 5, 14],   // Red   bottom-left
  [0, 0, 5, 5],    // Yellow top-left
  [9, 0, 14, 5],   // Green  top-right
  [9, 9, 14, 14],  // Blue   bottom-right
];

// ─── Safe Positions (no capture) ───
LUNO.SAFE_POSITIONS = [0, 8, 13, 21, 26, 34, 39, 47];

// ─── Color Zones (which 13-position segment) ───
LUNO.getZoneColor = function(pathIndex) {
  if (pathIndex < 0) return null;
  return LUNO.PLAYER_COLORS[Math.floor(pathIndex / 13)];
};

// ─── Card Definitions ─────────────────────
LUNO.CARD_TYPES = {
  NUMBER:  'number',
  SKIP:    'skip',
  REVERSE: 'reverse',
  DRAW2:   'draw2',
  WILD:    'wild',
  WILD4:   'wild4',
};

LUNO.CARD_SYMBOLS = {
  skip:    '⊘',
  reverse: '⟳',
  draw2:   '+2',
  wild:    '★',
  wild4:   '+4',
};

LUNO.CARD_COLORS = ['red', 'green', 'yellow', 'blue'];

// Generates a full 108-card UNO deck
LUNO.createDeck = function() {
  const deck = [];
  for (const color of LUNO.CARD_COLORS) {
    // One 0
    deck.push({ type: 'number', color, value: 0 });
    // Two each of 1–9
    for (let v = 1; v <= 9; v++) {
      deck.push({ type: 'number', color, value: v });
      deck.push({ type: 'number', color, value: v });
    }
    // Two each of Skip, Reverse, Draw Two
    for (let i = 0; i < 2; i++) {
      deck.push({ type: 'skip',    color, value: null });
      deck.push({ type: 'reverse', color, value: null });
      deck.push({ type: 'draw2',   color, value: null });
    }
  }
  // 4 Wild, 4 Wild Draw Four
  for (let i = 0; i < 4; i++) {
    deck.push({ type: 'wild',  color: null, value: null });
    deck.push({ type: 'wild4', color: null, value: null });
  }
  return deck;
};

// ─── Utility ───
LUNO.shuffle = function(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

LUNO.cardLabel = function(card) {
  if (!card) return '?';
  if (card.type === 'number')  return String(card.value);
  if (card.type === 'skip')    return '⊘';
  if (card.type === 'reverse') return '⟳';
  if (card.type === 'draw2')   return '+2';
  if (card.type === 'wild')    return '★';
  if (card.type === 'wild4')   return '+4';
  return '?';
};

LUNO.cardTypeName = function(card) {
  if (!card) return '';
  if (card.type === 'number')  return '';
  if (card.type === 'skip')    return 'Skip';
  if (card.type === 'reverse') return 'Reverse';
  if (card.type === 'draw2')   return 'Draw 2';
  if (card.type === 'wild')    return 'Wild';
  if (card.type === 'wild4')   return 'Wild +4';
  return '';
};

LUNO.cardCSSClass = function(card) {
  if (!card) return '';
  if (card.color) return 'card-' + card.color;
  return 'card-wild';
};
