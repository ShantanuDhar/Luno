/* =============================================
   LUNO — AI Player
   ============================================= */

LUNO.AI = class {

  /**
   * Decide what to do on the AI's turn.
   * Returns { cardIndex, move, chosenColor } or { draw: true }.
   */
  static decide(game, playerIndex) {
    const player = game.players[playerIndex];
    const playable = game.getPlayableIndices(playerIndex);

    // If nothing playable, draw
    if (playable.length === 0) {
      return { draw: true };
    }

    // Score every (card, move) pair and pick the best
    let bestScore = -Infinity;
    let bestChoice = null;

    for (const ci of playable) {
      const moves = game.getValidMoves(playerIndex, ci);
      for (const move of moves) {
        const score = this._scoreMove(game, player, ci, move);
        if (score > bestScore) {
          bestScore = score;
          bestChoice = { cardIndex: ci, move };
        }
      }
    }

    if (!bestChoice) {
      // Fallback: play first playable card with first move
      const ci = playable[0];
      const moves = game.getValidMoves(playerIndex, ci);
      bestChoice = { cardIndex: ci, move: moves[0] || { type:'action', effect:'none' } };
    }

    // Choose color for wild cards
    let chosenColor = null;
    const card = player.hand[bestChoice.cardIndex];
    if (card.type === 'wild' || card.type === 'wild4') {
      chosenColor = this._pickBestColor(player);
    }

    bestChoice.chosenColor = chosenColor;
    return bestChoice;
  }

  /** Score a potential move (higher = better). */
  static _scoreMove(game, player, cardIndex, move) {
    let score = 0;
    const card = player.hand[cardIndex];

    switch (move.type) {
      case 'deploy':
        // Deploying is generally good (gets a token on the board)
        score += 40;
        // Even better if no tokens are on the board
        if (player.tokens.every(t => t.inBase || t.finished)) score += 30;
        break;

      case 'move': {
        // Prefer moves that advance tokens closest to home
        const start = LUNO.PLAYER_STARTS[player.index];
        const tok = player.tokens[move.tokenIndex];
        const distNow = (tok.pathPos - start + 52) % 52;
        score += distNow * 0.5;  // prefer tokens already far along
        score += move.steps * 1.5;

        // Bonus for entering home column
        if (move.dest.homePos >= 0) score += 35;
        // Big bonus for finishing
        if (move.dest.finished) score += 100;
        // Bonus for zone colour match (means we got extra move)
        if (move.bonus > 0) score += 15;

        // Capture potential
        if (move.dest.pathPos >= 0 && !LUNO.SAFE_POSITIONS.includes(move.dest.pathPos)) {
          for (let op = 0; op < 4; op++) {
            if (op === player.index) continue;
            for (const ot of game.players[op].tokens) {
              if (ot.pathPos === move.dest.pathPos) score += 50; // capture!
            }
          }
        }
        break;
      }

      case 'swap':
        score += 5; // Swaps are ok but not great
        break;

      case 'action':
        if (move.effect === 'skip')    score += 20;
        if (move.effect === 'reverse') score += 10;
        if (move.effect === 'draw2')   score += 25;
        if (move.effect === 'none')    score -= 5;
        break;
    }

    // Prefer playing wilds less (save them)
    if (card.type === 'wild')  score -= 10;
    if (card.type === 'wild4') score -= 5;

    // Small random factor to avoid predictable play
    score += Math.random() * 8;

    return score;
  }

  /** Pick the colour the AI has most of in hand. */
  static _pickBestColor(player) {
    const counts = { red: 0, green: 0, yellow: 0, blue: 0 };
    for (const c of player.hand) {
      if (c.color) counts[c.color]++;
    }
    // Prefer own colour, then most frequent
    let best = player.color;
    let bestN = counts[best] || 0;
    for (const co of LUNO.CARD_COLORS) {
      if (counts[co] > bestN) { bestN = counts[co]; best = co; }
    }
    return best;
  }

  /** Should the AI call LUNO? (90% chance yes — sometimes forgets) */
  static shouldCallLuno() {
    return Math.random() < 0.9;
  }
};
