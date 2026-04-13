/* =============================================
   LUNO — Renderer (Canvas Board + DOM Cards)
   ============================================= */

LUNO.Renderer = class {

  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx    = canvas.getContext('2d');
    this.game   = game;
    this.cellSize = 0;
    this.padding  = 0;

    // Animation state
    this.animating    = false;
    this.animTokenPI  = -1;
    this.animTokenTI  = -1;
    this.animFromX    = 0;
    this.animFromY    = 0;
    this.animToX      = 0;
    this.animToY      = 0;
    this.animProgress  = 0;

    // Highlighted squares (valid move destinations)
    this.highlights = [];
    // Token click targets (for hit detection)
    this.tokenTargets = [];

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  /* ── Sizing ─────────────────────────────── */

  _resize() {
    const container = this.canvas.parentElement;
    const maxH = window.innerHeight - 200;
    const maxW = container.clientWidth;
    const size = Math.min(maxW, maxH, 660);
    this.canvas.width  = size;
    this.canvas.height = size;
    this.cellSize = size / 15;
    this.padding  = 0;
    this.render();
  }

  /* ── Grid helpers ───────────────────────── */

  gx(col) { return col * this.cellSize; }
  gy(row) { return row * this.cellSize; }

  /* ── Master Render ──────────────────────── */

  render() {
    const ctx = this.ctx;
    const cs  = this.cellSize;
    const w   = this.canvas.width;

    ctx.clearRect(0, 0, w, w);

    // Background
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(0, 0, w, w);

    this._drawBases();
    this._drawCross();
    this._drawPathSquares();
    this._drawHomeColumns();
    this._drawCenter();
    this._drawHighlights();
    this._drawTokens();
  }

  /* ── Board Parts ────────────────────────── */

  _drawBases() {
    const ctx = this.ctx, cs = this.cellSize;
    for (let pi = 0; pi < 4; pi++) {
      const [c0,r0,c1,r1] = LUNO.BASE_BOUNDS[pi];
      const color = LUNO.PLAYER_COLORS[pi];
      const hex   = LUNO.COLOR_DARK[color];

      // Base rectangle
      ctx.fillStyle = hex;
      this._roundRect(this.gx(c0)+2, this.gy(r0)+2,
                      (c1-c0+1)*cs - 4, (r1-r0+1)*cs - 4, 12);
      ctx.fill();

      // Inner lighter region for token slots
      const inset = cs * 0.8;
      ctx.fillStyle = '#0c1018';
      this._roundRect(this.gx(c0) + inset, this.gy(r0) + inset,
                      (c1-c0+1)*cs - inset*2, (r1-r0+1)*cs - inset*2, 10);
      ctx.fill();

      // Token slots (circles)
      ctx.fillStyle = hex + '80';
      for (let ti = 0; ti < 4; ti++) {
        const [bc, br] = LUNO.BASE_POSITIONS[pi][ti];
        ctx.beginPath();
        ctx.arc(this.gx(bc), this.gy(br), cs*0.36, 0, Math.PI*2);
        ctx.fill();
      }
    }
  }

  _drawCross() {
    const ctx = this.ctx, cs = this.cellSize;
    // Vertical arm
    ctx.fillStyle = '#141824';
    ctx.fillRect(this.gx(6), this.gy(0), cs*3, cs*15);
    // Horizontal arm
    ctx.fillRect(this.gx(0), this.gy(6), cs*15, cs*3);
    // Grid lines (subtle)
    ctx.strokeStyle = '#ffffff08';
    ctx.lineWidth = 0.5;
    for (let r = 0; r <= 14; r++) {
      for (let c = 0; c <= 14; c++) {
        if (this._isPathArea(c, r)) {
          ctx.strokeRect(this.gx(c)+0.5, this.gy(r)+0.5, cs-1, cs-1);
        }
      }
    }
  }

  _isPathArea(c, r) {
    return (c >= 6 && c <= 8) || (r >= 6 && r <= 8);
  }

  _drawPathSquares() {
    const ctx = this.ctx, cs = this.cellSize;
    const path = LUNO.MAIN_PATH;

    for (let i = 0; i < path.length; i++) {
      const [c, r] = path[i];
      const zoneColor = LUNO.getZoneColor(i);
      const hex = LUNO.COLOR_HEX[zoneColor];
      const isSafe = LUNO.SAFE_POSITIONS.includes(i);
      const isStart = LUNO.PLAYER_STARTS.includes(i);

      // Fill
      ctx.fillStyle = isStart ? hex + '50' : (LUNO.COLOR_BG[zoneColor] || '#ffffff08');
      ctx.fillRect(this.gx(c)+1, this.gy(r)+1, cs-2, cs-2);

      // Border tint
      ctx.strokeStyle = hex + '40';
      ctx.lineWidth = 1;
      ctx.strokeRect(this.gx(c)+1.5, this.gy(r)+1.5, cs-3, cs-3);

      // Safe zone star
      if (isSafe) {
        ctx.fillStyle = hex;
        ctx.font = `${cs*0.45}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', this.gx(c) + cs/2, this.gy(r) + cs/2);
      }

      // Start arrow
      if (isStart) {
        ctx.fillStyle = hex + 'a0';
        ctx.font = `bold ${cs*0.3}px ${getComputedStyle(document.body).fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▶', this.gx(c) + cs/2, this.gy(r) + cs*0.82);
      }
    }
  }

  _drawHomeColumns() {
    const ctx = this.ctx, cs = this.cellSize;
    for (let pi = 0; pi < 4; pi++) {
      const color = LUNO.PLAYER_COLORS[pi];
      const hex   = LUNO.COLOR_HEX[color];
      const cols  = LUNO.HOME_COLUMNS[pi];
      for (let h = 0; h < 6; h++) {
        const [c, r] = cols[h];
        const alpha = 0.15 + (h / 5) * 0.35;
        ctx.fillStyle = hex + Math.round(alpha * 255).toString(16).padStart(2,'0');
        ctx.fillRect(this.gx(c)+1, this.gy(r)+1, cs-2, cs-2);

        // Home index label
        ctx.fillStyle = hex + '70';
        ctx.font = `bold ${cs*0.28}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h+1, this.gx(c) + cs/2, this.gy(r) + cs/2);
      }
    }
  }

  _drawCenter() {
    const ctx = this.ctx, cs = this.cellSize;
    const cx = this.gx(7) + cs/2;
    const cy = this.gy(7) + cs/2;

    // 4 coloured triangles forming a diamond
    const colors = [LUNO.COLOR_HEX.red, LUNO.COLOR_HEX.yellow, LUNO.COLOR_HEX.green, LUNO.COLOR_HEX.blue];
    const angles = [Math.PI/2, Math.PI, -Math.PI/2, 0]; // bottom, left, top, right
    const r = cs * 1.3;

    for (let i = 0; i < 4; i++) {
      const a = angles[i];
      ctx.fillStyle = colors[i] + '35';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.7) * r, cy + Math.sin(a - 0.7) * r);
      ctx.lineTo(cx + Math.cos(a + 0.7) * r, cy + Math.sin(a + 0.7) * r);
      ctx.closePath();
      ctx.fill();
    }

    // Center circle
    ctx.fillStyle = '#0c1018';
    ctx.beginPath();
    ctx.arc(cx, cy, cs * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    ctx.font = `bold ${cs*0.35}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOME', cx, cy);
  }

  /* ── Tokens ────────────────────────────── */

  _drawTokens() {
    const ctx = this.ctx, cs = this.cellSize;
    this.tokenTargets = [];

    for (let pi = 0; pi < 4; pi++) {
      const color = LUNO.PLAYER_COLORS[pi];
      const hex   = LUNO.COLOR_HEX[color];

      for (let ti = 0; ti < 4; ti++) {
        const tok = this.game.players[pi].tokens[ti];
        let [gc, gr] = this.game.getTokenGridPos(pi, ti);

        // Skip if animating this specific token (drawn separately)
        if (this.animating && this.animTokenPI === pi && this.animTokenTI === ti) continue;

        // Slight offset for stacked tokens
        const offset = this._stackOffset(pi, ti, gc, gr);
        const sx = this.gx(gc) + offset.dx;
        const sy = this.gy(gr) + offset.dy;
        const radius = tok.inBase ? cs * 0.3 : cs * 0.34;

        this._drawOneToken(sx, sy, radius, hex, color, ti, tok.finished);

        // Save target for click detection
        this.tokenTargets.push({ pi, ti, x: sx, y: sy, r: radius });
      }
    }

    // Draw animating token on top
    if (this.animating) {
      const pi = this.animTokenPI;
      const ti = this.animTokenTI;
      const hex = LUNO.COLOR_HEX[LUNO.PLAYER_COLORS[pi]];
      const color = LUNO.PLAYER_COLORS[pi];
      const t = this.animProgress;
      const x = this.animFromX + (this.animToX - this.animFromX) * t;
      const y = this.animFromY + (this.animToY - this.animFromY) * t;
      // Bounce arc
      const bounce = -Math.sin(t * Math.PI) * this.cellSize * 0.6;
      this._drawOneToken(x, y + bounce, this.cellSize * 0.38, hex, color, ti, false);
    }
  }

  _drawOneToken(x, y, r, hex, colorName, ti, finished) {
    const ctx = this.ctx;

    // Shadow
    ctx.fillStyle = '#00000040';
    ctx.beginPath();
    ctx.arc(x, y + 3, r, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const grad = ctx.createRadialGradient(x - r*0.3, y - r*0.3, 0, x, y, r);
    grad.addColorStop(0, LUNO.COLOR_LIGHT[colorName] || hex);
    grad.addColorStop(1, hex);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Border
    ctx.strokeStyle = '#ffffff30';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Number
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${r * 0.9}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(finished ? '✓' : (ti + 1), x, y + 1);
  }

  _stackOffset(pi, ti, gc, gr) {
    // If multiple tokens share the same grid cell, offset them
    let count = 0;
    let myIndex = 0;
    for (let t = 0; t < 4; t++) {
      const [oc, or] = this.game.getTokenGridPos(pi, t);
      if (Math.abs(oc - gc) < 0.1 && Math.abs(or - gr) < 0.1) {
        if (t < ti) myIndex++;
        count++;
      }
    }
    // Also check other players at same position
    for (let op = 0; op < 4; op++) {
      if (op === pi) continue;
      for (let t = 0; t < 4; t++) {
        const [oc, or] = this.game.getTokenGridPos(op, t);
        if (Math.abs(oc - gc) < 0.1 && Math.abs(or - gr) < 0.1) {
          count++;
        }
      }
    }
    if (count <= 1) return { dx: 0, dy: 0 };
    const offsets = [[-4,-4],[4,-4],[-4,4],[4,4]];
    const o = offsets[myIndex % 4] || [0,0];
    return { dx: o[0], dy: o[1] };
  }

  /* ── Highlights ────────────────────────── */

  setHighlights(moves) {
    this.highlights = moves || [];
  }

  _drawHighlights() {
    const ctx = this.ctx, cs = this.cellSize;
    for (const move of this.highlights) {
      if (move.type === 'move' && move.dest) {
        let gc, gr;
        if (move.dest.pathPos >= 0) {
          [gc, gr] = LUNO.MAIN_PATH[move.dest.pathPos];
        } else if (move.dest.homePos >= 0) {
          const pi = this.game.currentPlayerIndex;
          [gc, gr] = LUNO.HOME_COLUMNS[pi][move.dest.homePos];
        }
        if (gc !== undefined) {
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(this.gx(gc)+3, this.gy(gr)+3, cs-6, cs-6);
          ctx.setLineDash([]);

          // Step count label
          ctx.fillStyle = '#a855f7';
          ctx.font = `bold ${cs*0.24}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(move.steps, this.gx(gc) + cs/2, this.gy(gr) + cs*0.05);
        }
      }
      if (move.type === 'deploy') {
        const pi = this.game.currentPlayerIndex;
        const [gc, gr] = LUNO.MAIN_PATH[LUNO.PLAYER_STARTS[pi]];
        ctx.strokeStyle = '#2ed573';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(this.gx(gc)+3, this.gy(gr)+3, cs-6, cs-6);
        ctx.setLineDash([]);
      }
    }
  }

  /* ── Token Move Animation ──────────────── */

  animateMove(pi, ti, fromGrid, toGrid, callback) {
    this.animating   = true;
    this.animTokenPI = pi;
    this.animTokenTI = ti;
    this.animFromX   = this.gx(fromGrid[0]);
    this.animFromY   = this.gy(fromGrid[1]);
    this.animToX     = this.gx(toGrid[0]);
    this.animToY     = this.gy(toGrid[1]);
    this.animProgress = 0;

    const duration = 400;
    const start = performance.now();

    const step = (now) => {
      const t = Math.min((now - start) / duration, 1);
      this.animProgress = this._easeOutBack(t);
      this.render();
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        this.animating = false;
        callback && callback();
      }
    };
    requestAnimationFrame(step);
  }

  _easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  /* ── DOM: Card Rendering ───────────────── */

  renderHand(player, selectedIndex, playableIndices) {
    const container = document.getElementById('player-hand');
    container.innerHTML = '';

    player.hand.forEach((card, i) => {
      const el = this._createCardEl(card, false);
      const playable = playableIndices.includes(i);
      if (playable) el.classList.add('card-playable');
      else el.classList.add('card-disabled');
      if (i === selectedIndex) el.classList.add('card-selected');

      el.dataset.index = i;
      container.appendChild(el);
    });
  }

  renderLastCard(card) {
    const container = document.getElementById('last-card');
    container.innerHTML = '';
    if (card) {
      container.appendChild(this._createCardEl(card, true));
    }
  }

  renderActiveColor(color) {
    const el = document.getElementById('active-color-display');
    if (color) {
      el.textContent = `Active: ${color.toUpperCase()}`;
      el.style.background = (LUNO.COLOR_HEX[color] || '#888') + '30';
      el.style.color = LUNO.COLOR_HEX[color] || '#fff';
    } else {
      el.textContent = '';
      el.style.background = 'transparent';
    }
  }

  _createCardEl(card, mini) {
    const div = document.createElement('div');
    div.className = `card ${LUNO.cardCSSClass(card)}${mini ? ' card-mini' : ''}`;

    const val = document.createElement('div');
    val.className = 'card-value';
    val.textContent = LUNO.cardLabel(card);
    div.appendChild(val);

    const typeName = LUNO.cardTypeName(card);
    if (typeName) {
      const tn = document.createElement('div');
      tn.className = 'card-type';
      tn.textContent = typeName;
      div.appendChild(tn);
    }

    // Corner labels
    if (!mini) {
      const cornerText = LUNO.cardLabel(card);
      const tl = document.createElement('div');
      tl.className = 'card-corner top-left';
      tl.textContent = cornerText;
      div.appendChild(tl);
      const br = document.createElement('div');
      br.className = 'card-corner bottom-right';
      br.textContent = cornerText;
      div.appendChild(br);
    }

    return div;
  }

  /* ── DOM: Info Panel ────────────────────── */

  updatePlayerList() {
    const container = document.getElementById('player-list');
    container.innerHTML = '';
    for (let pi = 0; pi < 4; pi++) {
      const p = this.game.players[pi];
      const row = document.createElement('div');
      row.className = 'player-row' + (pi === this.game.currentPlayerIndex ? ' active' : '');

      const dot = document.createElement('span');
      dot.className = 'player-dot';
      dot.style.backgroundColor = LUNO.COLOR_HEX[p.color];
      row.appendChild(dot);

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = p.name + (p.isAI ? ' 🤖' : ' 👤');
      row.appendChild(name);

      const cards = document.createElement('span');
      cards.className = 'cards-count';
      cards.textContent = `🃏${p.hand.length}`;
      row.appendChild(cards);

      const home = document.createElement('span');
      home.className = 'tokens-home';
      home.textContent = `🏠${p.tokensHome}/4`;
      row.appendChild(home);

      container.appendChild(row);
    }
  }

  updateDrawPile() {
    document.getElementById('draw-pile-count').textContent = this.game.drawPile.length;
  }

  updateTurnIndicator() {
    const p = this.game.currentPlayer();
    const el = document.getElementById('turn-indicator');
    el.textContent = `${LUNO.PLAYER_EMOJIS[p.index]} ${p.name}'s Turn`;
    el.style.color = LUNO.COLOR_HEX[p.color];

    const dir = document.getElementById('direction-indicator');
    dir.textContent = this.game.direction === 1 ? '↻ Clockwise' : '↺ Counter-CW';

    document.getElementById('turn-count').textContent = `Turn ${this.game.turnCount}`;
  }

  addLogEntry(msg) {
    const container = document.getElementById('log-entries');
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.textContent = msg;
    container.prepend(entry);
    // Trim old entries
    while (container.children.length > 40) container.removeChild(container.lastChild);
  }

  setPhaseHint(text) {
    document.getElementById('phase-hint').textContent = text;
  }

  /* ── Utility ────────────────────────────── */

  _roundRect(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  /** Find which token (if any) is near a canvas click. */
  hitTestToken(canvasX, canvasY) {
    for (const tt of this.tokenTargets) {
      const dx = canvasX - tt.x;
      const dy = canvasY - tt.y;
      if (dx*dx + dy*dy <= tt.r*tt.r * 1.6) return tt;
    }
    return null;
  }
};
