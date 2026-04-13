/* =============================================
   LUNO — Main Controller
   ============================================= */

(function() {
  'use strict';

  let game, renderer;
  const AI_DELAY = 900; // ms before AI acts

  /* ── Start Screen ───────────────────────── */

  document.addEventListener('DOMContentLoaded', () => {
    // Colour picker
    const colorBtns = document.querySelectorAll('.color-opt');
    colorBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        colorBtns.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    // Start button
    document.getElementById('start-btn').addEventListener('click', () => {
      const sel = document.querySelector('.color-opt.selected');
      const humanIndex = parseInt(sel.dataset.color, 10);
      startGame(humanIndex);
    });
  });

  /* ── Game Bootstrap ─────────────────────── */

  function startGame(humanIndex) {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('game-screen').style.display = 'flex';

    game = new LUNO.Game(humanIndex);
    const canvas = document.getElementById('board-canvas');
    renderer = new LUNO.Renderer(canvas, game);

    // Event wiring
    game.on('log', msg => renderer.addLogEntry(msg));
    game.on('turnChange', () => updateUI());

    // Canvas click → token selection
    canvas.addEventListener('click', onCanvasClick);

    // Card clicks (delegated)
    document.getElementById('player-hand').addEventListener('click', onCardClick);

    // Draw button
    document.getElementById('draw-btn').addEventListener('click', onDrawClick);

    // LUNO button
    document.getElementById('luno-btn').addEventListener('click', onLunoClick);

    updateUI();
    // If AI goes first, trigger
    if (game.currentPlayer().isAI) scheduleAI();
  }

  /* ── UI Update ──────────────────────────── */

  function updateUI() {
    if (!game || !renderer) return;

    renderer.updateTurnIndicator();
    renderer.updatePlayerList();
    renderer.updateDrawPile();
    renderer.renderLastCard(game.lastPlayedCard);
    renderer.renderActiveColor(game.activeColor);

    const human = game.humanPlayer();
    const playable = game.isHumanTurn() && game.phase === 'SELECT_CARD'
                     ? game.getPlayableIndices(game.humanIndex) : [];
    renderer.renderHand(human, game.selectedCardIndex, playable);

    // Draw button
    const drawBtn = document.getElementById('draw-btn');
    drawBtn.disabled = !(game.isHumanTurn() && game.phase === 'SELECT_CARD');

    // LUNO button
    const lunoBtn = document.getElementById('luno-btn');
    lunoBtn.style.display = (game.mustCallLuno === game.humanIndex && !game.lunoCalled) ? '' : 'none';

    // Phase hint
    if (game.phase === 'GAME_OVER') {
      const w = game.players[game.winner];
      renderer.setPhaseHint(`🎉 ${w.name} wins!`);
      showGameOverModal(w);
    } else if (!game.isHumanTurn()) {
      renderer.setPhaseHint(`${game.currentPlayer().name} is thinking…`);
    } else if (game.phase === 'SELECT_CARD') {
      const canP = playable.length > 0;
      renderer.setPhaseHint(canP ? 'Select a card to play' : 'No playable cards — draw');
    } else if (game.phase === 'SELECT_TOKEN') {
      renderer.setPhaseHint('Select a token to move');
    }

    renderer.setHighlights([]);
    renderer.render();
  }

  /* ── Human: Card Click ──────────────────── */

  function onCardClick(e) {
    if (!game.isHumanTurn() || game.phase === 'GAME_OVER') return;

    const cardEl = e.target.closest('.card');
    if (!cardEl || cardEl.classList.contains('card-disabled')) return;

    const idx = parseInt(cardEl.dataset.index, 10);
    if (isNaN(idx)) return;

    const card = game.humanPlayer().hand[idx];
    if (!game.isCardPlayable(card)) return;

    // If already selected and clicking again → deselect
    if (game.selectedCardIndex === idx) {
      game.selectedCardIndex = -1;
      game.validMoves = [];
      game.phase = 'SELECT_CARD';
      updateUI();
      return;
    }

    game.selectedCardIndex = idx;
    game.validMoves = game.getValidMoves(game.humanIndex, idx);

    // If card is purely an action (skip/reverse/draw2) with no deploy option,
    // or all moves are 'action' type, execute immediately
    const hasTokenMove = game.validMoves.some(m => m.type === 'move' || m.type === 'deploy' || m.type === 'swap');

    if (!hasTokenMove) {
      // Auto-execute action
      executeHumanPlay(idx, game.validMoves[0], null);
      return;
    }

    // Need to select a token → show highlights
    game.phase = 'SELECT_TOKEN';

    // For wild/wild4 with multiple step options per token, simplify:
    // group by tokenIndex, pick best (highest steps) for each token
    const simplified = simplifyMoves(game.validMoves);
    game.validMoves = simplified;

    renderer.setHighlights(simplified);
    updateUI();
    renderer.setHighlights(simplified);
    renderer.render();
  }

  /** For wild cards with many step options, keep only the best per token. */
  function simplifyMoves(moves) {
    const byToken = {};
    const others = [];
    for (const m of moves) {
      if (m.type === 'move') {
        const key = m.tokenIndex;
        if (!byToken[key] || m.steps > byToken[key].steps) byToken[key] = m;
      } else {
        others.push(m);
      }
    }
    return [...Object.values(byToken), ...others];
  }

  /* ── Human: Canvas Click (Token Selection) ─ */

  function onCanvasClick(e) {
    if (!game.isHumanTurn() || game.phase !== 'SELECT_TOKEN') return;

    const rect = renderer.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (renderer.canvas.width / rect.width);
    const y = (e.clientY - rect.top)  * (renderer.canvas.height / rect.height);

    const hit = renderer.hitTestToken(x, y);
    if (!hit || hit.pi !== game.humanIndex) return;

    // Find matching move
    const move = game.validMoves.find(m =>
      (m.type === 'move' && m.tokenIndex === hit.ti) ||
      (m.type === 'deploy' && m.tokenIndex === hit.ti) ||
      (m.type === 'swap' && (m.tokenA === hit.ti || m.tokenB === hit.ti))
    );

    if (!move) {
      // Maybe clicking a base token for deploy
      const deployMove = game.validMoves.find(m => m.type === 'deploy');
      if (deployMove && game.humanPlayer().tokens[hit.ti].inBase) {
        executeWithColorChoice(game.selectedCardIndex, {...deployMove, tokenIndex: hit.ti});
        return;
      }
      return;
    }

    executeWithColorChoice(game.selectedCardIndex, move);
  }

  /** If wild card, ask for color; otherwise execute directly. */
  function executeWithColorChoice(cardIndex, move) {
    const card = game.humanPlayer().hand[cardIndex];
    if (card.type === 'wild' || card.type === 'wild4') {
      showColorModal(color => {
        executeHumanPlay(cardIndex, move, color);
      });
    } else {
      executeHumanPlay(cardIndex, move, null);
    }
  }

  /* ── Human: Execute Play ────────────────── */

  function executeHumanPlay(cardIndex, move, chosenColor) {
    game.phase = 'ANIMATING';
    renderer.setHighlights([]);

    const pi = game.humanIndex;
    const fromGrids = {};

    // Capture "from" positions for animation
    if (move.type === 'move' || move.type === 'deploy') {
      fromGrids[move.tokenIndex] = game.getTokenGridPos(pi, move.tokenIndex);
    }

    const result = game.executePlay(pi, cardIndex, move, chosenColor);

    // Animate if token moved
    if ((move.type === 'move' || move.type === 'deploy') && fromGrids[move.tokenIndex]) {
      const toGrid = game.getTokenGridPos(pi, move.tokenIndex);
      renderer.animateMove(pi, move.tokenIndex, fromGrids[move.tokenIndex], toGrid, () => {
        finishHumanTurn(result);
      });
    } else {
      finishHumanTurn(result);
    }
  }

  function finishHumanTurn(result) {
    if (game.phase === 'GAME_OVER') { updateUI(); return; }

    // Show LUNO button briefly if needed
    updateUI();

    // Wait a beat, then advance
    const skipNext = (result.effect === 'skip' || result.effect === 'draw4skip'
                      || (game.lastPlayedCard && game.lastPlayedCard.type === 'draw2' && result.effect === 'draw2'));

    setTimeout(() => {
      game.advanceTurn(skipNext);
      updateUI();
      if (game.currentPlayer().isAI && game.phase !== 'GAME_OVER') scheduleAI();
    }, game.mustCallLuno === game.humanIndex ? 2500 : 600);
  }

  /* ── Human: Draw ────────────────────────── */

  function onDrawClick() {
    if (!game.isHumanTurn() || game.phase !== 'SELECT_CARD') return;
    game.drawInsteadOfPlay(game.humanIndex);
    game.phase = 'ANIMATING';
    updateUI();
    setTimeout(() => {
      game.advanceTurn(false);
      updateUI();
      if (game.currentPlayer().isAI && game.phase !== 'GAME_OVER') scheduleAI();
    }, 600);
  }

  /* ── Human: LUNO Call ───────────────────── */

  function onLunoClick() {
    game.callLuno(game.humanIndex);
    document.getElementById('luno-btn').style.display = 'none';
  }

  /* ── AI Turn ────────────────────────────── */

  function scheduleAI() {
    if (game.phase === 'GAME_OVER') return;
    game.phase = 'AI_TURN';
    setTimeout(() => runAI(), AI_DELAY);
  }

  function runAI() {
    if (game.phase === 'GAME_OVER') return;
    const pi = game.currentPlayerIndex;
    const decision = LUNO.AI.decide(game, pi);

    if (decision.draw) {
      game.drawInsteadOfPlay(pi);
      updateUI();
      setTimeout(() => {
        game.advanceTurn(false);
        updateUI();
        if (game.currentPlayer().isAI && game.phase !== 'GAME_OVER') scheduleAI();
      }, 500);
      return;
    }

    const fromGrid = game.getTokenGridPos(pi, decision.move.tokenIndex || 0);
    const result = game.executePlay(pi, decision.cardIndex, decision.move, decision.chosenColor);

    // LUNO call
    if (game.mustCallLuno === pi) {
      if (LUNO.AI.shouldCallLuno()) game.callLuno(pi);
    }

    // Animate
    const hasAnim = decision.move.type === 'move' || decision.move.type === 'deploy';
    const ti = decision.move.tokenIndex || 0;

    const finishAI = () => {
      if (game.phase === 'GAME_OVER') { updateUI(); return; }
      const skipNext = (result.effect === 'skip' || result.effect === 'draw4skip'
                        || (game.lastPlayedCard && game.lastPlayedCard.type === 'draw2' && result.effect === 'draw2'));
      game.advanceTurn(skipNext);
      updateUI();
      if (game.currentPlayer().isAI && game.phase !== 'GAME_OVER') scheduleAI();
    };

    if (hasAnim) {
      const toGrid = game.getTokenGridPos(pi, ti);
      renderer.animateMove(pi, ti, fromGrid, toGrid, () => {
        updateUI();
        setTimeout(finishAI, 350);
      });
    } else {
      updateUI();
      setTimeout(finishAI, 400);
    }
  }

  /* ── Modals ─────────────────────────────── */

  function showColorModal(callback) {
    const overlay = document.getElementById('modal-overlay');
    const content = document.getElementById('modal-content');
    overlay.style.display = 'flex';
    content.innerHTML = `
      <h2>🌈 Choose a Colour</h2>
      <p>Pick the active colour for the next player to match</p>
      <div class="color-choose">
        <button data-color="red" style="color:${LUNO.COLOR_HEX.red}">🔴</button>
        <button data-color="green" style="color:${LUNO.COLOR_HEX.green}">🟢</button>
        <button data-color="yellow" style="color:${LUNO.COLOR_HEX.yellow}">🟡</button>
        <button data-color="blue" style="color:${LUNO.COLOR_HEX.blue}">🔵</button>
      </div>
    `;
    content.querySelectorAll('.color-choose button').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.style.display = 'none';
        callback(btn.dataset.color);
      });
    });
  }

  function showGameOverModal(winner) {
    const overlay = document.getElementById('modal-overlay');
    const content = document.getElementById('modal-content');
    overlay.style.display = 'flex';
    content.innerHTML = `
      <div class="winner-text">🎉🏆🎉</div>
      <h2 style="color:${LUNO.COLOR_HEX[winner.color]}">${winner.name} Wins!</h2>
      <p>${winner.isAI ? 'Better luck next time!' : 'Congratulations, you won!'}</p>
      <p style="font-size:.85rem; color:var(--text-dim)">Game lasted ${game.turnCount} turns</p>
      <button class="modal-btn" onclick="location.reload()">🔄 Play Again</button>
    `;
  }

})();
