/* =============================================
   LUNO — Game Logic
   ============================================= */

LUNO.Game = class {

  constructor(humanPlayerIndex = 0) {
    this.humanIndex = humanPlayerIndex;
    this.players = [];
    this.currentPlayerIndex = humanPlayerIndex; // Human goes first
    this.direction = 1;  // 1 = clockwise (next index), -1 = counter
    this.drawPile = [];
    this.discardPile = [];
    this.activeColor = null;   // color the next player must match
    this.lastPlayedCard = null;
    this.phase = 'SELECT_CARD'; // SELECT_CARD | SELECT_TOKEN | AI_TURN | ANIMATING | GAME_OVER
    this.selectedCardIndex = -1;
    this.validMoves = [];        // populated when a card is selected
    this.winner = -1;
    this.log = [];
    this.turnCount = 1;
    this.mustCallLuno = -1;      // playerIndex who must call, or -1
    this.lunoCalled = false;
    this.callbacks = {};         // event callbacks

    this._init();
  }

  /* ── Initialisation ─────────────────────── */

  _init() {
    // Create players
    for (let i = 0; i < 4; i++) {
      this.players.push({
        index: i,
        color: LUNO.PLAYER_COLORS[i],
        name:  LUNO.PLAYER_NAMES[i],
        tokens: Array.from({ length: 4 }, () => ({
          inBase: true, pathPos: -1, homePos: -1, finished: false,
        })),
        hand: [],
        isAI: i !== this.humanIndex,
        finished: false,
        tokensHome: 0,
      });
    }

    // Deck
    this.drawPile = LUNO.shuffle(LUNO.createDeck());
    // Deal 7 cards each
    for (const p of this.players) {
      for (let i = 0; i < 7; i++) p.hand.push(this.drawPile.pop());
    }
    // Starting discard (avoid action / wild as first card)
    let firstCard;
    do {
      firstCard = this.drawPile.pop();
      if (firstCard.type !== 'number') {
        this.drawPile.unshift(firstCard);
        LUNO.shuffle(this.drawPile);
        firstCard = null;
      }
    } while (!firstCard);
    this.discardPile.push(firstCard);
    this.lastPlayedCard = firstCard;
    this.activeColor = firstCard.color;

    this.addLog(`Game starts! Match: ${LUNO.cardLabel(firstCard)} ${firstCard.color}`);
  }

  /* ── Helpers ────────────────────────────── */

  on(evt, fn) { this.callbacks[evt] = fn; }
  emit(evt, data) { if (this.callbacks[evt]) this.callbacks[evt](data); }

  currentPlayer()  { return this.players[this.currentPlayerIndex]; }
  isHumanTurn()    { return this.currentPlayerIndex === this.humanIndex; }
  humanPlayer()    { return this.players[this.humanIndex]; }

  addLog(msg) {
    this.log.unshift(msg);
    if (this.log.length > 60) this.log.length = 60;
    this.emit('log', msg);
  }

  /* ── Card Playability (UNO rules) ──────── */

  isCardPlayable(card) {
    if (!card) return false;
    if (card.type === 'wild' || card.type === 'wild4') return true;
    if (card.color === this.activeColor) return true;
    if (this.lastPlayedCard) {
      // Match value (numbers) or type (actions)
      if (card.type === 'number' && this.lastPlayedCard.type === 'number'
          && card.value === this.lastPlayedCard.value) return true;
      if (card.type !== 'number' && card.type === this.lastPlayedCard.type) return true;
    }
    return false;
  }

  getPlayableIndices(playerIndex) {
    const hand = this.players[playerIndex].hand;
    const indices = [];
    for (let i = 0; i < hand.length; i++) {
      if (this.isCardPlayable(hand[i])) indices.push(i);
    }
    return indices;
  }

  canPlay(playerIndex) {
    return this.getPlayableIndices(playerIndex).length > 0;
  }

  /* ── Movement Calculation ───────────────── */

  /** Returns new position object or null if invalid. */
  calcMove(token, playerIndex, steps) {
    if (token.finished || token.inBase) return null;

    // Already in home column
    if (token.homePos >= 0) {
      const hp = token.homePos + steps;
      if (hp > 5) return null;
      return { pathPos: -1, homePos: hp, finished: hp === 5 };
    }

    // On main path
    const start = LUNO.PLAYER_STARTS[playerIndex];
    const dist  = (token.pathPos - start + 52) % 52;
    const nd    = dist + steps;

    if (nd <= 51) {
      return { pathPos: (token.pathPos + steps) % 52, homePos: -1, finished: false };
    } else if (nd <= 57) {
      const hp = nd - 52;
      return { pathPos: -1, homePos: hp, finished: hp === 5 };
    }
    return null; // overshoot
  }

  /** Color zone the token currently sits in (null if not on main path). */
  tokenZone(token) {
    if (token.pathPos < 0) return null;
    return LUNO.getZoneColor(token.pathPos);
  }

  /** Is the player's start square occupied by their own token? */
  startOccupied(pi) {
    const s = LUNO.PLAYER_STARTS[pi];
    return this.players[pi].tokens.some(t => t.pathPos === s);
  }

  /* ── Valid Moves for a Selected Card ────── */

  getValidMoves(playerIndex, cardIndex) {
    const player = this.players[playerIndex];
    const card   = player.hand[cardIndex];
    if (!card) return [];
    const moves = [];

    const canDeploy = () => {
      const bt = player.tokens.findIndex(t => t.inBase);
      return bt >= 0 && !this.startOccupied(playerIndex) ? bt : -1;
    };

    switch (card.type) {

      case 'number': {
        if (card.value === 0) {
          // Swap two of your own on-board tokens
          const onBoard = player.tokens
            .map((t,i) => ({ t, i }))
            .filter(x => !x.t.inBase && !x.t.finished && x.t.pathPos >= 0);
          for (let a = 0; a < onBoard.length; a++)
            for (let b = a+1; b < onBoard.length; b++)
              moves.push({ type:'swap', tokenA: onBoard[a].i, tokenB: onBoard[b].i });
          // Also just a "pass" action if no swaps possible
          if (moves.length === 0) moves.push({ type:'action', effect:'none' });
        } else {
          // Move a token forward
          for (let ti = 0; ti < 4; ti++) {
            const tok = player.tokens[ti];
            if (tok.inBase || tok.finished) continue;
            const bonus = (card.color && this.tokenZone(tok) === card.color) ? 2 : 0;
            const total = card.value + bonus;
            const dest  = this.calcMove(tok, playerIndex, total);
            if (dest) moves.push({ type:'move', tokenIndex: ti, steps: total, dest, bonus });
          }
        }
        // Deploy option (matching color or zero of matching color)
        if (card.color === player.color) {
          const bt = canDeploy();
          if (bt >= 0) moves.push({ type:'deploy', tokenIndex: bt });
        }
        // If nothing is possible, card still played (wasted)
        if (moves.length === 0) moves.push({ type:'action', effect:'none' });
        break;
      }

      case 'skip':
      case 'reverse':
      case 'draw2':
        moves.push({ type:'action', effect: card.type });
        // Deploy if matching
        if (card.color === player.color) {
          const bt = canDeploy();
          if (bt >= 0) moves.push({ type:'deploy', tokenIndex: bt });
        }
        break;

      case 'wild': {
        for (let ti = 0; ti < 4; ti++) {
          const tok = player.tokens[ti];
          if (tok.inBase || tok.finished) continue;
          // Can move 1–5
          for (let s = 1; s <= 5; s++) {
            const dest = this.calcMove(tok, playerIndex, s);
            if (dest) moves.push({ type:'move', tokenIndex: ti, steps: s, dest, bonus:0 });
          }
        }
        const bt = canDeploy();
        if (bt >= 0) moves.push({ type:'deploy', tokenIndex: bt });
        if (moves.length === 0) moves.push({ type:'action', effect:'none' });
        break;
      }

      case 'wild4': {
        for (let ti = 0; ti < 4; ti++) {
          const tok = player.tokens[ti];
          if (tok.inBase || tok.finished) continue;
          for (let s = 1; s <= 8; s++) {
            const dest = this.calcMove(tok, playerIndex, s);
            if (dest) moves.push({ type:'move', tokenIndex: ti, steps: s, dest, bonus:0 });
          }
        }
        const bt = canDeploy();
        if (bt >= 0) moves.push({ type:'deploy', tokenIndex: bt });
        if (moves.length === 0) moves.push({ type:'action', effect:'none' });
        break;
      }
    }
    return moves;
  }

  /* ── Execute a Move ─────────────────────── */

  /**
   * Plays cardIndex from player's hand, executing the chosen move.
   * For wild/wild4 cards, chosenColor is the colour chosen.
   * Returns { captured, deployed, finished, effect }.
   */
  executePlay(playerIndex, cardIndex, move, chosenColor) {
    const player = this.players[playerIndex];
    const card   = player.hand.splice(cardIndex, 1)[0];

    // Discard
    this.discardPile.push(card);
    this.lastPlayedCard = card;
    this.activeColor = chosenColor || card.color || this.activeColor;

    const result = { captured: null, deployed: false, finished: false, effect: null };

    switch (move.type) {

      case 'deploy': {
        const tok = player.tokens[move.tokenIndex];
        tok.inBase  = false;
        tok.pathPos = LUNO.PLAYER_STARTS[playerIndex];
        tok.homePos = -1;
        result.deployed = true;
        this.addLog(`${player.name} deploys a token!`);
        // Check capture at start
        result.captured = this._checkCapture(tok.pathPos, playerIndex);
        break;
      }

      case 'move': {
        const tok = player.tokens[move.tokenIndex];
        const oldPath = tok.pathPos;
        tok.pathPos = move.dest.pathPos;
        tok.homePos = move.dest.homePos;
        tok.finished = move.dest.finished;

        const bonusStr = move.bonus ? ` (+${move.bonus} bonus!)` : '';
        this.addLog(`${player.name} moves token ${move.steps} squares${bonusStr}`);

        if (tok.finished) {
          player.tokensHome++;
          this.addLog(`🏠 ${player.name} token reaches HOME!`);
          result.finished = true;
        }
        // Capture (only on main path)
        if (tok.pathPos >= 0) {
          result.captured = this._checkCapture(tok.pathPos, playerIndex);
        }
        break;
      }

      case 'swap': {
        const tA = player.tokens[move.tokenA];
        const tB = player.tokens[move.tokenB];
        const tmp = tA.pathPos;
        tA.pathPos = tB.pathPos;
        tB.pathPos = tmp;
        this.addLog(`${player.name} swaps two tokens!`);
        break;
      }

      case 'action': {
        const eff = move.effect || card.type;
        result.effect = eff;
        if (eff === 'skip') {
          this.addLog(`⊘ ${player.name} plays Skip!`);
        } else if (eff === 'reverse') {
          this.direction *= -1;
          this.addLog(`⟳ ${player.name} reverses direction!`);
        } else if (eff === 'draw2') {
          const ni = this._nextPlayerIndex();
          this.drawCards(ni, 2);
          this.addLog(`+2 — ${this.players[ni].name} draws 2 cards!`);
        } else if (eff === 'none') {
          this.addLog(`${player.name} plays a card (no move available)`);
        }
        break;
      }
    }

    // Wild Draw Four effect (always applies on top of move)
    if (card.type === 'wild4' && move.type !== 'action') {
      const ni = this._nextPlayerIndex();
      this.drawCards(ni, 4);
      result.effect = 'draw4skip';
      this.addLog(`🌈+4 — ${this.players[ni].name} draws 4 cards and is skipped!`);
    } else if (card.type === 'wild') {
      this.addLog(`🌈 ${player.name} plays Wild — colour is now ${this.activeColor}`);
    }

    // Check LUNO
    if (player.hand.length === 1) {
      this.mustCallLuno = playerIndex;
      this.lunoCalled = false;
    }

    // Check win
    if (player.tokensHome >= 4) {
      player.finished = true;
      this.winner = playerIndex;
      this.phase = 'GAME_OVER';
      this.addLog(`🎉🎉🎉 ${player.name} WINS THE GAME! 🎉🎉🎉`);
    }

    return result;
  }

  /* ── Drawing Cards ─────────────────────── */

  drawCards(playerIndex, count = 1) {
    const player = this.players[playerIndex];
    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) this._reshuffleDiscard();
      if (this.drawPile.length > 0) player.hand.push(this.drawPile.pop());
    }
  }

  /** Player draws instead of playing. */
  drawInsteadOfPlay(playerIndex) {
    this.drawCards(playerIndex, 1);
    const drawn = this.players[playerIndex].hand[this.players[playerIndex].hand.length - 1];
    this.addLog(`${this.players[playerIndex].name} draws a card`);
    // If drawn card is playable, it MAY be played (handled by controller)
    return drawn;
  }

  _reshuffleDiscard() {
    if (this.discardPile.length <= 1) return;
    const top = this.discardPile.pop();
    this.drawPile = LUNO.shuffle(this.discardPile);
    this.discardPile = [top];
    this.addLog('🔄 Discard pile reshuffled into draw pile');
  }

  /* ── Turn Advancement ──────────────────── */

  _nextPlayerIndex(from) {
    const f = from !== undefined ? from : this.currentPlayerIndex;
    return (f + this.direction + 4) % 4;
  }

  advanceTurn(skipNext = false) {
    // LUNO penalty check
    if (this.mustCallLuno >= 0 && !this.lunoCalled) {
      const p = this.players[this.mustCallLuno];
      if (p.hand.length === 1) {
        this.drawCards(this.mustCallLuno, 4);
        this.addLog(`⚠️ ${p.name} forgot to call LUNO! Draws 4 penalty cards.`);
      }
    }
    this.mustCallLuno = -1;
    this.lunoCalled = false;

    let next = this._nextPlayerIndex();
    if (skipNext) {
      this.addLog(`⊘ ${this.players[next].name} is skipped!`);
      next = this._nextPlayerIndex(next);
    }

    this.currentPlayerIndex = next;
    this.selectedCardIndex = -1;
    this.validMoves = [];
    this.turnCount++;

    if (this.phase !== 'GAME_OVER') {
      this.phase = this.players[next].isAI ? 'AI_TURN' : 'SELECT_CARD';
    }
    this.emit('turnChange');
  }

  callLuno(playerIndex) {
    if (this.mustCallLuno === playerIndex) {
      this.lunoCalled = true;
      this.addLog(`🔥 ${this.players[playerIndex].name} calls LUNO!`);
    }
  }

  /* ── Capture Logic ─────────────────────── */

  _checkCapture(pathPos, playerIndex) {
    if (LUNO.SAFE_POSITIONS.includes(pathPos)) return null;
    for (let pi = 0; pi < 4; pi++) {
      if (pi === playerIndex) continue;
      for (let ti = 0; ti < 4; ti++) {
        const tok = this.players[pi].tokens[ti];
        if (tok.pathPos === pathPos && !tok.inBase && !tok.finished) {
          // Send back to base
          tok.inBase  = true;
          tok.pathPos = -1;
          tok.homePos = -1;
          this.addLog(`💥 ${this.players[playerIndex].name} captures ${this.players[pi].name}'s token!`);
          return { playerIndex: pi, tokenIndex: ti };
        }
      }
    }
    return null;
  }

  /* ── Token Screen Positions ────────────── */

  getTokenGridPos(playerIndex, tokenIndex) {
    const tok = this.players[playerIndex].tokens[tokenIndex];
    if (tok.finished) {
      // Show near center
      const offsets = [[6.6,6.6],[7.4,6.6],[6.6,7.4],[7.4,7.4]];
      return offsets[tokenIndex];
    }
    if (tok.inBase) {
      return LUNO.BASE_POSITIONS[playerIndex][tokenIndex];
    }
    if (tok.homePos >= 0) {
      return LUNO.HOME_COLUMNS[playerIndex][tok.homePos];
    }
    if (tok.pathPos >= 0) {
      return LUNO.MAIN_PATH[tok.pathPos];
    }
    return [7, 7]; // fallback center
  }
};
