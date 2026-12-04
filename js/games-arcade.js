/* ==================== BOARD & ARCADE GAMES (4 GAMES) ==================== */
(function (global) {
  'use strict';
  const NBA = global.NBA;
  const { TimerManager } = NBA;

  /* ============================================================================
     13. GOBBLET TIC-TAC-TOE (吞噬井字棋)
  ============================================================================ */
  const Gobblet = (() => {
    const ID = 'ggb';
    let cells = [], reserves = {}, turn = 1, selDock = null, selCell = null, over = false;
    const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

    const topOf = (cell) => (cell.length ? cell[cell.length - 1] : null);
    const is2P = () => document.getElementById('ggb-ai').value === '2p';

    // FIX: Official Gobblet rule — if lifting a piece creates opponent's 3-in-a-row simultaneously,
    // opponent of `mover` wins!
    function checkWinner(board, mover = 0) {
      let p1 = false, p2 = false;
      for (const [a, b, c] of LINES) {
        const ta = topOf(board[a]), tb = topOf(board[b]), tc = topOf(board[c]);
        if (ta && tb && tc && ta.p === tb.p && tb.p === tc.p) {
          if (ta.p === 1) p1 = true;
          if (ta.p === 2) p2 = true;
        }
      }
      if (p1 && p2) return mover === 1 ? 2 : 1;
      return p1 ? 1 : (p2 ? 2 : 0);
    }

    function newGame() {
      TimerManager.clear(ID);
      cells = Array.from({ length: 9 }, () => []);
      reserves = { 1: [2, 2, 2], 2: [2, 2, 2] };
      turn = 1; selDock = null; selCell = null; over = false;
      render();
      NBA.requestSaveProgress();
    }

    function selectDock(size) {
      const canAct = is2P() ? !over : (turn === 1 && !over);
      if (!canAct || reserves[turn][size - 1] <= 0) return;
      selCell = null;
      selDock = selDock === size ? null : size;
      NBA.playTone(500, 0.04);
      render();
    }

    function clickCell(idx) {
      const canAct = is2P() ? !over : (turn === 1 && !over);
      if (!canAct) return;
      const p = turn;
      const top = topOf(cells[idx]);
      if (selDock !== null) {
        if (!top || selDock > top.s) {
          cells[idx].push({ p, s: selDock });
          reserves[p][selDock - 1]--;
          selDock = null;
          NBA.playTone(620, 0.06);
          afterMove(p);
        } else {
          NBA.showToast('只可以擺空位或者蓋住比佢細隻嘅棋！');
        }
        return;
      }
      if (selCell !== null) {
        if (selCell === idx) { selCell = null; render(); return; }
        const mv = topOf(cells[selCell]);
        if (!top || mv.s > top.s) {
          cells[selCell].pop();
          cells[idx].push(mv);
          selCell = null;
          NBA.playTone(620, 0.06);
          afterMove(p);
        } else {
          NBA.showToast('嗰格隻棋太大啦，蓋唔住！');
        }
        return;
      }
      if (top && top.p === p) {
        selCell = idx;
        NBA.playTone(480, 0.04);
        render();
      } else {
        NBA.showToast('請先揀下面隻棋嘅大細，或者撳自己場上隻棋移位');
      }
    }

    function afterMove(mover) {
      const w = checkWinner(cells, mover);
      if (w) { render(); return finish(w); }
      if (is2P()) {
        turn = turn === 1 ? 2 : 1;
        render();
        NBA.requestSaveProgress();
        return;
      }
      turn = 2;
      render();
      NBA.requestSaveProgress();
      scheduleAiIfNeeded();
    }

    function scheduleAiIfNeeded() {
      TimerManager.clear(ID);
      if (NBA.activeGame !== ID || over || is2P() || turn !== 2) return;
      TimerManager.setTimeout(ID, aiMove, 260);
    }

    function getMoves(board, res, player) {
      const moves = [];
      for (let s = 3; s >= 1; s--) {
        if (res[player][s - 1] > 0) {
          for (let i = 0; i < 9; i++) {
            const t = topOf(board[i]);
            if (!t || s > t.s) moves.push({ type: 'dock', size: s, to: i });
          }
        }
      }
      for (let f = 0; f < 9; f++) {
        const tf = topOf(board[f]);
        if (tf && tf.p === player) {
          for (let to = 0; to < 9; to++) {
            if (f !== to) {
              const tt = topOf(board[to]);
              if (!tt || tf.s > tt.s) moves.push({ type: 'move', from: f, to });
            }
          }
        }
      }
      return moves;
    }

    function applySim(board, res, player, m) {
      const nc = board.map((st) => st.map((x) => ({ ...x })));
      const nr = { 1: [...res[1]], 2: [...res[2]] };
      if (m.type === 'dock') { nc[m.to].push({ p: player, s: m.size }); nr[player][m.size - 1]--; }
      else nc[m.to].push(nc[m.from].pop());
      return { nc, nr };
    }

    function evalBoard(board, lastMover) {
      const w = checkWinner(board, lastMover);
      if (w === 2) return 1000;
      if (w === 1) return -1000;
      let sc = 0;
      const wt = [3, 2, 3, 2, 5, 2, 3, 2, 3];
      for (let i = 0; i < 9; i++) {
        const t = topOf(board[i]);
        if (t) sc += (t.p === 2 ? 1 : -1) * t.s * wt[i];
      }
      return sc;
    }

    function minimax(board, res, depth, isMax, alpha, beta, lastMover) {
      const w = checkWinner(board, lastMover);
      if (w === 2) return 1000 + depth * 10;
      if (w === 1) return -1000 - depth * 10;
      if (depth === 0) return evalBoard(board, lastMover);
      const player = isMax ? 2 : 1;
      const moves = getMoves(board, res, player);
      if (!moves.length) return 0;
      if (isMax) {
        let best = -Infinity;
        for (const m of moves) {
          const { nc, nr } = applySim(board, res, 2, m);
          best = Math.max(best, minimax(nc, nr, depth - 1, false, alpha, beta, 2));
          alpha = Math.max(alpha, best);
          if (beta <= alpha) break;
        }
        return best;
      } else {
        let best = Infinity;
        for (const m of moves) {
          const { nc, nr } = applySim(board, res, 1, m);
          best = Math.min(best, minimax(nc, nr, depth - 1, true, alpha, beta, 1));
          beta = Math.min(beta, best);
          if (beta <= alpha) break;
        }
        return best;
      }
    }

    function aiMove() {
      if (over || is2P() || turn !== 2 || NBA.activeGame !== ID) return;
      const moves = getMoves(cells, reserves, 2);
      if (!moves.length) return finish(1);
      let chosen = moves[Math.floor(Math.random() * moves.length)];
      if (document.getElementById('ggb-ai').value === 'hard') {
        let bestVal = -Infinity;
        const shuffled = NBA.shuffleArr(moves);
        for (const m of shuffled) {
          const { nc, nr } = applySim(cells, reserves, 2, m);
          const val = minimax(nc, nr, 2, false, -Infinity, Infinity, 2);
          if (val > bestVal) { bestVal = val; chosen = m; }
        }
      }
      if (chosen.type === 'dock') {
        cells[chosen.to].push({ p: 2, s: chosen.size });
        reserves[2][chosen.size - 1]--;
      } else {
        cells[chosen.to].push(cells[chosen.from].pop());
      }
      NBA.playTone(420, 0.06);
      const w = checkWinner(cells, 2);
      if (w) { render(); return finish(w); }
      turn = 1;
      render();
      NBA.requestSaveProgress();
    }

    function finish(w) {
      over = true;
      TimerManager.clear(ID);
      NBA.requestSaveProgress(true);
      if (is2P()) {
        const title = w === 1 ? '🔵 藍方（1P）贏咗！' : '🔴 紅方（2P）贏咗！';
        document.getElementById('ggb-turn').textContent = title;
        NBA.showVictory('⭕', title, '雙人同機對決精彩！', [['雙人對戰', '目前模式'], ['大食細', '三連勝出']], newGame);
        return;
      }
      const youWon = w === 1;
      NBA.recordResult(ID, youWon, { hardWin: document.getElementById('ggb-ai').value === 'hard' });
      if (youWon) {
        NBA.showVictory('⭕', '贏咗電腦 AI！', '大食細戰術用得相當漂亮！', [
          [`${NBA.stats.ggb.wins} 場`, '吞噬棋勝場'],
          [`${NBA.stats.ggb.streak} 連勝`, '目前連勝']
        ], newGame);
      } else {
        document.getElementById('ggb-turn').textContent = 'AI 贏咗！';
        NBA.showToast('AI 連成一線啦！撳「重玩」再砌過');
        NBA.playTone(220, 0.25, 'sawtooth');
      }
    }

    function render() {
      const turnEl = document.getElementById('ggb-turn');
      if (turnEl && !over) {
        if (is2P()) {
          turnEl.textContent = turn === 1 ? '到藍方行（1P）' : '到紅方行（2P）';
          turnEl.style.color = turn === 1 ? 'var(--accent-cyan-hi)' : 'var(--accent-rose)';
        } else {
          turnEl.textContent = turn === 1 ? '到你行（藍方）' : 'AI 諗緊點行...';
          turnEl.style.color = turn === 1 ? 'var(--accent-cyan-hi)' : 'var(--accent-rose)';
        }
      }
      document.getElementById('ggb-board').innerHTML = cells.map((stack, idx) => {
        const top = topOf(stack), isSel = selCell === idx;
        const pieceHtml = top
          ? `<div class="gb-piece p${top.p} gb-size-${top.s}" style="${isSel ? 'outline:3px solid #facc15;transform:scale(1.08);' : ''}">${top.s === 3 ? '大' : (top.s === 2 ? '中' : '細')}</div>`
          : '';
        return `<div class="gb-cell" onclick="Gobblet.clickCell(${idx})">${pieceHtml}</div>`;
      }).join('');
      const activeP = is2P() ? turn : 1;
      const names = ['細棋', '中棋', '大棋'];
      document.getElementById('ggb-dock').innerHTML = [1, 2, 3].map((s) => {
        const cnt = reserves[activeP][s - 1];
        return `<div class="gb-dock-item ${selDock === s ? 'selected' : ''} ${cnt === 0 ? 'disabled' : ''}" onclick="Gobblet.selectDock(${s})"><div class="gb-piece p${activeP} gb-size-${s}" style="width:${22 + s * 10}px;height:${22 + s * 10}px;font-size:11px;">${s === 3 ? '大' : (s === 2 ? '中' : '細')}</div><span style="font-size:12px;font-weight:700;">${names[s - 1]} ×${cnt}</span></div>`;
      }).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '吞噬井字棋',
      shortTitle: '⭕ 吞噬棋',
      cat: 'arcade',
      icon: '⭕',
      iconBg: 'rgba(249,115,22,0.16)',
      iconColor: 'var(--accent-orange)',
      desc: 'Gobblet 進階策略棋，大棋覆蓋小棋連成三線',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, hardWins: 0 },
      statRows: (s) => [{ name: '⭕ 吞噬井字棋', m: [[s.played, '對戰局數'], [s.wins, '勝場'], [NBA.pctStr(s), '勝率'], [s.maxStreak, '最長連勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>率先將己方 3 枚棋子連成橫線、直線或斜線即勝。</li>
        <li><strong>大食細覆蓋規則：</strong>雙方各有大(3)、中(2)、細(1) 各 2 枚棋子。大棋可以蓋住任何較細嘅棋子（包括對手或己方細棋）。</li>
        <li><strong>場上移位注意：</strong>可以將棋盤上己方最頂層棋子移去另一格，但搬開時如果令底下露出對手嘅三連，即使你落子後自己都連成三線，亦係<strong>對手即時獲勝</strong>！</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>對手：
            <select id="ggb-ai" onchange="Gobblet.newGame()">
              <option value="easy">普通 AI</option>
              <option value="hard" selected>高手 AI</option>
              <option value="2p">雙人同機</option>
            </select>
          </span>
          <span id="ggb-turn" style="color:var(--accent-cyan-hi);">到你行（藍方）</span>
          <button class="btn btn-secondary btn-sm" onclick="Gobblet.newGame()">重玩</button>
        </div>
        <div class="gobblet-board" id="ggb-board"></div>
        <div class="gb-dock" id="ggb-dock"></div>
        <p class="helper-tip">先揀下面隻棋嘅大細，再撳棋盤（大棋可直接蓋住較細嘅棋）</p>`,
      init() { newGame(); },
      newGame,
      onEnter() { render(); scheduleAiIfNeeded(); },
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        return (!over && cells.some((c) => c.length > 0))
          ? { cells, reserves, turn, ai: document.getElementById('ggb-ai').value }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('ggb-ai').value = d.ai || 'hard';
        cells = d.cells; reserves = d.reserves; turn = d.turn; over = false; selDock = null; selCell = null;
        render();
      }
    });

    return { newGame, selectDock, clickCell };
  })();

  /* ============================================================================
     14. 10x10 BLOCK BLAST (10×10 方塊消消樂 - NEW!)
  ============================================================================ */
  const BlockBlast = (() => {
    const ID = 'gblk';
    const SIZE = 10;
    const COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#f43f5e', '#14b8a6', '#fb923c', '#60a5fa'];
    const SHAPES = [
      [[0,0]],
      [[0,0],[0,1]], [[0,0],[1,0]],
      [[0,0],[0,1],[0,2]], [[0,0],[1,0],[2,0]],
      [[0,0],[0,1],[0,2],[0,3]], [[0,0],[1,0],[2,0],[3,0]],
      [[0,0],[0,1],[0,2],[0,3],[0,4]], [[0,0],[1,0],[2,0],[3,0],[4,0]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]],
      [[0,0],[1,0],[1,1]], [[0,1],[1,0],[1,1]], [[0,0],[0,1],[1,0]], [[0,0],[0,1],[1,1]],
      [[0,0],[1,0],[2,0],[2,1]], [[0,1],[1,1],[2,1],[2,0]], [[0,0],[0,1],[0,2],[1,0]], [[0,0],[0,1],[0,2],[1,2]],
      [[0,0],[0,1],[0,2],[1,1]], [[0,1],[1,0],[1,1],[1,2]],
      [[0,0],[0,1],[1,1],[1,2]], [[0,1],[0,2],[1,0],[1,1]],
      [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]]
    ];

    let board = [], tray = [], selIdx = null, score = 0, lines = 0, combo = 0;
    let over = false, milestoneReached = false, counted = false;
    let hoverAnchor = null, draggingIdx = null, clearingSet = new Set();

    function shapeDims(cells) {
      let maxR = 0, maxC = 0;
      cells.forEach(([r, c]) => { if (r > maxR) maxR = r; if (c > maxC) maxC = c; });
      return { h: maxR + 1, w: maxC + 1 };
    }

    function canPlace(shape, r0, c0) {
      for (const [dr, dc] of shape) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE || board[r][c]) return false;
      }
      return true;
    }

    function canFitAnywhere(shape) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (canPlace(shape, r, c)) return true;
        }
      }
      return false;
    }

    function makePiece() {
      const cells = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      return { cells, color, used: false };
    }

    function refillTray() {
      tray = [makePiece(), makePiece(), makePiece()];
      // Fairness check: ensure at least 1 piece fits if the board isn't completely blocked
      if (!tray.some((p) => canFitAnywhere(p.cells))) {
        const smalls = SHAPES.filter((s) => s.length <= 3 && canFitAnywhere(s));
        if (smalls.length) {
          tray[0] = { cells: smalls[Math.floor(Math.random() * smalls.length)], color: COLORS[0], used: false };
        }
      }
      // Auto-select first fitting piece for effortless tapping
      const firstFit = tray.findIndex((p) => !p.used && canFitAnywhere(p.cells));
      selIdx = firstFit !== -1 ? firstFit : null;
    }

    function newGame() {
      TimerManager.clear(ID);
      board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
      score = 0; lines = 0; combo = 0; over = false; milestoneReached = false; counted = false;
      hoverAnchor = null; draggingIdx = null; clearingSet.clear();
      refillTray();
      render();
      NBA.requestSaveProgress();
    }

    function computeAnchor(piece, r, c) {
      const { h, w } = shapeDims(piece.cells);
      let r0 = r - Math.floor((h - 1) / 2);
      let c0 = c - Math.floor((w - 1) / 2);
      r0 = Math.max(0, Math.min(SIZE - h, r0));
      c0 = Math.max(0, Math.min(SIZE - w, c0));
      if (canPlace(piece.cells, r0, c0)) return { r0, c0, ok: true };
      // Try exact cell as top-left fallback
      if (canPlace(piece.cells, r, c)) return { r0: r, c0: c, ok: true };
      return { r0, c0, ok: false };
    }

    function getClearPreview(piece, r0, c0) {
      const temp = board.map((row) => [...row]);
      piece.cells.forEach(([dr, dc]) => { temp[r0 + dr][c0 + dc] = piece.color; });
      const clearRows = new Set(), clearCols = new Set();
      for (let r = 0; r < SIZE; r++) if (temp[r].every(Boolean)) clearRows.add(r);
      for (let c = 0; c < SIZE; c++) if (temp.every((row) => row[c])) clearCols.add(c);
      return { clearRows, clearCols };
    }

    function placePiece(idx, r0, c0) {
      if (over || idx === null || !tray[idx] || tray[idx].used) return false;
      const piece = tray[idx];
      if (!canPlace(piece.cells, r0, c0)) return false;

      if (!counted) { counted = true; NBA.stats.gblk.played++; NBA.saveStats(); }

      piece.cells.forEach(([dr, dc]) => { board[r0 + dr][c0 + dc] = piece.color; });
      piece.used = true;
      score += piece.cells.length * 10;

      const fullRows = [], fullCols = [];
      for (let r = 0; r < SIZE; r++) if (board[r].every(Boolean)) fullRows.push(r);
      for (let c = 0; c < SIZE; c++) if (board.every((row) => row[c])) fullCols.push(c);

      const clearedCount = fullRows.length + fullCols.length;
      if (clearedCount > 0) {
        combo++;
        lines += clearedCount;
        const lineBonus = clearedCount * 100 + (clearedCount > 1 ? clearedCount * 60 : 0) + (combo > 1 ? combo * 40 : 0);
        score += lineBonus;
        clearingSet = new Set();
        fullRows.forEach((r) => { for (let c = 0; c < SIZE; c++) clearingSet.add(`${r},${c}`); });
        fullCols.forEach((c) => { for (let r = 0; r < SIZE; r++) clearingSet.add(`${r},${c}`); });
        NBA.playTone(640 + Math.min(combo, 6) * 60, 0.09, 'triangle');
        if (clearedCount >= 2 || combo >= 2) {
          NBA.showToast(`💥 消除 ${clearedCount} 條線${combo > 1 ? ` · Combo ×${combo}` : ''} (+${lineBonus})`);
        }
        render();
        TimerManager.setTimeout(ID, () => {
          fullRows.forEach((r) => { for (let c = 0; c < SIZE; c++) board[r][c] = null; });
          fullCols.forEach((c) => { for (let r = 0; r < SIZE; r++) board[r][c] = null; });
          clearingSet.clear();
          afterPlacement();
        }, 220);
      } else {
        combo = 0;
        NBA.playTone(500, 0.04);
        afterPlacement();
      }
      return true;
    }

    function afterPlacement() {
      // Live high score & 1,000-pt milestone win tracking
      if (score > NBA.stats.gblk.bestScore) {
        NBA.stats.gblk.bestScore = score;
        NBA.saveStats();
      }
      if (!milestoneReached && score >= 1000) {
        milestoneReached = true;
        NBA.stats.gblk.wins++;
        NBA.saveStats();
        NBA.showToast('🎉 突破 1,000 分達標！可繼續衝擊更高分！');
      }

      if (tray.every((p) => p.used)) {
        refillTray();
      } else {
        const nextFit = tray.findIndex((p) => !p.used && canFitAnywhere(p.cells));
        selIdx = nextFit !== -1 ? nextFit : null;
      }

      hoverAnchor = null;
      const anyFits = tray.some((p) => !p.used && canFitAnywhere(p.cells));
      if (!anyFits) {
        over = true;
        NBA.stats.gblk.totalLines += lines;
        if (score > NBA.stats.gblk.bestScore) NBA.stats.gblk.bestScore = score;
        NBA.saveStats();
        render();
        NBA.requestSaveProgress(true);
        NBA.showVictory('🧱', score >= 1000 ? '方塊消消樂高分達陣！' : '棋盤空間已滿！', `今局消除咗 ${lines} 條線，最高紀錄 ${NBA.stats.gblk.bestScore.toLocaleString()} 分`, [
          [score.toLocaleString(), '本局分數'],
          [NBA.stats.gblk.bestScore.toLocaleString(), '歷史最高分']
        ], newGame, '再挑戰一局');
        return;
      }

      render();
      NBA.requestSaveProgress();
    }

    function selectSlot(idx) {
      if (over || !tray[idx] || tray[idx].used) return;
      selIdx = idx;
      NBA.playTone(480, 0.03);
      render();
    }

    function clickBoardCell(r, c) {
      if (over || selIdx === null || !tray[selIdx] || tray[selIdx].used) return;
      const anc = computeAnchor(tray[selIdx], r, c);
      if (anc.ok) {
        placePiece(selIdx, anc.r0, anc.c0);
      } else {
        NBA.showToast('呢個位置放唔落，揀另一格試下！');
      }
    }

    function renderMiniGrid(piece) {
      const { h, w } = shapeDims(piece.cells);
      const set = new Set(piece.cells.map(([r, c]) => `${r},${c}`));
      let html = `<div class="blk-mini-grid" style="grid-template-columns:repeat(${w}, 14px);">`;
      for (let r = 0; r < h; r++) {
        for (let c = 0; c < w; c++) {
          const filled = set.has(`${r},${c}`);
          html += `<div class="blk-mini-cell" style="${filled ? `background:${piece.color};box-shadow:inset 0 1px 0 rgba(255,255,255,0.3);` : 'opacity:0;'}"></div>`;
        }
      }
      html += `</div>`;
      return html;
    }

    function render() {
      document.getElementById('blk-score').textContent = score.toLocaleString();
      document.getElementById('blk-best').textContent = Math.max(score, NBA.stats.gblk.bestScore).toLocaleString();
      document.getElementById('blk-combo').textContent = combo > 1 ? `🔥 ×${combo}` : `線 ${lines}`;

      const previewSet = new Set();
      let previewOk = false, clearRows = new Set(), clearCols = new Set();
      const activeIdx = draggingIdx !== null ? draggingIdx : selIdx;
      if (hoverAnchor && activeIdx !== null && tray[activeIdx] && !tray[activeIdx].used) {
        const piece = tray[activeIdx];
        previewOk = hoverAnchor.ok;
        piece.cells.forEach(([dr, dc]) => {
          const rr = hoverAnchor.r0 + dr, cc = hoverAnchor.c0 + dc;
          if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE) previewSet.add(`${rr},${cc}`);
        });
        if (previewOk) {
          const cp = getClearPreview(piece, hoverAnchor.r0, hoverAnchor.c0);
          clearRows = cp.clearRows; clearCols = cp.clearCols;
        }
      }

      let html = '';
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const key = `${r},${c}`;
          const col = board[r][c];
          let cls = 'blk-cell';
          let style = '';
          if (col) {
            cls += ' filled';
            style = `background:${col};`;
          }
          if (clearingSet.has(key)) cls += ' clearing';
          if (previewSet.has(key)) {
            cls += previewOk ? ((clearRows.has(r) || clearCols.has(c)) ? ' preview-clear' : ' preview-ok') : ' preview-bad';
          } else if (previewOk && (clearRows.has(r) || clearCols.has(c))) {
            cls += ' preview-clear';
          }
          html += `<div class="${cls}" style="${style}" data-br="${r}" data-bc="${c}"></div>`;
        }
      }
      document.getElementById('blk-board').innerHTML = html;

      document.getElementById('blk-tray').innerHTML = tray.map((p, idx) => {
        const fit = !p.used && canFitAnywhere(p.cells);
        return `<div class="blk-slot ${p.used ? 'used' : ''} ${selIdx === idx ? 'selected' : ''} ${!p.used && !fit ? 'unfit' : ''}" data-slot="${idx}">${renderMiniGrid(p)}</div>`;
      }).join('');
    }

    function bindEvents() {
      const boardEl = document.getElementById('blk-board');
      const trayEl = document.getElementById('blk-tray');
      const ghostEl = document.getElementById('blk-drag-ghost');
      if (!boardEl || boardEl._bound) return;
      boardEl._bound = true;

      // Desktop hover preview + tap-to-place
      boardEl.addEventListener('pointermove', (e) => {
        if (draggingIdx !== null || e.pointerType === 'touch' || selIdx === null || over) return;
        const cell = e.target.closest('.blk-cell');
        if (!cell) return;
        const r = +cell.dataset.br, c = +cell.dataset.bc;
        const anc = computeAnchor(tray[selIdx], r, c);
        if (!hoverAnchor || hoverAnchor.r0 !== anc.r0 || hoverAnchor.c0 !== anc.c0 || hoverAnchor.ok !== anc.ok) {
          hoverAnchor = anc;
          render();
        }
      });
      boardEl.addEventListener('pointerleave', () => {
        if (draggingIdx === null && hoverAnchor) { hoverAnchor = null; render(); }
      });
      boardEl.addEventListener('click', (e) => {
        const cell = e.target.closest('.blk-cell');
        if (!cell) return;
        clickBoardCell(+cell.dataset.br, +cell.dataset.bc);
      });

      // Drag from tray (touch & mouse)
      let dragStartX = 0, dragStartY = 0, didDrag = false;
      trayEl.addEventListener('pointerdown', (e) => {
        if (over) return;
        const slot = e.target.closest('.blk-slot');
        if (!slot) return;
        const idx = +slot.dataset.slot;
        if (!tray[idx] || tray[idx].used) return;
        draggingIdx = idx;
        selIdx = idx;
        didDrag = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        render();
      });

      window.addEventListener('pointermove', (e) => {
        if (draggingIdx === null) return;
        const dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
        if (dist > 10) didDrag = true;
        if (!didDrag) return;

        // Show ghost piece above finger so thumb doesn't block view
        const offsetY = e.pointerType === 'touch' ? -56 : 0;
        ghostEl.innerHTML = renderMiniGrid(tray[draggingIdx]);
        ghostEl.style.display = 'block';
        ghostEl.style.left = e.clientX + 'px';
        ghostEl.style.top = (e.clientY + offsetY) + 'px';

        const targetEl = document.elementFromPoint(e.clientX, e.clientY + offsetY);
        const cell = targetEl && targetEl.closest('.blk-cell');
        if (cell) {
          const anc = computeAnchor(tray[draggingIdx], +cell.dataset.br, +cell.dataset.bc);
          if (!hoverAnchor || hoverAnchor.r0 !== anc.r0 || hoverAnchor.c0 !== anc.c0 || hoverAnchor.ok !== anc.ok) {
            hoverAnchor = anc;
            render();
          }
        } else if (hoverAnchor) {
          hoverAnchor = null;
          render();
        }
      });

      const endDrag = () => {
        if (draggingIdx === null) return;
        const idx = draggingIdx;
        draggingIdx = null;
        ghostEl.style.display = 'none';
        if (didDrag && hoverAnchor && hoverAnchor.ok) {
          placePiece(idx, hoverAnchor.r0, hoverAnchor.c0);
        } else {
          hoverAnchor = null;
          selectSlot(idx);
        }
      };
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '10×10 方塊消消樂',
      shortTitle: '🧱 方塊消消樂',
      cat: 'arcade',
      icon: '🧱',
      iconBg: 'rgba(56,189,248,0.16)',
      iconColor: 'var(--accent-cyan-hi)',
      desc: 'Block Blast 霓虹方塊放置消除，湊滿整行整列連消衝高分',
      isNew: true,
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, bestScore: 0, totalLines: 0 },
      statRows: (s) => [{ name: '🧱 10×10 方塊消消樂', m: [[s.played, '局數'], [s.wins, '破千分次數'], [s.bestScore.toLocaleString(), '最高分數'], [s.totalLines, '累計消線']] }],
      rules: `<ul class="rule-list">
        <li><strong>玩法目標：</strong>每次提供 3 個隨機霓虹方塊，放上 10×10 棋盤並填滿任意<strong>整橫行</strong>或<strong>整直欄</strong>即可消除得分。</li>
        <li><strong>連消與多消加分：</strong>同時消除多行／多欄，或連續回合成功消線（Combo），會獲得大量額外倍率加分！單局突破 <strong>1,000 分</strong>即達成過關，並可無盡衝擊高分紀錄。</li>
        <li><strong>雙模式操控：</strong>可直接<strong>拖曳下方方塊</strong>放上棋盤（會即時預覽可消除嘅行列），亦可以先點選方塊再點棋盤放置。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>分數：<strong id="blk-score" style="color:var(--accent-cyan-hi);">0</strong></span>
          <span>最高：<strong id="blk-best" style="color:var(--accent-amber);">0</strong></span>
          <span id="blk-combo" style="color:var(--accent-emerald);">線 0</span>
          <button class="btn btn-secondary btn-sm" onclick="BlockBlast.newGame()">新局</button>
        </div>
        <div class="blk-board" id="blk-board"></div>
        <div class="blk-tray" id="blk-tray"></div>
        <div class="blk-drag-ghost" id="blk-drag-ghost"></div>
        <p class="helper-tip">可直接拖曳方塊上棋盤，或先揀下方方塊再點棋盤放置</p>`,
      init() { bindEvents(); newGame(); },
      newGame,
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        return (!over && score > 0) ? { board, tray, score, lines, combo, milestoneReached, counted } : null;
      },
      deserialize(d) {
        if (!d) return;
        board = d.board; tray = d.tray; score = d.score; lines = d.lines; combo = d.combo || 0;
        milestoneReached = Boolean(d.milestoneReached); counted = Boolean(d.counted); over = false;
        const firstFit = tray.findIndex((p) => !p.used && canFitAnywhere(p.cells));
        selIdx = firstFit !== -1 ? firstFit : null;
        render();
      }
    });

    return { newGame, selectSlot };
  })();

  /* ============================================================================
     15. REVERSI / OTHELLO (黑白棋 - NEW!)
  ============================================================================ */
  const Reversi = (() => {
    const ID = 'grev';
    const DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    const W8 = [
      [100,-20,10,5,5,10,-20,100],
      [-20,-40,-2,-2,-2,-2,-40,-20],
      [10,-2,4,2,2,4,-2,10],
      [5,-2,2,1,1,2,-2,5],
      [5,-2,2,1,1,2,-2,5],
      [10,-2,4,2,2,4,-2,10],
      [-20,-40,-2,-2,-2,-2,-40,-20],
      [100,-20,10,5,5,10,-20,100]
    ];
    const W6 = [
      [80,-18,8,8,-18,80],
      [-18,-35,-2,-2,-35,-18],
      [8,-2,3,3,-2,8],
      [8,-2,3,3,-2,8],
      [-18,-35,-2,-2,-35,-18],
      [80,-18,8,8,-18,80]
    ];

    let size = 8, board = [], turn = 1, over = false, lastMove = null, flippedKeys = new Set();
    const is2P = () => document.getElementById('rev-ai').value === '2p';

    function getFlips(b, r, c, p) {
      if (b[r][c] !== 0) return [];
      const opp = p === 1 ? 2 : 1, flips = [];
      for (const [dr, dc] of DIRS) {
        const line = [];
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size && b[nr][nc] === opp) {
          line.push([nr, nc]);
          nr += dr; nc += dc;
        }
        if (line.length > 0 && nr >= 0 && nr < size && nc >= 0 && nc < size && b[nr][nc] === p) {
          flips.push(...line);
        }
      }
      return flips;
    }

    function getValidMoves(b, p) {
      const moves = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const fl = getFlips(b, r, c, p);
          if (fl.length > 0) moves.push({ r, c, flips: fl });
        }
      }
      return moves;
    }

    function countDiscs(b) {
      let c1 = 0, c2 = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
        if (b[r][c] === 1) c1++; else if (b[r][c] === 2) c2++;
      }
      return [c1, c2];
    }

    function newGame() {
      TimerManager.clear(ID);
      size = parseInt(document.getElementById('rev-size').value, 10) || 8;
      board = Array.from({ length: size }, () => Array(size).fill(0));
      const m = size / 2;
      board[m - 1][m - 1] = 2; board[m][m] = 2;
      board[m - 1][m] = 1; board[m][m - 1] = 1;
      turn = 1; over = false; lastMove = null; flippedKeys.clear();
      render();
      NBA.requestSaveProgress();
    }

    function clickCell(r, c) {
      if (over || (!is2P() && turn !== 1)) return;
      const flips = getFlips(board, r, c, turn);
      if (!flips.length) return;
      applyMove(r, c, flips, turn);
    }

    function applyMove(r, c, flips, player) {
      board[r][c] = player;
      flippedKeys = new Set();
      flips.forEach(([fr, fc]) => { board[fr][fc] = player; flippedKeys.add(`${fr},${fc}`); });
      lastMove = [r, c];
      NBA.playTone(player === 1 ? 580 : 440, 0.05);

      const next = player === 1 ? 2 : 1;
      const nextMoves = getValidMoves(board, next);
      const curMoves = getValidMoves(board, player);

      if (nextMoves.length === 0 && curMoves.length === 0) {
        over = true;
        render();
        finish();
        return;
      }

      if (nextMoves.length === 0) {
        NBA.showToast(`${next === 1 ? '黑棋' : '白棋'}無合法步，自動 PASS！`);
        turn = player;
      } else {
        turn = next;
      }
      render();
      NBA.requestSaveProgress();
      scheduleAiIfNeeded();
    }

    function scheduleAiIfNeeded() {
      TimerManager.clear(ID);
      if (NBA.activeGame !== ID || over || is2P() || turn !== 2) return;
      TimerManager.setTimeout(ID, aiMove, 380);
    }

    function evalPos(b) {
      const W = size === 8 ? W8 : W6;
      let sc = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (b[r][c] === 2) sc += W[r][c];
          else if (b[r][c] === 1) sc -= W[r][c];
        }
      }
      sc += (getValidMoves(b, 2).length - getValidMoves(b, 1).length) * 6;
      return sc;
    }

    function cloneBoard(b) { return b.map((row) => [...row]); }

    function minimax(b, depth, isMax, alpha, beta) {
      const p = isMax ? 2 : 1;
      const moves = getValidMoves(b, p);
      if (depth === 0) return evalPos(b);
      if (!moves.length) {
        const oppMoves = getValidMoves(b, isMax ? 1 : 2);
        if (!oppMoves.length) {
          const [c1, c2] = countDiscs(b);
          return c2 > c1 ? 9999 : (c2 < c1 ? -9999 : 0);
        }
        return minimax(b, depth - 1, !isMax, alpha, beta);
      }
      if (isMax) {
        let best = -Infinity;
        for (const m of moves) {
          const nb = cloneBoard(b);
          nb[m.r][m.c] = 2;
          m.flips.forEach(([fr, fc]) => { nb[fr][fc] = 2; });
          best = Math.max(best, minimax(nb, depth - 1, false, alpha, beta));
          alpha = Math.max(alpha, best);
          if (beta <= alpha) break;
        }
        return best;
      } else {
        let best = Infinity;
        for (const m of moves) {
          const nb = cloneBoard(b);
          nb[m.r][m.c] = 1;
          m.flips.forEach(([fr, fc]) => { nb[fr][fc] = 1; });
          best = Math.min(best, minimax(nb, depth - 1, true, alpha, beta));
          beta = Math.min(beta, best);
          if (beta <= alpha) break;
        }
        return best;
      }
    }

    function aiMove() {
      if (over || is2P() || turn !== 2 || NBA.activeGame !== ID) return;
      const moves = getValidMoves(board, 2);
      if (!moves.length) { turn = 1; render(); return; }
      const diff = document.getElementById('rev-ai').value;
      let chosen = moves[Math.floor(Math.random() * moves.length)];
      if (diff === 'hard') {
        let bestVal = -Infinity;
        const shuffled = NBA.shuffleArr(moves);
        for (const m of shuffled) {
          const nb = cloneBoard(board);
          nb[m.r][m.c] = 2;
          m.flips.forEach(([fr, fc]) => { nb[fr][fc] = 2; });
          const val = minimax(nb, 2, false, -Infinity, Infinity);
          if (val > bestVal) { bestVal = val; chosen = m; }
        }
      } else {
        // Easy AI prefers flips with some randomness
        moves.sort((a, b) => b.flips.length - a.flips.length);
        chosen = Math.random() < 0.55 ? moves[0] : moves[Math.floor(Math.random() * moves.length)];
      }
      applyMove(chosen.r, chosen.c, chosen.flips, 2);
    }

    function finish() {
      TimerManager.clear(ID);
      NBA.requestSaveProgress(true);
      const [c1, c2] = countDiscs(board);
      if (is2P()) {
        const title = c1 > c2 ? '⚫ 黑棋（1P）勝出！' : (c2 > c1 ? '⚪ 白棋（2P）勝出！' : '🤝 雙方打和！');
        NBA.showVictory('⚫', title, `最終比數：黑 ${c1} vs 白 ${c2}`, [[`${c1} 子`, '黑棋'], [`${c2} 子`, '白棋']], newGame);
        return;
      }
      const youWon = c1 > c2;
      const isDraw = c1 === c2;
      if (!isDraw) NBA.recordResult(ID, youWon, { hardWin: document.getElementById('rev-ai').value === 'hard' });
      if (youWon) {
        NBA.showVictory('⚫', '黑白棋大反轉贏咗！', `精彩制霸角落！最終 ${c1} : ${c2}`, [
          [`${c1} : ${c2}`, '最終比數'],
          [`${NBA.stats.grev.wins} 場`, '黑白棋勝場']
        ], newGame);
      } else {
        NBA.showVictory(isDraw ? '🤝' : '⚪', isDraw ? '旗鼓相當打和！' : 'AI 棋高一著！', `最終比數：黑 ${c1} vs 白 ${c2}`, [
          [`${c1} 子`, '你（黑棋）'],
          [`${c2} 子`, 'AI（白棋）']
        ], newGame, '再戰一局');
      }
    }

    function render() {
      const [c1, c2] = countDiscs(board);
      document.getElementById('rev-p1-cnt').textContent = c1;
      document.getElementById('rev-p2-cnt').textContent = c2;
      document.getElementById('rev-p1-box').classList.toggle('active', !over && turn === 1);
      document.getElementById('rev-p2-box').classList.toggle('active', !over && turn === 2);
      document.getElementById('rev-turn-txt').textContent = over
        ? '完局'
        : (is2P() ? (turn === 1 ? '黑棋行' : '白棋行') : (turn === 1 ? '到你行' : 'AI 思考'));

      const validSet = new Set();
      if (!over && (is2P() || turn === 1)) {
        getValidMoves(board, turn).forEach((m) => validSet.add(`${m.r},${m.c}`));
      }

      const boardEl = document.getElementById('rev-board');
      boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
      let html = '';
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const v = board[r][c];
          const key = `${r},${c}`;
          const isLast = lastMove && lastMove[0] === r && lastMove[1] === c;
          const isValid = validSet.has(key);
          html += `<div class="rev-cell ${isValid ? 'valid' : ''} ${isLast ? 'last-move' : ''}" onclick="Reversi.clickCell(${r},${c})">${v ? `<div class="rev-disc p${v} ${flippedKeys.has(key) ? 'flip' : ''}"></div>` : ''}</div>`;
        }
      }
      boardEl.innerHTML = html;
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '黑白棋',
      shortTitle: '⚫ 黑白棋',
      cat: 'arcade',
      icon: '⚫',
      iconBg: 'rgba(16,185,129,0.16)',
      iconColor: 'var(--accent-emerald)',
      desc: '經典 Othello 夾擊翻轉策略棋，爭奪四角逆轉勝',
      isNew: true,
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, hardWins: 0 },
      statRows: (s) => [{ name: '⚫ 黑白棋', m: [[s.played, '局數'], [s.wins, '勝場'], [NBA.pctStr(s), '勝率'], [s.hardWins, '高手AI勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>基本規則：</strong>黑棋先手，落子必須喺橫、直或斜方向「夾住」至少一粒對手棋子，並將被夾住嘅棋子全部翻轉為己方顏色。</li>
        <li><strong>輔助提示：</strong>棋盤上嘅<strong>藍色圓點</strong>標示所有合法落子位；若一方無棋可落會自動 PASS，雙方都無步時棋子多者勝！</li>
        <li><strong>高手貼士：</strong>四個角落永遠唔會被翻轉，盡量搶佔角落並避開角落旁邊嘅危險格！</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>
            <select id="rev-size" onchange="Reversi.newGame()">
              <option value="6">6×6 快局</option>
              <option value="8" selected>8×8 標準</option>
            </select>
          </span>
          <span>
            <select id="rev-ai" onchange="Reversi.newGame()">
              <option value="easy">普通 AI</option>
              <option value="hard" selected>高手 AI</option>
              <option value="2p">雙人同機</option>
            </select>
          </span>
          <button class="btn btn-secondary btn-sm" onclick="Reversi.newGame()">重開</button>
        </div>
        <div class="rev-scorebar">
          <div class="rev-side active" id="rev-p1-box"><span class="rev-mini-disc black"></span><span>黑 <strong id="rev-p1-cnt">2</strong></span></div>
          <span id="rev-turn-txt" style="font-size:11.5px;color:var(--text-secondary);">到你行</span>
          <div class="rev-side right" id="rev-p2-box"><span>白 <strong id="rev-p2-cnt">2</strong></span><span class="rev-mini-disc white"></span></div>
        </div>
        <div class="rev-board" id="rev-board"></div>
        <p class="helper-tip">點選有藍點提示嘅格子落子夾擊翻轉對手棋子</p>`,
      init() { newGame(); },
      newGame,
      onEnter() { render(); scheduleAiIfNeeded(); },
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        const [c1, c2] = countDiscs(board);
        return (!over && c1 + c2 > 4)
          ? { size, board, turn, lastMove, ai: document.getElementById('rev-ai').value }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('rev-size').value = String(d.size || 8);
        document.getElementById('rev-ai').value = d.ai || 'hard';
        size = d.size || 8; board = d.board; turn = d.turn; lastMove = d.lastMove || null;
        over = false; flippedKeys.clear();
        render();
      }
    });

    return { newGame, clickCell };
  })();

  /* ============================================================================
     16. CONNECT 4 (四子棋 - NEW!)
  ============================================================================ */
  const Connect4 = (() => {
    const ID = 'gc4';
    const ROWS = 6, COLS = 7;
    const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];
    let board = [], turn = 1, over = false, lastDrop = null, winCells = new Set();

    const is2P = () => document.getElementById('c4-ai').value === '2p';

    function getDropRow(b, col) {
      for (let r = ROWS - 1; r >= 0; r--) if (b[r][col] === 0) return r;
      return -1;
    }

    function findWinLine(b, p) {
      const dirs = [[0,1],[1,0],[1,1],[1,-1]];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (b[r][c] !== p) continue;
          for (const [dr, dc] of dirs) {
            const line = [[r, c]];
            for (let k = 1; k < 4; k++) {
              const nr = r + dr * k, nc = c + dc * k;
              if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && b[nr][nc] === p) line.push([nr, nc]);
              else break;
            }
            if (line.length === 4) return line;
          }
        }
      }
      return null;
    }

    function isFull(b) {
      for (let c = 0; c < COLS; c++) if (b[0][c] === 0) return false;
      return true;
    }

    function newGame() {
      TimerManager.clear(ID);
      board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
      turn = 1; over = false; lastDrop = null; winCells.clear();
      render();
      NBA.requestSaveProgress();
    }

    function drop(col) {
      if (over || (!is2P() && turn !== 1)) return;
      const r = getDropRow(board, col);
      if (r === -1) return;
      commitDrop(r, col, turn);
    }

    function commitDrop(r, c, player) {
      board[r][c] = player;
      lastDrop = `${r},${c}`;
      NBA.playTone(player === 1 ? 560 : 420, 0.06);

      const line = findWinLine(board, player);
      if (line) {
        over = true;
        winCells = new Set(line.map(([rr, cc]) => `${rr},${cc}`));
        render();
        finish(player);
        return;
      }
      if (isFull(board)) {
        over = true;
        render();
        finish(0);
        return;
      }

      turn = player === 1 ? 2 : 1;
      render();
      NBA.requestSaveProgress();
      scheduleAiIfNeeded();
    }

    function scheduleAiIfNeeded() {
      TimerManager.clear(ID);
      if (NBA.activeGame !== ID || over || is2P() || turn !== 2) return;
      TimerManager.setTimeout(ID, aiMove, 300);
    }

    function scoreWindow(w, p) {
      const opp = p === 1 ? 2 : 1;
      let cp = 0, co = 0, ce = 0;
      for (const v of w) { if (v === p) cp++; else if (v === opp) co++; else ce++; }
      if (cp === 4) return 10000;
      if (cp === 3 && ce === 1) return 14;
      if (cp === 2 && ce === 2) return 4;
      if (co === 3 && ce === 1) return -18;
      if (co === 2 && ce === 2) return -3;
      return 0;
    }

    function evalBoard(b) {
      let sc = 0;
      // Center column control
      for (let r = 0; r < ROWS; r++) {
        if (b[r][3] === 2) sc += 5;
        else if (b[r][3] === 1) sc -= 5;
      }
      // Horizontal
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS - 3; c++)
          sc += scoreWindow([b[r][c], b[r][c+1], b[r][c+2], b[r][c+3]], 2);
      // Vertical
      for (let c = 0; c < COLS; c++)
        for (let r = 0; r < ROWS - 3; r++)
          sc += scoreWindow([b[r][c], b[r+1][c], b[r+2][c], b[r+3][c]], 2);
      // Diagonals
      for (let r = 0; r < ROWS - 3; r++)
        for (let c = 0; c < COLS - 3; c++) {
          sc += scoreWindow([b[r][c], b[r+1][c+1], b[r+2][c+2], b[r+3][c+3]], 2);
          sc += scoreWindow([b[r+3][c], b[r+2][c+1], b[r+1][c+2], b[r][c+3]], 2);
        }
      return sc;
    }

    function minimax(b, depth, isMax, alpha, beta) {
      if (findWinLine(b, 2)) return 100000 + depth * 100;
      if (findWinLine(b, 1)) return -100000 - depth * 100;
      if (isFull(b) || depth === 0) return evalBoard(b);

      if (isMax) {
        let best = -Infinity;
        for (const c of COL_ORDER) {
          const r = getDropRow(b, c);
          if (r === -1) continue;
          b[r][c] = 2;
          const val = minimax(b, depth - 1, false, alpha, beta);
          b[r][c] = 0;
          if (val > best) best = val;
          if (best > alpha) alpha = best;
          if (alpha >= beta) break;
        }
        return best;
      } else {
        let best = Infinity;
        for (const c of COL_ORDER) {
          const r = getDropRow(b, c);
          if (r === -1) continue;
          b[r][c] = 1;
          const val = minimax(b, depth - 1, true, alpha, beta);
          b[r][c] = 0;
          if (val < best) best = val;
          if (best < beta) beta = best;
          if (alpha >= beta) break;
        }
        return best;
      }
    }

    function aiMove() {
      if (over || is2P() || turn !== 2 || NBA.activeGame !== ID) return;
      const validCols = COL_ORDER.filter((c) => getDropRow(board, c) !== -1);
      if (!validCols.length) return;
      const diff = document.getElementById('c4-ai').value;
      const depth = diff === 'hard' ? 4 : 1;

      let chosen = validCols[0], bestVal = -Infinity;
      const sim = board.map((r) => [...r]);
      for (const c of validCols) {
        const r = getDropRow(sim, c);
        sim[r][c] = 2;
        const val = minimax(sim, depth, false, -Infinity, Infinity) + (diff === 'easy' ? (Math.random() - 0.5) * 40 : 0);
        sim[r][c] = 0;
        if (val > bestVal) { bestVal = val; chosen = c; }
      }
      const dropR = getDropRow(board, chosen);
      commitDrop(dropR, chosen, 2);
    }

    function finish(winner) {
      TimerManager.clear(ID);
      NBA.requestSaveProgress(true);
      if (winner === 0) {
        NBA.showVictory('🤝', '四子棋打和！', '全盤 42 格填滿晒，勢均力敵！', [['和局', '本局結果'], ['再砌過', '下局加油']], newGame);
        return;
      }
      if (is2P()) {
        const title = winner === 1 ? '🔴 紅方（1P）四子連珠！' : '🟡 黃方（2P）四子連珠！';
        NBA.showVictory(winner === 1 ? '🔴' : '🟡', title, '雙人同機對決精彩！', [['雙人模式', '對戰模式'], ['四連勝出', '勝利條件']], newGame);
        return;
      }
      const youWon = winner === 1;
      NBA.recordResult(ID, youWon, { hardWin: document.getElementById('c4-ai').value === 'hard' });
      if (youWon) {
        NBA.showVictory('🔴', '四子連珠贏咗 AI！', '攻守兼備，成功連成四子！', [
          [`${NBA.stats.gc4.wins} 場`, '四子棋勝場'],
          [`${NBA.stats.gc4.streak} 連勝`, '目前連勝']
        ], newGame);
      } else {
        NBA.showToast('🟡 AI 連成四子啦！撳「重玩」再挑戰');
        NBA.playTone(220, 0.25, 'sawtooth');
      }
    }

    function render() {
      const turnEl = document.getElementById('c4-turn');
      if (turnEl) {
        turnEl.textContent = over
          ? '本局結束'
          : (is2P() ? (turn === 1 ? '🔴 紅方（1P）' : '🟡 黃方（2P）') : (turn === 1 ? '🔴 到你落子' : '🟡 AI 思考中...'));
        turnEl.style.color = turn === 1 ? 'var(--accent-rose)' : 'var(--accent-amber)';
      }

      document.getElementById('c4-arrows').innerHTML = Array.from({ length: COLS }, (_, c) => {
        const full = getDropRow(board, c) === -1;
        return `<button class="c4-col-btn" ${over || full || (!is2P() && turn !== 1) ? 'disabled' : ''} onclick="Connect4.drop(${c})">▼</button>`;
      }).join('');

      let html = '';
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = board[r][c];
          const key = `${r},${c}`;
          const isNew = lastDrop === key;
          const isWin = winCells.has(key);
          html += `<div class="c4-slot" onclick="Connect4.drop(${c})">${v ? `<div class="c4-disc p${v} ${isNew ? 'drop' : ''} ${isWin ? 'win' : ''}"></div>` : ''}</div>`;
        }
      }
      document.getElementById('c4-grid').innerHTML = html;
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '四子棋',
      shortTitle: '🔴 四子棋',
      cat: 'arcade',
      icon: '🔴',
      iconBg: 'rgba(244,63,94,0.16)',
      iconColor: 'var(--accent-rose)',
      desc: '經典 7×6 霓虹立體四子棋，率先連成四子即勝',
      isNew: true,
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, hardWins: 0 },
      statRows: (s) => [{ name: '🔴 四子棋', m: [[s.played, '局數'], [s.wins, '勝場'], [NBA.pctStr(s), '勝率'], [s.hardWins, '高手AI勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>輪流喺 7 條直欄投下圓片，率先將己方 4 枚圓片喺<strong>橫、直或斜線</strong>連成一線即勝！</li>
        <li><strong>AI 與雙人模式：</strong>提供普通 AI、高手 AI（深度搜尋識防守同設雙重陷阱）及雙人同機對戰；桌機亦支援按鍵盤數字 <code>1–7</code> 快速落子。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>對手：
            <select id="c4-ai" onchange="Connect4.newGame()">
              <option value="easy">普通 AI</option>
              <option value="hard" selected>高手 AI</option>
              <option value="2p">雙人同機</option>
            </select>
          </span>
          <span id="c4-turn" style="color:var(--accent-rose);">🔴 到你落子</span>
          <button class="btn btn-secondary btn-sm" onclick="Connect4.newGame()">重玩</button>
        </div>
        <div class="c4-board-wrap">
          <div class="c4-col-arrows" id="c4-arrows"></div>
          <div class="c4-grid" id="c4-grid"></div>
        </div>
        <p class="helper-tip">點擊任意直欄落子（桌機可用數字鍵 1–7）</p>`,
      init() { newGame(); },
      newGame,
      onEnter() { render(); scheduleAiIfNeeded(); },
      onLeave() { TimerManager.clear(ID); },
      onKeyDown(e) {
        if (e.key >= '1' && e.key <= '7') { e.preventDefault(); drop(Number(e.key) - 1); }
      },
      serialize() {
        return (!over && board.some((r) => r.some((v) => v !== 0)))
          ? { board, turn, ai: document.getElementById('c4-ai').value }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('c4-ai').value = d.ai || 'hard';
        board = d.board; turn = d.turn; over = false; lastDrop = null; winCells.clear();
        render();
      }
    });

    return { newGame, drop };
  })();

  global.Gobblet = Gobblet;
  global.BlockBlast = BlockBlast;
  global.Reversi = Reversi;
  global.Connect4 = Connect4;
})(window);
