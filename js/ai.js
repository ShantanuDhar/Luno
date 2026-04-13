/* ═══════════════════════════════════════════
   LUNO — AI Player
   ═══════════════════════════════════════════ */

LUNO.AI = class {
  static decide(G, pi) {
    const p = G.P[pi];
    const playable = G.playableIdxs(pi);
    if (!playable.length) return { draw: true };

    let best = -Infinity, pick = null;

    for (const ci of playable) {
      const moves = G.getMoves(pi, ci);
      for (const m of moves) {
        const sc = this._score(G, p, ci, m);
        if (sc > best) { best = sc; pick = { ci, m }; }
      }
    }

    if (!pick) {
      const ci = playable[0];
      const moves = G.getMoves(pi, ci);
      pick = { ci, m: moves[0] || { type: 'noop' } };
    }

    // Color for wild
    let clr = null;
    const cd = p.hand[pick.ci];
    if (cd.t === 'wild' || cd.t === 'w4') clr = this._bestClr(p);
    pick.clr = clr;
    return pick;
  }

  static _score(G, p, ci, m) {
    let s = 0;
    const cd = p.hand[ci];

    switch (m.type) {
      case 'deploy':
        s += 40;
        if (p.tok.every(t => t.base || t.done)) s += 25;
        break;
      case 'move': {
        const start = LUNO.STARTS[p.idx];
        const tok = p.tok[m.ti];
        const dist = (tok.pos - start + 52) % 52;
        s += dist * .5 + m.steps * 1.5;
        if (m.dest.home >= 0) s += 35;
        if (m.dest.done) s += 100;
        if (m.bonus > 0) s += 15;
        // Capture potential
        if (m.dest.pos >= 0 && !LUNO.SAFE.includes(m.dest.pos)) {
          for (let op = 0; op < 4; op++) {
            if (op === p.idx) continue;
            for (const ot of G.P[op].tok) { if (ot.pos === m.dest.pos) s += 50; }
          }
        }
        break;
      }
      case 'swap0':
        s += 30; // swapping is usually good
        // better if our token goes forward
        {
          const myPos = p.tok[m.myTI].pos;
          const oppPos = G.P[m.oppPI].tok[m.oppTI].pos;
          const dist1 = (myPos - LUNO.STARTS[p.idx] + 52) % 52;
          const dist2 = (oppPos - LUNO.STARTS[p.idx] + 52) % 52;
          if (dist2 > dist1) s += (dist2 - dist1) * 1.5;
        }
        break;
      case 'action':
        if (m.effect === 'skip') s += 20;
        if (m.effect === 'rev') s += 10;
        if (m.effect === 'd2') s += 25;
        break;
      case 'noop': s -= 5; break;
    }

    if (cd.t === 'wild') s -= 10;
    if (cd.t === 'w4') s -= 5;
    s += Math.random() * 8;
    return s;
  }

  static _bestClr(p) {
    const cnt = { red: 0, green: 0, yellow: 0, blue: 0 };
    for (const c of p.hand) if (c.c) cnt[c.c]++;
    let best = p.color, bv = cnt[best] || 0;
    for (const c of LUNO.COLORS) if (cnt[c] > bv) { bv = cnt[c]; best = c; }
    return best;
  }

  static shouldCallLuno() { return Math.random() < .9; }
};
