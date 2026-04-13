/* ═══════════════════════════════════════════
   LUNO — Main Controller (complete rewrite)
   ═══════════════════════════════════════════ */

(function() {
  'use strict';

  let G, R; // game, renderer
  const AI_MS = 850;

  /* ═══ Start Screen ═══ */
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.cbtn').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.cbtn').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
      });
    });
    document.getElementById('start-btn').addEventListener('click', () => {
      const ci = parseInt(document.querySelector('.cbtn.sel').dataset.ci, 10);
      boot(ci);
    });
  });

  /* ═══ Boot Game ═══ */
  function boot(humanIdx) {
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.remove('hidden');

    G = new LUNO.Game(humanIdx);
    R = new LUNO.Renderer(document.getElementById('cvs'), G);

    G.on('log', m => R.addLog(m));
    G.on('turn', () => ui());

    document.getElementById('cvs').addEventListener('click', onBoard);
    document.getElementById('hand').addEventListener('click', onCard);
    document.getElementById('draw-btn').addEventListener('click', onDraw);
    document.getElementById('luno-btn').addEventListener('click', onLuno);

    ui();
    if (G.cur().ai) aiGo();
  }

  /* ═══ UI Refresh ═══ */
  function ui() {
    if (!G || !R) return;
    R.updTurn(); R.updPlayers(); R.updDeck();
    R.renderLast(G.lastCard); R.renderClr(G.activeClr);

    const play = G.isHuman() && G.phase === 'CARD' ? G.playableIdxs(G.humanIdx) : [];
    R.renderHand(G.human(), G.selCard, play);

    document.getElementById('draw-btn').disabled = !(G.isHuman() && G.phase === 'CARD');
    const lb = document.getElementById('luno-btn');
    lb.classList.toggle('hidden', !(G.lunoNeeded === G.humanIdx && !G.lunoDone));

    if (G.phase === 'OVER') {
      const w = G.P[G.winner];
      R.setMsg(`🎉 ${w.name} wins!`);
      showEnd(w);
    } else if (!G.isHuman()) {
      R.setMsg(`${G.cur().name} thinking…`);
    } else if (G.phase === 'CARD') {
      R.setMsg(play.length ? 'Pick a card' : 'No match — draw');
    } else if (G.phase === 'TOKEN') {
      R.setMsg('Pick a token');
    }

    if (G.phase !== 'TOKEN') R.setHL([]);
    R.draw();
  }

  /* ═══ Card Click ═══ */
  function onCard(e) {
    if (!G.isHuman() || G.phase === 'OVER') return;

    // Allow re-clicking during TOKEN phase to re-select
    if (G.phase !== 'CARD' && G.phase !== 'TOKEN') return;

    const el = e.target.closest('.card');
    if (!el || el.classList.contains('cd')) return;
    const idx = parseInt(el.dataset.i, 10);
    if (isNaN(idx)) return;
    const cd = G.human().hand[idx];
    if (!G.canPlay(cd)) return;

    // Toggle off
    if (G.selCard === idx) {
      G.selCard = -1; G.moves = []; G.phase = 'CARD'; ui(); return;
    }

    G.selCard = idx;
    G.moves = G.getMoves(G.humanIdx, idx);

    // If purely action (no token interaction), execute immediately
    const hasInteract = G.moves.some(m => m.type==='move'||m.type==='deploy'||m.type==='swap0');

    if (!hasInteract) {
      go(idx, G.moves[0], null); return;
    }

    // Need token selection
    G.phase = 'TOKEN';

    // Simplify wild moves: keep best per token
    const simp = simplify(G.moves);
    G.moves = simp;
    R.setHL(simp); ui(); R.setHL(simp); R.draw();
  }

  function simplify(moves) {
    const byT = {}, rest = [];
    for (const m of moves) {
      if (m.type==='move') { const k=m.ti; if(!byT[k]||m.steps>byT[k].steps)byT[k]=m; }
      else rest.push(m);
    }
    return [...Object.values(byT), ...rest];
  }

  /* ═══ Board Click (Token Select) ═══ */
  function onBoard(e) {
    if (!G.isHuman() || G.phase !== 'TOKEN') return;
    const rect = R.cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (R.cv.width / rect.width);
    const y = (e.clientY - rect.top) * (R.cv.height / rect.height);
    const hit = R.hitTok(x, y);
    if (!hit) return;

    const tok = G.P[hit.pi].tok[hit.ti];

    // Clicking own base token → deploy
    if (hit.pi === G.humanIdx && tok.base) {
      const dm = G.moves.find(m => m.type === 'deploy');
      if (dm) { goWithClr(G.selCard, dm); return; }
      return;
    }

    // Clicking own on-board token → move
    if (hit.pi === G.humanIdx) {
      const mm = G.moves.find(m => m.type === 'move' && m.ti === hit.ti);
      if (mm) { goWithClr(G.selCard, mm); return; }
      return;
    }

    // Clicking opponent token → swap0
    const sm = G.moves.find(m => m.type === 'swap0' && m.oppPI === hit.pi && m.oppTI === hit.ti);
    if (sm) { goWithClr(G.selCard, sm); return; }
  }

  function goWithClr(ci, move) {
    const cd = G.human().hand[ci];
    if (cd.t === 'wild' || cd.t === 'w4') {
      showClrPick(clr => go(ci, move, clr));
    } else {
      go(ci, move, null);
    }
  }

  /* ═══ Execute Human Play ═══ */
  function go(ci, move, clr) {
    G.phase = 'ANIM'; R.setHL([]);

    const pi = G.humanIdx;
    const ti = move.ti !== undefined ? move.ti : (move.type==='deploy' ? G.P[pi].tok.findIndex(t=>t.base) : move.myTI ?? 0);
    const from = G.tokGrid(pi, ti);

    const res = G.exec(pi, ci, move, clr);
    const rti = res.ti >= 0 ? res.ti : ti;

    const needAnim = move.type === 'move' || move.type === 'deploy' || move.type === 'swap0';

    if (needAnim) {
      const to = G.tokGrid(pi, rti);
      R.animMove(pi, rti, from, to, () => finish(res));
    } else {
      finish(res);
    }
  }

  function finish(res) {
    if (G.phase === 'OVER') { ui(); return; }
    ui();
    const skip = res.effect === 'skip' || res.effect === 'w4skip' || res.effect === 'd2';
    setTimeout(() => {
      G.advance(skip); ui();
      if (G.cur().ai && G.phase !== 'OVER') aiGo();
    }, G.lunoNeeded === G.humanIdx ? 2500 : 550);
  }

  /* ═══ Draw Card ═══ */
  function onDraw() {
    if (!G.isHuman() || G.phase !== 'CARD') return;
    G.drawCard(G.humanIdx);
    G.phase = 'ANIM'; ui();
    setTimeout(() => {
      G.advance(false); ui();
      if (G.cur().ai && G.phase !== 'OVER') aiGo();
    }, 550);
  }

  /* ═══ LUNO Call ═══ */
  function onLuno() {
    G.callLuno(G.humanIdx);
    document.getElementById('luno-btn').classList.add('hidden');
  }

  /* ═══ AI Turn ═══ */
  function aiGo() {
    if (G.phase === 'OVER') return;
    G.phase = 'AI';
    setTimeout(() => runAI(), AI_MS);
  }

  function runAI() {
    if (G.phase === 'OVER') return;
    const pi = G.curPI;
    const dec = LUNO.AI.decide(G, pi);

    if (dec.draw) {
      G.drawCard(pi); ui();
      setTimeout(() => { G.advance(false); ui(); if(G.cur().ai&&G.phase!=='OVER')aiGo(); }, 450);
      return;
    }

    const ti = dec.m.ti !== undefined ? dec.m.ti : (dec.m.type==='deploy' ? G.P[pi].tok.findIndex(t=>t.base) : dec.m.myTI ?? 0);
    const from = G.tokGrid(pi, ti);
    const res = G.exec(pi, dec.ci, dec.m, dec.clr);
    const rti = res.ti >= 0 ? res.ti : ti;

    if (G.lunoNeeded === pi && LUNO.AI.shouldCallLuno()) G.callLuno(pi);

    const needAnim = dec.m.type==='move'||dec.m.type==='deploy'||dec.m.type==='swap0';

    const done = () => {
      if (G.phase === 'OVER') { ui(); return; }
      const skip = res.effect==='skip'||res.effect==='w4skip'||res.effect==='d2';
      G.advance(skip); ui();
      if (G.cur().ai && G.phase !== 'OVER') aiGo();
    };

    if (needAnim) {
      const to = G.tokGrid(pi, rti);
      R.animMove(pi, rti, from, to, () => { ui(); setTimeout(done, 300); });
    } else {
      ui(); setTimeout(done, 350);
    }
  }

  /* ═══ Modals ═══ */
  function showClrPick(cb) {
    const bg = document.getElementById('modal-bg');
    const md = document.getElementById('modal');
    bg.classList.remove('hidden');
    md.innerHTML = `<h2>🌈 Pick a Colour</h2><p>Choose the active colour</p>
      <div class="mchoose">
        <button data-c="red" style="color:${LUNO.HEX.red}">🔴</button>
        <button data-c="green" style="color:${LUNO.HEX.green}">🟢</button>
        <button data-c="yellow" style="color:${LUNO.HEX.yellow}">🟡</button>
        <button data-c="blue" style="color:${LUNO.HEX.blue}">🔵</button>
      </div>`;
    md.querySelectorAll('.mchoose button').forEach(b => {
      b.addEventListener('click', () => { bg.classList.add('hidden'); cb(b.dataset.c); });
    });
  }

  function showEnd(w) {
    const bg = document.getElementById('modal-bg');
    const md = document.getElementById('modal');
    bg.classList.remove('hidden');
    md.innerHTML = `<div class="big-emoji">🎉🏆🎉</div>
      <h2 style="color:${LUNO.HEX[w.color]}">${w.name} Wins!</h2>
      <p>${w.ai?'Better luck next time!':'Congratulations, you won!'}</p>
      <p style="font-size:.8rem;color:var(--dim)">Game lasted ${G.turnN} turns</p>
      <button class="mbtn" onclick="location.reload()">🔄 Play Again</button>`;
  }

})();
