/* ═══════════════════════════════════════════
   LUNO — Renderer (Canvas + DOM)
   ═══════════════════════════════════════════ */

LUNO.Renderer = class {
  constructor(canvas, game) {
    this.cv = canvas;
    this.cx = canvas.getContext('2d');
    this.G = game;
    this.cs = 0; // cell size

    // Animation
    this.anim = false;
    this.aPI = -1; this.aTI = -1;
    this.aFx = 0; this.aFy = 0; this.aTx = 0; this.aTy = 0; this.aP = 0;

    this.hl = []; // highlights
    this.tgt = []; // token click targets

    this._sz();
    window.addEventListener('resize', () => this._sz());
  }

  _sz() {
    const hdr = document.getElementById('hdr');
    const foot = document.getElementById('foot');
    const wrap = this.cv.parentElement;
    const hh = hdr ? hdr.offsetHeight : 36;
    const fh = foot ? foot.offsetHeight : 110;
    const avH = window.innerHeight - hh - fh - 12;
    const avW = wrap.clientWidth - 12;
    const s = Math.min(avW, avH, 760);
    this.cv.width = s; this.cv.height = s;
    this.cs = s / 15;
    this.draw();
  }

  gx(c) { return c * this.cs; }
  gy(r) { return r * this.cs; }

  /* ── Master draw ── */
  draw() {
    const cx = this.cx, w = this.cv.width;
    cx.clearRect(0, 0, w, w);
    cx.fillStyle = '#0d1120';
    this._rrF(0, 0, w, w, 14);
    this._bases(); this._cross(); this._path(); this._homeCols(); this._center();
    this._highlights(); this._tokens();
  }

  /* ── Bases ── */
  _bases() {
    const cx = this.cx, cs = this.cs;
    const bgc = { red: '#991f35', green: '#00642e', yellow: '#9e8600', blue: '#1a47b8' };
    const slc = { red: 'rgba(255,59,92,.22)', green: 'rgba(0,200,83,.22)', yellow: 'rgba(255,214,0,.22)', blue: 'rgba(68,138,255,.22)' };
    for (let pi = 0; pi < 4; pi++) {
      const [c0, r0, c1, r1] = LUNO.BASE_RECT[pi];
      const clr = LUNO.COLORS[pi];
      // Outer
      const g = cx.createLinearGradient(this.gx(c0), this.gy(r0), this.gx(c1 + 1), this.gy(r1 + 1));
      g.addColorStop(0, bgc[clr]); g.addColorStop(1, LUNO.HEX[clr] + '30');
      cx.fillStyle = g;
      this._rrF(this.gx(c0) + 2, this.gy(r0) + 2, (c1 - c0 + 1) * cs - 4, (r1 - r0 + 1) * cs - 4, 14);
      // Inner
      const inset = cs * .7;
      cx.fillStyle = '#0d1120';
      this._rrF(this.gx(c0) + inset, this.gy(r0) + inset, (c1 - c0 + 1) * cs - inset * 2, (r1 - r0 + 1) * cs - inset * 2, 10);
      // Slots
      cx.fillStyle = slc[clr];
      for (let ti = 0; ti < 4; ti++) {
        const [bx, by] = LUNO.BASE_POS[pi][ti];
        cx.beginPath(); cx.arc(this.gx(bx), this.gy(by), cs * .34, 0, Math.PI * 2); cx.fill();
        cx.strokeStyle = LUNO.HEX[clr] + '28'; cx.lineWidth = 1; cx.stroke();
      }
    }
  }

  /* ── Cross arms ── */
  _cross() {
    const cx = this.cx, cs = this.cs, w = this.cv.width;
    cx.fillStyle = '#131830';
    cx.fillRect(this.gx(6), 0, cs * 3, w);
    cx.fillRect(0, this.gy(6), w, cs * 3);
    cx.strokeStyle = 'rgba(255,255,255,.035)'; cx.lineWidth = .5;
    for (let r = 0; r <= 14; r++)
      for (let c = 0; c <= 14; c++)
        if ((c >= 6 && c <= 8) || (r >= 6 && r <= 8))
          cx.strokeRect(this.gx(c) + .5, this.gy(r) + .5, cs - 1, cs - 1);
  }

  /* ── Path squares ── */
  _path() {
    const cx = this.cx, cs = this.cs;
    for (let i = 0; i < LUNO.PATH.length; i++) {
      const [c, r] = LUNO.PATH[i];
      const zc = LUNO.zoneOf(i), hex = LUNO.HEX[zc];
      const safe = LUNO.SAFE.includes(i), start = LUNO.STARTS.includes(i);
      cx.fillStyle = start ? hex + '55' : hex + '10';
      this._rrF(this.gx(c) + 1.5, this.gy(r) + 1.5, cs - 3, cs - 3, 3);
      cx.strokeStyle = hex + '30'; cx.lineWidth = 1;
      this._rrS(this.gx(c) + 1.5, this.gy(r) + 1.5, cs - 3, cs - 3, 3);
      if (safe) {
        cx.fillStyle = hex + 'cc'; cx.font = `${cs * .4}px serif`;
        cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('★', this.gx(c) + cs / 2, this.gy(r) + cs / 2);
      }
      if (start) {
        cx.fillStyle = hex; cx.font = `bold ${cs * .22}px sans-serif`;
        cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('▶', this.gx(c) + cs / 2, this.gy(r) + cs * .8);
      }
    }
  }

  /* ── Home columns ── */
  _homeCols() {
    const cx = this.cx, cs = this.cs;
    for (let pi = 0; pi < 4; pi++) {
      const hex = LUNO.HEX[LUNO.COLORS[pi]];
      for (let h = 0; h < 6; h++) {
        const [c, r] = LUNO.HOME_COL[pi][h];
        const a = Math.round((0.1 + h / 5 * 0.4) * 255).toString(16).padStart(2, '0');
        cx.fillStyle = hex + a;
        this._rrF(this.gx(c) + 2, this.gy(r) + 2, cs - 4, cs - 4, 3);
        cx.fillStyle = hex + '55'; cx.font = `bold ${cs * .24}px sans-serif`;
        cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText(h + 1, this.gx(c) + cs / 2, this.gy(r) + cs / 2);
      }
    }
  }

  /* ── Center ── */
  _center() {
    const cx = this.cx, cs = this.cs;
    const mx = this.gx(7) + cs / 2, my = this.gy(7) + cs / 2, r = cs * 1.35;
    const cols = [LUNO.HEX.red, LUNO.HEX.yellow, LUNO.HEX.green, LUNO.HEX.blue];
    const angs = [Math.PI / 2, Math.PI, -Math.PI / 2, 0];
    for (let i = 0; i < 4; i++) {
      cx.fillStyle = cols[i] + '28';
      cx.beginPath(); cx.moveTo(mx, my);
      cx.lineTo(mx + Math.cos(angs[i] - .72) * r, my + Math.sin(angs[i] - .72) * r);
      cx.lineTo(mx + Math.cos(angs[i] + .72) * r, my + Math.sin(angs[i] + .72) * r);
      cx.closePath(); cx.fill();
    }
    const cg = cx.createRadialGradient(mx, my, 0, mx, my, cs * .55);
    cg.addColorStop(0, '#1a1f35'); cg.addColorStop(1, '#0d1120');
    cx.fillStyle = cg; cx.beginPath(); cx.arc(mx, my, cs * .55, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = 'rgba(179,136,255,.28)'; cx.lineWidth = 2; cx.stroke();
    cx.fillStyle = '#b388ff'; cx.font = `bold ${cs * .3}px sans-serif`;
    cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('HOME', mx, my);
  }

  /* ── Tokens ── */
  _tokens() {
    const cx = this.cx, cs = this.cs; this.tgt = [];
    for (let pi = 0; pi < 4; pi++) {
      const hex = LUNO.HEX[LUNO.COLORS[pi]], clr = LUNO.COLORS[pi];
      for (let ti = 0; ti < 4; ti++) {
        if (this.anim && this.aPI === pi && this.aTI === ti) continue;
        const t = this.G.P[pi].tok[ti];
        let [gc, gr] = this.G.tokGrid(pi, ti);
        const off = this._stackOff(pi, ti, gc, gr);
        const sx = this.gx(gc) + off.dx, sy = this.gy(gr) + off.dy;
        const rad = t.base ? cs * .27 : cs * .31;
        this._tok(sx, sy, rad, hex, clr, ti, t.done);
        this.tgt.push({ pi, ti, x: sx, y: sy, r: rad + 5 });
      }
    }
    if (this.anim) {
      const hex = LUNO.HEX[LUNO.COLORS[this.aPI]], clr = LUNO.COLORS[this.aPI];
      const t = this.aP;
      const x = this.aFx + (this.aTx - this.aFx) * t, y = this.aFy + (this.aTy - this.aFy) * t;
      const bounce = -Math.sin(t * Math.PI) * this.cs * .55;
      this._tok(x, y + bounce, this.cs * .34, hex, clr, this.aTI, false);
    }
  }

  _tok(x, y, r, hex, clr, ti, done) {
    const cx = this.cx;
    cx.fillStyle = 'rgba(0,0,0,.3)'; cx.beginPath(); cx.arc(x, y + 2, r, 0, Math.PI * 2); cx.fill();
    const g = cx.createRadialGradient(x - r * .25, y - r * .25, 0, x, y, r);
    g.addColorStop(0, LUNO.LITE[clr] || '#fff'); g.addColorStop(.7, hex); g.addColorStop(1, LUNO.DARK[clr] || hex);
    cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = 'rgba(255,255,255,.18)'; cx.beginPath(); cx.arc(x - r * .15, y - r * .2, r * .4, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = 'rgba(255,255,255,.3)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.stroke();
    cx.fillStyle = '#fff'; cx.font = `bold ${r * .85}px sans-serif`;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(done ? '✓' : (ti + 1), x, y + 1);
  }

  _stackOff(pi, ti, gc, gr) {
    let n = 0, mi = 0;
    for (let t = 0; t < 4; t++) { const [a, b] = this.G.tokGrid(pi, t); if (Math.abs(a - gc) < .1 && Math.abs(b - gr) < .1) { if (t < ti) mi++; n++; } }
    for (let op = 0; op < 4; op++) { if (op === pi) continue; for (let t = 0; t < 4; t++) { const [a, b] = this.G.tokGrid(op, t); if (Math.abs(a - gc) < .1 && Math.abs(b - gr) < .1) n++; } }
    if (n <= 1) return { dx: 0, dy: 0 };
    const o = [[-5, -5], [5, -5], [-5, 5], [5, 5]]; return { dx: o[mi % 4][0], dy: o[mi % 4][1] };
  }

  /* ── Highlights ── */
  setHL(m) { this.hl = m || []; }

  _highlights() {
    const cx = this.cx, cs = this.cs, t = Date.now() / 600;
    const pa = .5 + .3 * Math.sin(t);
    for (const m of this.hl) {
      if (m.type === 'move' && m.dest) {
        let gc, gr;
        if (m.dest.pos >= 0) [gc, gr] = LUNO.PATH[m.dest.pos];
        else if (m.dest.home >= 0) [gc, gr] = LUNO.HOME_COL[this.G.curPI][m.dest.home];
        if (gc !== undefined) {
          cx.strokeStyle = `rgba(179,136,255,${pa})`; cx.lineWidth = 3;
          cx.setLineDash([5, 3]); this._rrS(this.gx(gc) + 3, this.gy(gr) + 3, cs - 6, cs - 6, 4); cx.setLineDash([]);
          cx.fillStyle = '#b388ff'; cx.font = `bold ${cs * .2}px sans-serif`;
          cx.textAlign = 'center'; cx.textBaseline = 'top'; cx.fillText(`+${m.steps}`, this.gx(gc) + cs / 2, this.gy(gr) + 2);
        }
      }
      if (m.type === 'deploy') {
        const pi = this.G.curPI;
        const [gc, gr] = LUNO.PATH[LUNO.STARTS[pi]];
        cx.strokeStyle = `rgba(0,200,83,${pa})`; cx.lineWidth = 3;
        cx.setLineDash([5, 3]); this._rrS(this.gx(gc) + 3, this.gy(gr) + 3, cs - 6, cs - 6, 4); cx.setLineDash([]);
        cx.fillStyle = '#00c853'; cx.font = `bold ${cs * .18}px sans-serif`;
        cx.textAlign = 'center'; cx.textBaseline = 'bottom'; cx.fillText('DEPLOY', this.gx(gc) + cs / 2, this.gy(gr) - 1);
        // Glow on base tokens
        for (let ti = 0; ti < 4; ti++) {
          if (this.G.P[pi].tok[ti].base) {
            const [bx, by] = LUNO.BASE_POS[pi][ti];
            cx.strokeStyle = `rgba(0,200,83,${pa * .7})`; cx.lineWidth = 2.5; cx.setLineDash([]);
            cx.beginPath(); cx.arc(this.gx(bx), this.gy(by), cs * .4, 0, Math.PI * 2); cx.stroke();
          }
        }
      }
      if (m.type === 'swap0') {
        // Highlight opponent token
        const [gc, gr] = LUNO.PATH[this.G.P[m.oppPI].tok[m.oppTI].pos];
        cx.strokeStyle = `rgba(255,59,92,${pa})`; cx.lineWidth = 2.5;
        cx.setLineDash([4, 3]); this._rrS(this.gx(gc) + 3, this.gy(gr) + 3, cs - 6, cs - 6, 4); cx.setLineDash([]);
        cx.fillStyle = '#ff3b5c'; cx.font = `bold ${cs * .18}px sans-serif`;
        cx.textAlign = 'center'; cx.textBaseline = 'bottom'; cx.fillText('SWAP', this.gx(gc) + cs / 2, this.gy(gr) - 1);
      }
    }
  }

  /* ── Animation ── */
  animMove(pi, ti, from, to, cb) {
    this.anim = true; this.aPI = pi; this.aTI = ti;
    this.aFx = this.gx(from[0]); this.aFy = this.gy(from[1]);
    this.aTx = this.gx(to[0]); this.aTy = this.gy(to[1]); this.aP = 0;
    const dur = 400, st = performance.now();
    const step = now => {
      const t = Math.min((now - st) / dur, 1);
      this.aP = 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2); // easeOutBack
      this.draw();
      if (t < 1) requestAnimationFrame(step); else { this.anim = false; cb && cb(); }
    };
    requestAnimationFrame(step);
  }

  /* ── DOM: Cards ── */
  renderHand(p, selIdx, playable) {
    const c = document.getElementById('hand'); c.innerHTML = '';
    p.hand.forEach((cd, i) => {
      const el = this._cardEl(cd, false);
      if (playable.includes(i)) el.classList.add('cp'); else el.classList.add('cd');
      if (i === selIdx) el.classList.add('cs');
      el.dataset.i = i; c.appendChild(el);
    });
  }

  renderLast(cd) {
    const c = document.getElementById('last-card'); c.innerHTML = '';
    if (cd) c.appendChild(this._cardEl(cd, true));
  }

  renderClr(clr) {
    const el = document.getElementById('active-clr');
    if (clr) { el.textContent = `Active: ${clr.toUpperCase()}`; el.style.background = (LUNO.HEX[clr] || '#888') + '22'; el.style.color = LUNO.HEX[clr] || '#fff'; }
    else { el.textContent = ''; el.style.background = 'transparent'; }
  }

  _cardEl(cd, mini) {
    const d = document.createElement('div');
    d.className = `card ${LUNO.cClass(cd)}${mini ? ' mn' : ''}`;
    const v = document.createElement('div'); v.className = 'cv'; v.textContent = LUNO.cLabel(cd); d.appendChild(v);
    const tn = LUNO.cType(cd);
    if (tn) { const t = document.createElement('div'); t.className = 'ct'; t.textContent = tn; d.appendChild(t); }
    if (!mini) {
      const txt = LUNO.cLabel(cd);
      const tl = document.createElement('div'); tl.className = 'cc tl'; tl.textContent = txt; d.appendChild(tl);
      const br = document.createElement('div'); br.className = 'cc br'; br.textContent = txt; d.appendChild(br);
    }
    return d;
  }

  /* ── DOM: Info panel ── */
  updPlayers() {
    const c = document.getElementById('plist'); c.innerHTML = '';
    for (let pi = 0; pi < 4; pi++) {
      const p = this.G.P[pi];
      const row = document.createElement('div'); row.className = 'prow' + (pi === this.G.curPI ? ' act' : '');
      row.innerHTML = `<span class="pdot" style="background:${LUNO.HEX[p.color]}"></span>`
        + `<span class="pname">${p.name}${p.ai ? ' 🤖' : ' 👤'}</span>`
        + `<span class="pcards">🃏${p.hand.length}</span>`
        + `<span class="phome">🏠${p.nHome}/4</span>`;
      c.appendChild(row);
    }
  }

  updDeck() { document.getElementById('deck-n').textContent = this.G.drawPile.length; }

  updTurn() {
    const p = this.G.cur();
    const tb = document.getElementById('turn-badge');
    tb.textContent = `${LUNO.EMOJI[p.idx]} ${p.name}'s Turn`; tb.style.color = LUNO.HEX[p.color];
    document.getElementById('dir-badge').textContent = this.G.dir === 1 ? '↻ CW' : '↺ CCW';
    document.getElementById('turn-num').textContent = this.G.turnN;
  }

  addLog(m) {
    const c = document.getElementById('glog');
    const e = document.createElement('div'); e.className = 'logln'; e.textContent = m;
    c.prepend(e); while (c.children.length > 40) c.removeChild(c.lastChild);
  }

  setMsg(t) { document.getElementById('phase-msg').textContent = t; }

  /* ── Canvas util ── */
  _rrF(x, y, w, h, r) {
    const c = this.cx; c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); c.fill();
  }
  _rrS(x, y, w, h, r) {
    const c = this.cx; c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); c.stroke();
  }

  hitTok(cx, cy) {
    for (const t of this.tgt) { const dx = cx - t.x, dy = cy - t.y; if (dx * dx + dy * dy <= t.r * t.r * 2.2) return t; }
    return null;
  }
};
