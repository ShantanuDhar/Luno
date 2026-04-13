/* ═══════════════════════════════════════════
   LUNO — Game Logic (complete rewrite)
   ═══════════════════════════════════════════ */

LUNO.Game = class {
  constructor(humanIdx = 0) {
    this.humanIdx = humanIdx;
    this.curPI = humanIdx;       // current player index
    this.dir = 1;                // 1=CW, -1=CCW
    this.drawPile = [];
    this.discPile = [];
    this.activeClr = null;
    this.lastCard = null;
    this.phase = 'CARD';         // CARD | TOKEN | AI | ANIM | OVER
    this.selCard = -1;
    this.moves = [];
    this.winner = -1;
    this.log = [];
    this.turnN = 1;
    this.lunoNeeded = -1;
    this.lunoDone = false;
    this.cb = {};

    // Build players
    this.P = [];
    for (let i = 0; i < 4; i++) {
      this.P.push({
        idx: i, color: LUNO.COLORS[i], name: LUNO.NAMES[i],
        tok: Array.from({ length: 4 }, () => ({ base: true, pos: -1, home: -1, done: false })),
        hand: [], ai: i !== humanIdx, nHome: 0,
      });
    }

    // Deck
    this.drawPile = LUNO.shuffle(LUNO.mkDeck());
    for (const p of this.P) for (let i = 0; i < 7; i++) p.hand.push(this.drawPile.pop());

    // First discard (must be a number)
    let first;
    do {
      first = this.drawPile.pop();
      if (first.t !== 'num') { this.drawPile.unshift(first); LUNO.shuffle(this.drawPile); first = null; }
    } while (!first);
    this.discPile.push(first);
    this.lastCard = first;
    this.activeClr = first.c;
    this._log(`Game starts! Match: ${first.c.toUpperCase()} ${first.v}`);
  }

  /* ── Events ── */
  on(e, fn) { this.cb[e] = fn; }
  _emit(e, d) { this.cb[e] && this.cb[e](d); }
  _log(m) { this.log.unshift(m); if (this.log.length > 60) this.log.length = 60; this._emit('log', m); }

  cur() { return this.P[this.curPI]; }
  isHuman() { return this.curPI === this.humanIdx; }
  human() { return this.P[this.humanIdx]; }

  /* ══════════════════════════════════════════
     Card Playability (UNO rules)
     ══════════════════════════════════════════ */
  canPlay(cd) {
    if (!cd) return false;
    if (cd.t === 'wild' || cd.t === 'w4') return true;
    if (cd.c === this.activeClr) return true;
    if (this.lastCard) {
      if (cd.t === 'num' && this.lastCard.t === 'num' && cd.v === this.lastCard.v) return true;
      if (cd.t !== 'num' && cd.t === this.lastCard.t) return true;
    }
    return false;
  }

  playableIdxs(pi) {
    return this.P[pi].hand.map((c, i) => this.canPlay(c) ? i : -1).filter(i => i >= 0);
  }

  hasPlay(pi) { return this.playableIdxs(pi).length > 0; }

  /* ══════════════════════════════════════════
     Movement Calculation
     ══════════════════════════════════════════ */
  _calcMove(tok, pi, steps) {
    if (tok.done || tok.base) return null;
    if (tok.home >= 0) {
      const nh = tok.home + steps;
      if (nh > 5) return null;
      return { pos: -1, home: nh, done: nh === 5 };
    }
    const start = LUNO.STARTS[pi];
    const dist = (tok.pos - start + 52) % 52;
    const nd = dist + steps;
    if (nd <= 51) return { pos: (tok.pos + steps) % 52, home: -1, done: false };
    if (nd <= 57) { const h = nd - 52; return { pos: -1, home: h, done: h === 5 }; }
    return null;
  }

  _tokZone(tok) { return tok.pos >= 0 ? LUNO.zoneOf(tok.pos) : null; }

  _startFree(pi) {
    return !this.P[pi].tok.some(t => t.pos === LUNO.STARTS[pi]);
  }

  /* ══════════════════════════════════════════
     Valid Moves for a Card
     ══════════════════════════════════════════ */
  getMoves(pi, ci) {
    const p = this.P[pi], cd = p.hand[ci];
    if (!cd) return [];
    const mv = [];
    const canDeploy = cd.c === p.color || cd.t === 'wild' || cd.t === 'w4';
    const hasDeploy = canDeploy && p.tok.some(t => t.base) && this._startFree(pi);

    if (cd.t === 'num' && cd.v === 0) {
      // ══ ZERO CARD: swap with opponent token ══
      const myOnBoard = p.tok.map((t, i) => ({ t, i })).filter(x => !x.t.base && !x.t.done && x.t.pos >= 0);
      for (const my of myOnBoard) {
        for (let opi = 0; opi < 4; opi++) {
          if (opi === pi) continue;
          for (let oti = 0; oti < 4; oti++) {
            const ot = this.P[opi].tok[oti];
            if (!ot.base && !ot.done && ot.pos >= 0 && !LUNO.SAFE.includes(ot.pos)) {
              mv.push({ type: 'swap0', myTI: my.i, oppPI: opi, oppTI: oti });
            }
          }
        }
      }
      if (hasDeploy) mv.push({ type: 'deploy' });
      if (mv.length === 0) mv.push({ type: 'noop' });

    } else if (cd.t === 'num') {
      // ══ NUMBER CARD: move forward ══
      for (let ti = 0; ti < 4; ti++) {
        const tok = p.tok[ti];
        if (tok.base || tok.done) continue;
        const bonus = (cd.c && this._tokZone(tok) === cd.c) ? 2 : 0;
        const total = cd.v + bonus;
        const dest = this._calcMove(tok, pi, total);
        if (dest) mv.push({ type: 'move', ti, steps: total, dest, bonus });
      }
      if (hasDeploy) mv.push({ type: 'deploy' });
      if (mv.length === 0) mv.push({ type: 'noop' });

    } else if (cd.t === 'skip' || cd.t === 'rev' || cd.t === 'd2') {
      // ══ ACTION CARDS ══
      mv.push({ type: 'action', effect: cd.t });
      if (hasDeploy) mv.push({ type: 'deploy' });

    } else if (cd.t === 'wild') {
      // ══ WILD: move 1-5 ══
      for (let ti = 0; ti < 4; ti++) {
        const tok = p.tok[ti];
        if (tok.base || tok.done) continue;
        // pick best range for this token
        for (let s = 1; s <= 5; s++) {
          const dest = this._calcMove(tok, pi, s);
          if (dest) mv.push({ type: 'move', ti, steps: s, dest, bonus: 0 });
        }
      }
      if (hasDeploy) mv.push({ type: 'deploy' });
      if (mv.length === 0) mv.push({ type: 'noop' });

    } else if (cd.t === 'w4') {
      // ══ WILD+4: move 1-8 ══
      for (let ti = 0; ti < 4; ti++) {
        const tok = p.tok[ti];
        if (tok.base || tok.done) continue;
        for (let s = 1; s <= 8; s++) {
          const dest = this._calcMove(tok, pi, s);
          if (dest) mv.push({ type: 'move', ti, steps: s, dest, bonus: 0 });
        }
      }
      if (hasDeploy) mv.push({ type: 'deploy' });
      if (mv.length === 0) mv.push({ type: 'noop' });
    }
    return mv;
  }

  /* ══════════════════════════════════════════
     Execute Play
     ══════════════════════════════════════════ */
  exec(pi, ci, move, chosenClr) {
    const p = this.P[pi];
    const cd = p.hand.splice(ci, 1)[0];
    this.discPile.push(cd);
    this.lastCard = cd;
    this.activeClr = chosenClr || cd.c || this.activeClr;

    const res = { captured: null, deployed: false, finished: false, effect: null, ti: -1 };

    switch (move.type) {

      case 'deploy': {
        const bti = p.tok.findIndex(t => t.base);
        if (bti >= 0) {
          const tok = p.tok[bti];
          tok.base = false;
          tok.pos = LUNO.STARTS[pi];
          tok.home = -1;
          res.deployed = true;
          res.ti = bti;
          this._log(`${p.name} deploys token ${bti + 1}!`);
          res.captured = this._capture(tok.pos, pi);
        }
        break;
      }

      case 'move': {
        const tok = p.tok[move.ti];
        tok.pos = move.dest.pos;
        tok.home = move.dest.home;
        tok.done = move.dest.done;
        res.ti = move.ti;
        const bstr = move.bonus ? ` (+${move.bonus} bonus!)` : '';
        this._log(`${p.name} moves token ${move.ti + 1} by ${move.steps}${bstr}`);
        if (tok.done) { p.nHome++; res.finished = true; this._log(`🏠 ${p.name} token ${move.ti + 1} HOME!`); }
        if (tok.pos >= 0) res.captured = this._capture(tok.pos, pi);
        break;
      }

      case 'swap0': {
        const myTok = p.tok[move.myTI];
        const oppTok = this.P[move.oppPI].tok[move.oppTI];
        const tmp = myTok.pos;
        myTok.pos = oppTok.pos;
        oppTok.pos = tmp;
        res.ti = move.myTI;
        this._log(`🔄 ${p.name} swaps with ${this.P[move.oppPI].name}'s token!`);
        break;
      }

      case 'action': {
        res.effect = move.effect;
        if (move.effect === 'skip') {
          this._log(`⊘ ${p.name} plays Skip!`);
        } else if (move.effect === 'rev') {
          this.dir *= -1;
          this._log(`⟳ ${p.name} reverses direction!`);
        } else if (move.effect === 'd2') {
          const ni = this._nextPI();
          this._draw(ni, 2);
          this._log(`+2 — ${this.P[ni].name} draws 2!`);
        }
        break;
      }

      case 'noop':
        this._log(`${p.name} plays a card (no move)`);
        break;
    }

    // Wild+4 draw effect (always fires)
    if (cd.t === 'w4' && move.type !== 'noop') {
      const ni = this._nextPI();
      this._draw(ni, 4);
      res.effect = 'w4skip';
      this._log(`🌈+4 — ${this.P[ni].name} draws 4 & skipped!`);
    } else if (cd.t === 'wild') {
      this._log(`🌈 Wild → colour is ${this.activeClr}`);
    }

    // LUNO check
    if (p.hand.length === 1) { this.lunoNeeded = pi; this.lunoDone = false; }

    // Win check
    if (p.nHome >= 4) {
      p.finished = true; this.winner = pi; this.phase = 'OVER';
      this._log(`🎉🎉🎉 ${p.name} WINS! 🎉🎉🎉`);
    }
    return res;
  }

  /* ── Draw ── */
  _draw(pi, n = 1) {
    for (let i = 0; i < n; i++) {
      if (!this.drawPile.length) this._reshuffle();
      if (this.drawPile.length) this.P[pi].hand.push(this.drawPile.pop());
    }
  }
  drawCard(pi) {
    this._draw(pi, 1);
    this._log(`${this.P[pi].name} draws a card`);
    return this.P[pi].hand[this.P[pi].hand.length - 1];
  }
  _reshuffle() {
    if (this.discPile.length <= 1) return;
    const top = this.discPile.pop();
    this.drawPile = LUNO.shuffle(this.discPile);
    this.discPile = [top];
    this._log('🔄 Deck reshuffled');
  }

  /* ── Turn ── */
  _nextPI(from) {
    const f = from !== undefined ? from : this.curPI;
    return (f + this.dir + 4) % 4;
  }

  advance(skip = false) {
    // LUNO penalty
    if (this.lunoNeeded >= 0 && !this.lunoDone && this.P[this.lunoNeeded].hand.length === 1) {
      this._draw(this.lunoNeeded, 4);
      this._log(`⚠️ ${this.P[this.lunoNeeded].name} forgot LUNO! +4 penalty!`);
    }
    this.lunoNeeded = -1; this.lunoDone = false;

    let next = this._nextPI();
    if (skip) { this._log(`⊘ ${this.P[next].name} skipped!`); next = this._nextPI(next); }
    this.curPI = next;
    this.selCard = -1; this.moves = [];
    this.turnN++;
    if (this.phase !== 'OVER') this.phase = this.P[next].ai ? 'AI' : 'CARD';
    this._emit('turn');
  }

  callLuno(pi) {
    if (this.lunoNeeded === pi) { this.lunoDone = true; this._log(`🔥 ${this.P[pi].name} calls LUNO!`); }
  }

  /* ── Capture ── */
  _capture(pos, pi) {
    if (LUNO.SAFE.includes(pos)) return null;
    for (let opi = 0; opi < 4; opi++) {
      if (opi === pi) continue;
      for (let ti = 0; ti < 4; ti++) {
        const t = this.P[opi].tok[ti];
        if (t.pos === pos && !t.base && !t.done) {
          t.base = true; t.pos = -1; t.home = -1;
          this._log(`💥 ${this.P[pi].name} captures ${this.P[opi].name}'s token!`);
          return { pi: opi, ti };
        }
      }
    }
    return null;
  }

  /* ── Token grid position for rendering ── */
  tokGrid(pi, ti) {
    const t = this.P[pi].tok[ti];
    if (t.done) return [pi < 2 ? 6.6 + ti % 2 * 0.8 : 6.6 + ti % 2 * 0.8, pi === 0 || pi === 3 ? 7.4 : 6.6];
    if (t.base) return LUNO.BASE_POS[pi][ti];
    if (t.home >= 0) return LUNO.HOME_COL[pi][t.home];
    if (t.pos >= 0) return LUNO.PATH[t.pos];
    return [7, 7];
  }
};
