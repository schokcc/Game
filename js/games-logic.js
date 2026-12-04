/* ==================== LOGIC & PUZZLE GAMES (6 GAMES) ==================== */
(function (global) {
  'use strict';
  const NBA = global.NBA;
  const { TimerManager, DailyTracker } = NBA;

  /* ============================================================================
     7. MINESWEEPER (經典踩地雷)
  ============================================================================ */
  const Minesweeper = (() => {
    const ID = 'gmine';
    let size = 8, total = 10, grid = [], firstClick = true, over = false, flagMode = false;
    let pressTimer = null, longPressed = false, lastTouchTime = 0;

    function newGame() {
      const val = document.getElementById('mine-diff').value || '8,10';
      const [sz, cnt] = val.split(',').map(Number);
      size = sz; total = cnt; firstClick = true; over = false;
      grid = Array.from({ length: sz }, () =>
        Array.from({ length: sz }, () => ({ mine: false, open: false, flag: false, count: 0, boom: false }))
      );
      render();
      NBA.requestSaveProgress();
    }

    function toggleMode() {
      flagMode = !flagMode;
      const btn = document.getElementById('mine-mode-btn');
      btn.textContent = flagMode ? '🚩 目前模式：插旗' : '⛏️ 目前模式：掘地';
      btn.style.background = flagMode ? 'var(--accent-amber)' : 'var(--accent-cyan)';
    }

    function placeMines(safeR, safeC) {
      let placed = 0;
      while (placed < total) {
        const r = Math.floor(Math.random() * size);
        const c = Math.floor(Math.random() * size);
        if (!grid[r][c].mine && (Math.abs(r - safeR) > 1 || Math.abs(c - safeC) > 1)) {
          grid[r][c].mine = true;
          placed++;
        }
      }
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          let cnt = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr >= 0 && nr < size && nc >= 0 && nc < size && grid[nr][nc].mine) cnt++;
            }
          }
          grid[r][c].count = cnt;
        }
      }
    }

    function toggleFlag(r, c) {
      if (over || grid[r][c].open) return;
      grid[r][c].flag = !grid[r][c].flag;
      NBA.playTone(460, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function onTouchStart(r, c) {
      lastTouchTime = Date.now();
      longPressed = false;
      window.clearTimeout(pressTimer);
      pressTimer = window.setTimeout(() => {
        longPressed = true;
        toggleFlag(r, c);
      }, 320);
    }

    function onTouchCancel() {
      window.clearTimeout(pressTimer);
    }

    function onContextMenu(e, r, c) {
      e.preventDefault();
      // Prevent Android double-toggle right after touchstart long-press
      if (Date.now() - lastTouchTime < 700) return;
      toggleFlag(r, c);
    }

    function openCell(r, c) {
      // Suppress synthetic click immediately following a long-press flag toggle!
      if (longPressed) { longPressed = false; return; }
      if (over) return;
      const cell = grid[r][c];
      if (flagMode && !cell.open) { toggleFlag(r, c); return; }
      if (cell.flag) return;
      if (firstClick) { firstClick = false; placeMines(r, c); }

      let openedAny = false;
      if (cell.open && cell.count > 0) {
        let flags = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && grid[nr][nc].flag) flags++;
          }
        }
        if (flags === cell.count) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr >= 0 && nr < size && nc >= 0 && nc < size && !grid[nr][nc].open && !grid[nr][nc].flag) {
                if (revealFlood(nr, nc)) openedAny = true;
              }
            }
          }
        } else {
          return;
        }
      } else if (!cell.open) {
        openedAny = revealFlood(r, c);
      }

      // FIX: Play tone ONCE per click instead of inside recursive flood-fill!
      if (openedAny && !over) NBA.playTone(580, 0.04);
      render();
      checkWin();
      NBA.requestSaveProgress(over);
    }

    function revealFlood(r, c) {
      if (r < 0 || r >= size || c < 0 || c >= size) return false;
      const cell = grid[r][c];
      if (cell.open || cell.flag) return false;
      cell.open = true;
      if (cell.mine) {
        over = true;
        cell.boom = true;
        grid.forEach((row) => row.forEach((x) => { if (x.mine) x.open = true; }));
        NBA.recordResult(ID, false);
        NBA.playTone(180, 0.25, 'sawtooth', 30);
        NBA.showToast('💥 踩中地雷啦！撳「重開」再挑戰');
        return false;
      }
      if (cell.count === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr !== 0 || dc !== 0) revealFlood(r + dr, c + dc);
          }
        }
      }
      return true;
    }

    function checkWin() {
      if (over) return;
      let unopenSafe = 0;
      grid.forEach((row) => row.forEach((c) => { if (!c.mine && !c.open) unopenSafe++; }));
      if (unopenSafe === 0) {
        over = true;
        grid.forEach((row) => row.forEach((c) => { if (c.mine) c.flag = true; }));
        render();
        NBA.recordResult(ID, true, { medMine: size >= 10 });
        NBA.showVictory('💣', '掃雷任務完成！', '成功避開所有地雷！', [
          [`${total} 粒`, '成功拆彈'],
          [`${NBA.stats.gmine.wins} 局`, '掃雷過關數']
        ], newGame);
      }
    }

    function render() {
      let flags = 0;
      grid.forEach((row) => row.forEach((c) => { if (c.flag) flags++; }));
      document.getElementById('mine-left').textContent = total - flags;
      const gridEl = document.getElementById('mine-grid');
      gridEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
      const fontSize = size >= 12 ? '11.5px' : (size >= 10 ? '13px' : '15px');
      let html = '';
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const cell = grid[r][c];
          let cls = 'mine-cell', txt = '';
          if (cell.open) {
            cls += cell.boom ? ' boom' : ' open';
            if (cell.mine) txt = '💣';
            else if (cell.count > 0) { txt = cell.count; cls += ` m-c${Math.min(cell.count, 8)}`; }
          } else if (cell.flag) {
            txt = '🚩';
          }
          html += `<div class="${cls}" style="font-size:${fontSize}" oncontextmenu="Minesweeper.onContextMenu(event,${r},${c})" onclick="Minesweeper.openCell(${r},${c})" ontouchstart="Minesweeper.onTouchStart(${r},${c})" ontouchend="Minesweeper.onTouchCancel()" ontouchmove="Minesweeper.onTouchCancel()">${txt}</div>`;
        }
      }
      gridEl.innerHTML = html;
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '經典踩地雷',
      shortTitle: '💣 踩地雷',
      cat: 'logic',
      icon: '💣',
      iconBg: 'rgba(239,68,68,0.16)',
      iconColor: '#ef4444',
      desc: '依周圍數字線索推理，標記並避開所有地雷',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, medWins: 0 },
      statRows: (s) => [{ name: '💣 經典踩地雷', m: [[s.played, '局數'], [s.wins, '拆彈成功'], [NBA.pctStr(s), '勝率'], [s.maxStreak, '最長連勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>喺唔引爆任何地雷嘅前提下，打開棋盤所有安全格（第一步保證安全且展開空白區）。</li>
        <li><strong>數字線索：</strong>打開安全格後顯示嘅數字，代表周圍 8 格藏有幾多粒地雷。</li>
        <li><strong>快捷操作：</strong>支援切換「⛏️ 掘地 / 🚩 插旗」模式、右鍵或<strong>長按 0.3 秒插旗（唔會誤掘）</strong>；點擊已打開嘅數字格，當周圍旗數符合時會自動展開其餘安全格。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>難度：
            <select id="mine-diff" onchange="Minesweeper.newGame()">
              <option value="8,10" selected>初級 8×8 (10雷)</option>
              <option value="10,16">中級 10×10 (16雷)</option>
              <option value="12,24">高級 12×12 (24雷)</option>
            </select>
          </span>
          <span>剩餘雷：<strong id="mine-left" style="color:var(--accent-rose);">10</strong></span>
          <button class="btn btn-secondary btn-sm" onclick="Minesweeper.newGame()">重開</button>
        </div>
        <div class="mine-grid" id="mine-grid"></div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <button class="btn btn-primary" id="mine-mode-btn" onclick="Minesweeper.toggleMode()">⛏️ 目前模式：掘地</button>
          <div style="display:flex; align-items:center; justify-content:center; font-size:11.5px; color:var(--text-secondary); background:var(--bg-card); border-radius:11px; border:1px solid var(--border-color); padding:0 8px; text-align:center;">
            長按格仔／右鍵可直接插旗
          </div>
        </div>`,
      init() { newGame(); },
      newGame,
      serialize() {
        return (!over && !firstClick) ? { size, total, grid, diff: document.getElementById('mine-diff').value } : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('mine-diff').value = d.diff || '8,10';
        size = d.size; total = d.total; grid = d.grid; firstClick = false; over = false;
        render();
      }
    });

    return { newGame, toggleMode, openCell, onTouchStart, onTouchCancel, onContextMenu };
  })();

  /* ============================================================================
     8. MASTERMIND (四位密碼破譯)
  ============================================================================ */
  const Mastermind = (() => {
    const ID = 'gmm';
    let secret = [], guesses = [], current = [], maxTurns = 12, baseMax = 12;
    let over = false, awaitingContinue = false, usedAdd3 = false, hintUsed = false;
    let noteStatus = {}, noteMode = false, isDailyMode = false;
    let cachedCandidates = null; // FIX: Cache remaining candidates so typing is instant!

    function score(guess, sec) {
      let g = 0, y = 0;
      const secUsed = [false, false, false, false], gusUsed = [false, false, false, false];
      for (let i = 0; i < 4; i++) {
        if (guess[i] === sec[i]) { g++; secUsed[i] = true; gusUsed[i] = true; }
      }
      for (let i = 0; i < 4; i++) {
        if (gusUsed[i]) continue;
        for (let j = 0; j < 4; j++) {
          if (!secUsed[j] && guess[i] === sec[j]) { y++; secUsed[j] = true; break; }
        }
      }
      return { g, y, r: 4 - g - y };
    }

    function recomputeCandidates() {
      if (guesses.length === 0) { cachedCandidates = null; return; }
      const list = [];
      for (let n = 0; n < 10000; n++) {
        const cand = [Math.floor(n / 1000), Math.floor((n % 1000) / 100), Math.floor((n % 100) / 10), n % 10];
        let ok = true;
        for (const item of guesses) {
          const sc = score(item.digits, cand);
          if (sc.g !== item.counts.g || sc.y !== item.counts.y) { ok = false; break; }
        }
        if (ok) list.push(cand);
      }
      cachedCandidates = list;
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      const rng = isDailyMode ? NBA.getDailyRng('gmm') : Math.random;
      secret = Array.from({ length: 4 }, () => Math.floor(rng() * 10));
      baseMax = parseInt(document.getElementById('gmm-diff').value, 10) || 12;
      maxTurns = baseMax;
      guesses = []; current = []; over = false; awaitingContinue = false;
      usedAdd3 = false; hintUsed = false; noteStatus = {}; cachedCandidates = null;
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日密碼破譯挑戰！');
      }
    }

    function addThreeTurns() {
      if (usedAdd3) return NBA.showToast('每局只可以加 3 步一次！');
      if (over) return NBA.showToast('本局已經結束！');
      usedAdd3 = true;
      maxTurns += 3;
      awaitingContinue = false;
      NBA.playTone(620, 0.06);
      NBA.showToast('已增加 3 次猜測機會，繼續推理！');
      render();
      NBA.requestSaveProgress();
    }

    function giveUp() {
      if (over) return;
      over = true;
      awaitingContinue = false;
      if (!(isDailyMode && DailyTracker.isDone(ID))) {
        NBA.recordResult(ID, false);
      }
      render();
      NBA.requestSaveProgress(true);
      NBA.showToast(`本局結束！正確密碼係：${secret.join('')}`);
      NBA.playTone(200, 0.25, 'sawtooth');
    }

    function logicHint() {
      if (over || awaitingContinue) return;
      if (guesses.length === 0) {
        return NBA.showToast('💡 推論：先試一組 4 個唔同數字（如 1234）最快收窄範圍');
      }
      if (!cachedCandidates) recomputeCandidates();
      const rem = cachedCandidates;
      if (!rem || rem.length === 0) return;
      if (rem.length === 1) {
        return NBA.showToast(`💡 推論：線索已鎖定唯一密碼為 ${rem[0].join('')}！`);
      }
      for (let d = 0; d <= 9; d++) {
        if (!rem.some((c) => c.includes(d)) && noteStatus[d] !== 'elim') {
          noteStatus[d] = 'elim';
          hintUsed = true;
          NBA.playTone(580, 0.05);
          renderKeypad();
          NBA.requestSaveProgress();
          return NBA.showToast(`💡 推論：數字 ${d} 喺剩餘 ${rem.length} 組密碼中都唔存在（已標紅✕）`);
        }
      }
      for (let pos = 0; pos < 4; pos++) {
        const firstVal = rem[0][pos];
        if (rem.every((c) => c[pos] === firstVal)) {
          hintUsed = true;
          NBA.playTone(580, 0.05);
          NBA.requestSaveProgress();
          return NBA.showToast(`💡 推論：剩餘 ${rem.length} 組密碼嘅第 ${pos + 1} 位必定係 ${firstVal}`);
        }
      }
      for (let d = 0; d <= 9; d++) {
        if (rem.every((c) => c.includes(d))) {
          if (noteStatus[d] !== 'lock') { noteStatus[d] = 'lock'; renderKeypad(); }
          hintUsed = true;
          NBA.playTone(580, 0.05);
          NBA.requestSaveProgress();
          return NBA.showToast(`💡 推論：剩餘 ${rem.length} 組密碼全部包含數字 ${d}（已標綠✓）`);
        }
      }
      const sample = rem[Math.floor(Math.random() * rem.length)];
      hintUsed = true;
      NBA.requestSaveProgress();
      NBA.showToast(`💡 推論：目前尚餘 ${rem.length} 組，其中一組可能係 ${sample.join('')}`);
    }

    function toggleNoteMode() {
      noteMode = !noteMode;
      const btn = document.getElementById('gmm-note-toggle');
      btn.textContent = noteMode ? '✏️ 記號筆：開' : '✏️ 記號筆：關';
      btn.style.borderColor = noteMode ? 'var(--accent-cyan)' : 'var(--border-color)';
      document.getElementById('gmm-note-label').textContent = noteMode
        ? '撳數字輪流：紅✕排除 → 黃?懷疑 → 綠✓鎖定 → 正常'
        : '記號筆：紅✕排除 · 黃?懷疑 · 綠✓鎖定';
    }

    function pressKey(d) {
      if (over || awaitingContinue) return;
      if (noteMode) {
        const order = ['none', 'elim', 'maybe', 'lock'];
        noteStatus[d] = order[(order.indexOf(noteStatus[d] || 'none') + 1) % order.length];
        NBA.playTone(480, 0.04);
        renderKeypad();
        NBA.requestSaveProgress();
        return;
      }
      if (current.length < 4) {
        current.push(d);
        NBA.playTone(540, 0.04);
        renderBoard();
      }
    }

    function backspace() {
      if (over || awaitingContinue || current.length === 0) return;
      current.pop();
      NBA.playTone(380, 0.04);
      renderBoard();
    }

    function submit() {
      if (over || awaitingContinue) return;
      if (current.length < 4) return NBA.showToast('要入滿 4 個數字先得喎');
      const guess = [...current];
      const res = ['red', 'red', 'red', 'red'], secUsed = [false, false, false, false], gusUsed = [false, false, false, false];
      for (let i = 0; i < 4; i++) {
        if (guess[i] === secret[i]) { res[i] = 'green'; secUsed[i] = true; gusUsed[i] = true; }
      }
      for (let i = 0; i < 4; i++) {
        if (gusUsed[i]) continue;
        for (let j = 0; j < 4; j++) {
          if (!secUsed[j] && guess[i] === secret[j]) { res[i] = 'yellow'; secUsed[j] = true; break; }
        }
      }
      const counts = score(guess, secret);
      const pegs = [...Array(counts.g).fill('green'), ...Array(counts.y).fill('yellow'), ...Array(counts.r).fill('red')];
      guesses.push({ digits: guess, exactColors: res, counts, pegs });
      current = [];
      recomputeCandidates();
      NBA.playTone(620, 0.06);

      if (counts.g === 4) {
        over = true;
        render();
        NBA.requestSaveProgress(true);
        const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
        if (!alreadyDaily) {
          if (isDailyMode) DailyTracker.markDone(ID);
          const isPure = document.getElementById('gmm-mode').value === 'pure';
          if (isPure) NBA.stats.gmm.pureWins++;
          if (baseMax === 12) NBA.stats.gmm.easyWins++;
          else if (baseMax === 9) NBA.stats.gmm.normWins++;
          else if (baseMax === 6) {
            NBA.stats.gmm.hellWins++;
            if (!usedAdd3 && !hintUsed) NBA.stats.gmm.noAdd3HellWin = true;
          }
          NBA.recordResult(ID, true, { steps: guesses.length });
        }
        NBA.showVictory('🔐', '密碼破解成功！', `正確密碼係：${secret.join('')}` + (isDailyMode && !alreadyDaily ? ' · ✅ 今日挑戰完成！' : ''), [
          [`${guesses.length} 步`, '今鋪用咗'],
          [`${NBA.stats.gmm.wins} 次`, '累計破譯']
        ], () => newGame(false));
        return;
      }

      if (guesses.length === 4 && new Set(secret).size < 4) {
        TimerManager.setTimeout(ID, () => NBA.showToast('💡 提示：今局密碼入面包含重複數字！'), 240);
      }

      // FIX: If out of turns and hasn't used +3 yet, DO NOT reveal secret or record loss yet!
      if (guesses.length >= maxTurns) {
        if (!usedAdd3) {
          awaitingContinue = true;
          render();
          NBA.requestSaveProgress();
          NBA.showToast('步數用晒啦！可撳「➕ 多 3 步」續命，或「🏳️ 放棄睇答案」');
          NBA.playTone(260, 0.16, 'triangle');
          return;
        }
        over = true;
        if (!(isDailyMode && DailyTracker.isDone(ID))) {
          NBA.recordResult(ID, false);
        }
        render();
        NBA.requestSaveProgress(true);
        NBA.showToast(`機會用晒啦！正確密碼係：${secret.join('')}`);
        NBA.playTone(200, 0.25, 'sawtooth');
        return;
      }

      render();
      NBA.requestSaveProgress();
    }

    function renderBoard() {
      const showPos = document.getElementById('gmm-mode').value === 'pos';
      let html = '';
      for (let r = 0; r < maxTurns; r++) {
        html += `<div class="mm-row"><div class="mm-idx">#${r + 1}</div>`;
        if (r < guesses.length) {
          const g = guesses[r];
          for (let c = 0; c < 4; c++) {
            const st = showPos ? `background:var(--status-${g.exactColors[c]});border-color:var(--status-${g.exactColors[c]});color:${g.exactColors[c] === 'yellow' ? '#0f172a' : '#fff'};` : '';
            html += `<div class="mm-cell submitted" style="${st}">${g.digits[c]}</div>`;
          }
          html += `<div class="mm-pegs">` + g.pegs.map((p) => `<div class="mm-peg ${p}"></div>`).join('') + `</div>`;
        } else if (r === guesses.length && !over && !awaitingContinue) {
          for (let c = 0; c < 4; c++) {
            const val = current[c] !== undefined ? current[c] : '';
            html += `<div class="mm-cell ${val !== '' ? 'active-input' : ''}">${val}</div>`;
          }
          html += `<div class="mm-pegs"><div class="mm-peg"></div><div class="mm-peg"></div><div class="mm-peg"></div><div class="mm-peg"></div></div>`;
        } else {
          for (let c = 0; c < 4; c++) html += `<div class="mm-cell"></div>`;
          html += `<div class="mm-pegs"><div class="mm-peg"></div><div class="mm-peg"></div><div class="mm-peg"></div><div class="mm-peg"></div></div>`;
        }
        html += `</div>`;
      }
      const boardEl = document.getElementById('gmm-board');
      boardEl.innerHTML = html;
      boardEl.scrollTop = boardEl.scrollHeight;
      document.getElementById('gmm-left').textContent = Math.max(0, maxTurns - guesses.length);

      const candEl = document.getElementById('gmm-candidates');
      if (candEl) {
        candEl.textContent = guesses.length === 0 ? '10,000' : (cachedCandidates ? cachedCandidates.length.toLocaleString() : '0');
      }
      const addBtn = document.getElementById('gmm-add3-btn');
      if (addBtn) addBtn.disabled = usedAdd3 || over;
      const giveUpBtn = document.getElementById('gmm-giveup-btn');
      if (giveUpBtn) giveUpBtn.style.display = awaitingContinue ? 'inline-flex' : 'none';
    }

    function renderKeypad() {
      let html = '';
      for (let d = 0; d <= 9; d++) {
        const note = noteStatus[d] && noteStatus[d] !== 'none' ? `note-${noteStatus[d]}` : '';
        html += `<button class="mm-key ${note}" onclick="Mastermind.pressKey(${d})">${d}</button>`;
      }
      html += `<button class="mm-key" onclick="Mastermind.backspace()">⌫</button>`;
      html += `<button class="mm-key" style="background:var(--accent-cyan);color:#fff;border-color:var(--accent-cyan);" onclick="Mastermind.submit()">確定</button>`;
      document.getElementById('gmm-keypad').innerHTML = html;
    }

    function render() { renderBoard(); renderKeypad(); }

    NBA.GameRegistry.register({
      id: ID,
      title: '四位密碼破譯',
      shortTitle: '🔐 密碼破譯',
      cat: 'logic',
      icon: '🔐',
      iconBg: 'rgba(14,165,233,0.16)',
      iconColor: 'var(--accent-cyan-hi)',
      desc: '經典 Mastermind 珠璣妙算，邏輯推演密碼',
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, totalSteps: 0, bestSteps: null, pureWins: 0, easyWins: 0, normWins: 0, hellWins: 0, noAdd3HellWin: false },
      statRows: (s) => [
        { name: '🔐 密碼破譯（總覽）', m: [[s.played, '局數'], [s.wins, '破譯成功'], [NBA.avgStr(s.totalSteps, s.wins, '步'), '平均步數'], [s.bestSteps !== null ? s.bestSteps + '步' : '--', '最快破譯']] },
        { name: '🔐 密碼破譯（檔位）', m: [[s.easyWins, '輕鬆勝'], [s.normWins, '標準勝'], [s.hellWins, '地獄勝'], [s.pureWins, '純推理勝']] }
      ],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>破譯一組 4 位數字密碼（0–9，<strong>允許重複數字</strong>）。提供<strong>輕鬆（12 次）／標準（9 次）／地獄（6 次）</strong>三檔難度。</li>
        <li><strong>燈號與模式：</strong><br>
          🟢 <strong>綠燈</strong>：數字與位置皆正確 · 🟡 <strong>黃燈</strong>：數字存在但位置錯 · 🔴 <strong>紅燈</strong>：不存在或多出。<br>
          「純推理」模式右側只顯示燈號數量（不對位）；「標位置」模式會直接為每個格子上色。</li>
        <li><strong>輔助工具：</strong>即時顯示剩餘符合線索嘅候選密碼數、提供「💡 邏輯提示」、每局可續命「➕ 多 3 步」一次，並可用「✏️ 記號筆」標記數字鍵盤（桌機亦支援直接鍵盤輸入）。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>仲有：<strong id="gmm-left" style="color:var(--accent-cyan-hi);">12</strong> 次</span>
          <span>
            <select id="gmm-diff" onchange="Mastermind.newGame(false)">
              <option value="12" selected>輕鬆 (12次)</option>
              <option value="9">標準 (9次)</option>
              <option value="6">地獄 (6次)</option>
            </select>
          </span>
          <span>
            <select id="gmm-mode" onchange="Mastermind.renderBoard()">
              <option value="pure" selected>純推理</option>
              <option value="pos">標位置</option>
            </select>
          </span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gmm-daily-btn" onclick="Mastermind.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Mastermind.newGame(false)">新局</button>
          </div>
        </div>
        <div class="mm-meta-bar">
          <span>仍符合線索嘅密碼剩餘 <strong id="gmm-candidates">10,000</strong> 組</span>
          <span style="color:var(--text-muted);">可重複數字</span>
        </div>
        <div class="mm-board" id="gmm-board"></div>
        <div class="mm-bottom-dock">
          <div class="mm-actions-row">
            <button class="btn btn-secondary btn-sm" onclick="Mastermind.logicHint()">💡 邏輯提示</button>
            <button class="btn btn-amber btn-sm" id="gmm-add3-btn" onclick="Mastermind.addThreeTurns()">➕ 多 3 步</button>
          </div>
          <button class="btn btn-danger btn-sm" id="gmm-giveup-btn" style="display:none; width:100%; margin-bottom:7px;" onclick="Mastermind.giveUp()">🏳️ 放棄並查看正確密碼</button>
          <div class="mm-tools">
            <span id="gmm-note-label">記號筆：紅✕排除 · 黃?懷疑 · 綠✓鎖定</span>
            <button class="btn btn-secondary btn-sm" id="gmm-note-toggle" onclick="Mastermind.toggleNoteMode()">✏️ 記號筆：關</button>
          </div>
          <div class="mm-keypad" id="gmm-keypad"></div>
        </div>`,
      init() { newGame(false); },
      newGame,
      onLeave() { TimerManager.clear(ID); },
      onKeyDown(e) {
        if (e.key >= '0' && e.key <= '9') { e.preventDefault(); pressKey(Number(e.key)); }
        else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
        else if (e.key === 'Enter') { e.preventDefault(); submit(); }
      },
      serialize() {
        return (!over && guesses.length > 0)
          ? {
              secret, guesses, maxTurns, baseMax, usedAdd3, hintUsed, awaitingContinue,
              noteStatus, isDailyMode,
              diff: document.getElementById('gmm-diff').value,
              mode: document.getElementById('gmm-mode').value
            }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('gmm-diff').value = d.diff || '12';
        document.getElementById('gmm-mode').value = d.mode || 'pure';
        secret = d.secret; guesses = d.guesses; maxTurns = d.maxTurns; baseMax = d.baseMax;
        usedAdd3 = d.usedAdd3; hintUsed = d.hintUsed; awaitingContinue = Boolean(d.awaitingContinue);
        noteStatus = d.noteStatus || {}; isDailyMode = Boolean(d.isDailyMode);
        current = []; over = false;
        recomputeCandidates();
        render();
      }
    });

    return { newGame, addThreeTurns, giveUp, logicHint, toggleNoteMode, pressKey, backspace, submit, renderBoard };
  })();

  /* ============================================================================
     9. 6x6 SUDOKU (迷你 6×6 數獨 - WITH UNIQUE SOLUTION VERIFICATION!)
  ============================================================================ */
  const Sudoku6 = (() => {
    const ID = 'gsdk';
    let sol = [], board = [], given = [], notes = [], sel = null;
    let noteMode = false, checkConflict = true, counted = false, over = false, isDailyMode = false;
    let undoStack = [];

    function pushUndo() {
      undoStack.push(JSON.stringify({ board, notes: notes.map((r) => r.map((s) => [...s])) }));
      if (undoStack.length > 35) undoStack.shift();
    }

    function undo() {
      if (over) return NBA.showToast('本局已經完成，撳「新局」再玩！');
      if (!undoStack.length) return NBA.showToast('無得再返轉頭啦');
      const prev = JSON.parse(undoStack.pop());
      board = prev.board;
      notes = prev.notes.map((r) => r.map((arr) => new Set(arr)));
      NBA.playTone(360, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function generateSolved(rng = Math.random) {
      const base = [
        [1,2,3,4,5,6],[4,5,6,1,2,3],
        [2,3,1,5,6,4],[5,6,4,2,3,1],
        [3,1,2,6,4,5],[6,4,5,3,1,2]
      ];
      const map = NBA.shuffleArr([1, 2, 3, 4, 5, 6], rng);
      let grid = base.map((r) => r.map((v) => map[v - 1]));
      let bands = [[0, 1], [2, 3], [4, 5]];
      bands.forEach(([r1, r2]) => { if (rng() > 0.5) [grid[r1], grid[r2]] = [grid[r2], grid[r1]]; });
      bands = NBA.shuffleArr(bands, rng);
      grid = bands.flat().map((r) => grid[r]);
      const s1 = NBA.shuffleArr([0, 1, 2], rng), s2 = NBA.shuffleArr([3, 4, 5], rng);
      const colOrder = rng() > 0.5 ? [...s1, ...s2] : [...s2, ...s1];
      return grid.map((r) => colOrder.map((c) => r[c]));
    }

    // Fast backtracking counter to guarantee UNIQUE solution (stops at limit = 2)
    function countSolutions(grid, limit = 2) {
      let bestR = -1, bestC = -1, bestMask = 0, bestCnt = 10;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (grid[r][c] !== 0) continue;
          let used = 0;
          for (let i = 0; i < 6; i++) {
            if (grid[r][i]) used |= (1 << grid[r][i]);
            if (grid[i][c]) used |= (1 << grid[i][c]);
          }
          const br = (r >> 1) * 2, bc = Math.floor(c / 3) * 3;
          for (let i = br; i < br + 2; i++) {
            for (let j = bc; j < bc + 3; j++) {
              if (grid[i][j]) used |= (1 << grid[i][j]);
            }
          }
          let avail = 0, cnt = 0;
          for (let v = 1; v <= 6; v++) {
            if (!(used & (1 << v))) { avail |= (1 << v); cnt++; }
          }
          if (cnt === 0) return 0;
          if (cnt < bestCnt) { bestCnt = cnt; bestR = r; bestC = c; bestMask = avail; }
        }
      }
      if (bestR === -1) return 1;
      let total = 0;
      for (let v = 1; v <= 6; v++) {
        if (bestMask & (1 << v)) {
          grid[bestR][bestC] = v;
          total += countSolutions(grid, limit - total);
          grid[bestR][bestC] = 0;
          if (total >= limit) return total;
        }
      }
      return total;
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      const diff = document.getElementById('gsdk-diff').value || 'easy';
      const rng = isDailyMode ? NBA.getDailyRng('sdk-' + diff) : Math.random;
      sol = generateSolved(rng);
      const targetBlanks = diff === 'easy' ? 16 : 22;
      board = sol.map((r) => [...r]);
      given = Array.from({ length: 6 }, () => Array(6).fill(true));
      notes = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => new Set()));

      const coords = [];
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) coords.push([r, c]);
      const shuffled = NBA.shuffleArr(coords, rng);
      let removed = 0;
      for (const [r, c] of shuffled) {
        if (removed >= targetBlanks) break;
        const backup = board[r][c];
        board[r][c] = 0;
        const testCopy = board.map((row) => [...row]);
        if (countSolutions(testCopy, 2) === 1) {
          given[r][c] = false;
          removed++;
        } else {
          board[r][c] = backup;
        }
      }

      sel = null; counted = false; over = false; undoStack = [];
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日 6×6 數獨（唯一解）！');
      }
    }

    function toggleNote() {
      noteMode = !noteMode;
      const btn = document.getElementById('gsdk-note-btn');
      btn.textContent = noteMode ? '📝 筆記：開' : '📝 筆記：關';
      btn.style.borderColor = noteMode ? 'var(--accent-cyan)' : 'var(--border-color)';
    }

    function toggleConflict() {
      checkConflict = !checkConflict;
      document.getElementById('gsdk-conflict-btn').textContent = checkConflict ? '撞數提醒：開' : '撞數提醒：關';
      render();
    }

    function selectCell(r, c) {
      sel = [r, c];
      NBA.playTone(440, 0.03, 'sine', 0);
      render();
    }

    function clearPeerNotes(r, c, num) {
      for (let i = 0; i < 6; i++) {
        notes[r][i].delete(num);
        notes[i][c].delete(num);
      }
      const br = Math.floor(r / 2) * 2, bc = Math.floor(c / 3) * 3;
      for (let i = br; i < br + 2; i++) {
        for (let j = bc; j < bc + 3; j++) notes[i][j].delete(num);
      }
    }

    function input(num) {
      if (over) return NBA.showToast('本局已完成，撳「新局」再玩！');
      if (!sel) return NBA.showToast('請先撳一格空白位');
      const [r, c] = sel;
      if (given[r][c]) return NBA.showToast('題目原本嘅數字唔改得㗎');
      pushUndo();
      if (!counted) { counted = true; NBA.stats.gsdk.played++; NBA.saveStats(); }
      if (noteMode) {
        board[r][c] = 0;
        if (notes[r][c].has(num)) notes[r][c].delete(num); else notes[r][c].add(num);
        NBA.playTone(460, 0.04);
      } else {
        notes[r][c].clear();
        const nextVal = board[r][c] === num ? 0 : num;
        board[r][c] = nextVal;
        if (nextVal > 0) clearPeerNotes(r, c, nextVal);
        NBA.playTone(560, 0.05);
      }
      render();

      let full = true, valid = true;
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
          if (board[i][j] === 0) full = false;
          else if (hasConflict(i, j)) valid = false;
        }
      }
      if (full && valid) {
        over = true;
        NBA.requestSaveProgress(true);
        const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
        const isHard = document.getElementById('gsdk-diff').value === 'hard';
        if (!alreadyDaily) {
          if (isDailyMode) DailyTracker.markDone(ID);
          if (counted) NBA.stats.gsdk.played--;
          NBA.recordResult(ID, true, { hardWin: isHard });
        }
        NBA.showVictory('🔢', '6×6 數獨搞掂！', isDailyMode && !alreadyDaily ? '今日 6×6 數獨挑戰大成功！' : '頭腦清晰，全部數字填啱晒！', [
          [`${NBA.stats.gsdk.wins} 局`, '數獨過關數'],
          [isHard ? '燒腦版' : '輕鬆版', '今局難度']
        ], () => newGame(false));
      } else {
        NBA.requestSaveProgress();
      }
    }

    function erase() {
      if (over || !sel) return;
      const [r, c] = sel;
      if (given[r][c]) return;
      pushUndo();
      board[r][c] = 0;
      notes[r][c].clear();
      NBA.playTone(360, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function hasConflict(r, c) {
      const v = board[r][c];
      if (!v) return false;
      for (let i = 0; i < 6; i++) {
        if (i !== c && board[r][i] === v) return true;
        if (i !== r && board[i][c] === v) return true;
      }
      const br = Math.floor(r / 2) * 2, bc = Math.floor(c / 3) * 3;
      for (let i = br; i < br + 2; i++) {
        for (let j = bc; j < bc + 3; j++) {
          if ((i !== r || j !== c) && board[i][j] === v) return true;
        }
      }
      return false;
    }

    function render() {
      const selVal = sel ? board[sel[0]][sel[1]] : 0;
      let html = '';
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          const v = board[r][c];
          const isSel = sel && sel[0] === r && sel[1] === c;
          const isPeer = sel && !isSel && (sel[0] === r || sel[1] === c || (Math.floor(sel[0] / 2) === Math.floor(r / 2) && Math.floor(sel[1] / 3) === Math.floor(c / 3)));
          const isSame = selVal > 0 && v === selVal && !isSel;
          const isConf = checkConflict && !given[r][c] && hasConflict(r, c);
          let cls = 'sdk-cell';
          if (given[r][c]) cls += ' given';
          if (isPeer) cls += ' peer';
          if (isSame) cls += ' same-num';
          if (isSel) cls += ' selected';
          if (isConf) cls += ' conflict';
          const inner = v > 0
            ? v
            : (notes[r][c].size > 0 ? '<div class="sdk-notes">' + [1,2,3,4,5,6].map((n) => `<span>${notes[r][c].has(n) ? n : ''}</span>`).join('') + '</div>' : '');
          html += `<div class="${cls}" onclick="Sudoku6.selectCell(${r},${c})">${inner}</div>`;
        }
      }
      document.getElementById('gsdk-grid').innerHTML = html;
      const counts = Array(7).fill(0);
      board.forEach((r) => r.forEach((v) => { if (v > 0) counts[v]++; }));
      document.getElementById('gsdk-pad').innerHTML = [1, 2, 3, 4, 5, 6].map((n) =>
        `<button class="sdk-num-btn" onclick="Sudoku6.input(${n})">${n}<span>淨 ${Math.max(0, 6 - counts[n])}</span></button>`
      ).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '迷你 6×6 數獨',
      shortTitle: '🔢 6×6數獨',
      cat: 'logic',
      icon: '6×6',
      iconBg: 'rgba(245,158,11,0.16)',
      iconColor: 'var(--accent-amber)',
      desc: '精簡六宮格邏輯填數，每題保證唯一解',
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, hardWins: 0 },
      statRows: (s) => [{ name: '🔢 迷你 6×6 數獨', m: [[s.played, '開局數'], [s.wins, '完成數'], [s.hardWins, '燒腦版勝'], [NBA.pctStr(s), '完成率']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>喺 6×6 棋盤所有空格填入數字 <strong>1 至 6</strong>（每局均經演算法保證唯一邏輯解）。</li>
        <li><strong>三大不重複原則：</strong>每一橫行、每一直棟、以及每個粗黑線 <strong>2×3 宮格</strong>內，1 至 6 不可重複。</li>
        <li><strong>輔助功能：</strong>點擊格子高亮同行／棟／宮與相同數字；填入確定數字會自動清理同行／棟／宮嘅草稿筆記（桌機支援方向鍵與數字鍵 1–6）。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>難度：
            <select id="gsdk-diff" onchange="Sudoku6.newGame(false)">
              <option value="easy">輕鬆版</option>
              <option value="hard">燒腦版</option>
            </select>
          </span>
          <button class="btn btn-secondary btn-sm" id="gsdk-conflict-btn" onclick="Sudoku6.toggleConflict()">撞數提醒：開</button>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gsdk-daily-btn" onclick="Sudoku6.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Sudoku6.newGame(false)">新局</button>
          </div>
        </div>
        <div class="sudoku-grid" id="gsdk-grid"></div>
        <div class="sdk-pad" id="gsdk-pad"></div>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
          <button class="btn btn-secondary btn-sm" id="gsdk-note-btn" onclick="Sudoku6.toggleNote()">📝 筆記：關</button>
          <button class="btn btn-secondary btn-sm" onclick="Sudoku6.undo()">↩ 撤銷一步</button>
          <button class="btn btn-secondary btn-sm" onclick="Sudoku6.erase()">⌫ 清空</button>
        </div>`,
      init() { newGame(false); },
      newGame,
      onKeyDown(e) {
        if (e.key >= '1' && e.key <= '6') { e.preventDefault(); input(Number(e.key)); }
        else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); erase(); }
        else if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const [r, c] = sel || [0, 0];
          const dr = e.key === 'ArrowUp' ? -1 : (e.key === 'ArrowDown' ? 1 : 0);
          const dc = e.key === 'ArrowLeft' ? -1 : (e.key === 'ArrowRight' ? 1 : 0);
          selectCell((r + dr + 6) % 6, (c + dc + 6) % 6);
        }
      },
      serialize() {
        return (!over && counted && board.some((r) => r.includes(0)))
          ? { sol, board, given, notes: notes.map((r) => r.map((s) => [...s])), diff: document.getElementById('gsdk-diff').value, isDailyMode }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('gsdk-diff').value = d.diff || 'easy';
        sol = d.sol; board = d.board; given = d.given;
        notes = d.notes.map((r) => r.map((arr) => new Set(arr)));
        counted = true; over = false; isDailyMode = Boolean(d.isDailyMode); sel = null; undoStack = [];
        render();
      }
    });

    return { newGame, toggleNote, toggleConflict, selectCell, input, undo, erase };
  })();

  /* ============================================================================
     10. 15 PUZZLE (數字華容道)
  ============================================================================ */
  const Puzzle15 = (() => {
    const ID = 'gpz';
    let tiles = [], moves = 0, sec = 0, won = false, isDailyMode = false;
    let touchStartX = 0, touchStartY = 0, suppressClickUntil = 0;

    function isSolved(arr) {
      for (let i = 0; i < 15; i++) if (arr[i] !== i + 1) return false;
      return arr[15] === 0;
    }

    function startTimer() {
      TimerManager.clearIntervals(ID);
      TimerManager.setInterval(ID, () => {
        if (NBA.activeGame === ID && !won && moves > 0 && !document.hidden) {
          sec++;
          document.getElementById('gpz-time').textContent = `${sec}s`;
          if (sec % 5 === 0) NBA.requestSaveProgress();
        }
      }, 1000);
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      const rng = isDailyMode ? NBA.getDailyRng('gpz') : Math.random;
      TimerManager.clear(ID);
      moves = 0; sec = 0; won = false;
      document.getElementById('gpz-moves').textContent = '0';
      document.getElementById('gpz-time').textContent = '0s';
      tiles = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0];
      let emptyIdx = 15, lastIdx = -1;
      for (let step = 0; step < 160; step++) {
        const r = Math.floor(emptyIdx / 4), c = emptyIdx % 4, nb = [];
        if (r > 0) nb.push(emptyIdx - 4);
        if (r < 3) nb.push(emptyIdx + 4);
        if (c > 0) nb.push(emptyIdx - 1);
        if (c < 3) nb.push(emptyIdx + 1);
        const ch = nb.filter((n) => n !== lastIdx);
        const pick = ch[Math.floor(rng() * ch.length)];
        [tiles[emptyIdx], tiles[pick]] = [tiles[pick], tiles[emptyIdx]];
        lastIdx = emptyIdx; emptyIdx = pick;
      }
      // Guard against shuffling back to solved state
      if (isSolved(tiles)) {
        [tiles[14], tiles[15]] = [tiles[15], tiles[14]];
        [tiles[13], tiles[14]] = [tiles[14], tiles[13]];
      }
      startTimer();
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日華容道挑戰！');
      }
    }

    function clickTile(idx, fromSwipe = false) {
      if (won) return;
      if (!fromSwipe && Date.now() < suppressClickUntil) return;
      const emptyIdx = tiles.indexOf(0);
      const r1 = Math.floor(idx / 4), c1 = idx % 4, r2 = Math.floor(emptyIdx / 4), c2 = emptyIdx % 4;
      if (r1 !== r2 && c1 !== c2) return;
      if (r1 === r2) {
        const step = c1 < c2 ? -1 : 1;
        for (let c = c2; c !== c1; c += step) tiles[r1 * 4 + c] = tiles[r1 * 4 + c + step];
        tiles[idx] = 0;
      } else {
        const step = r1 < r2 ? -1 : 1;
        for (let r = r2; r !== r1; r += step) tiles[r * 4 + c1] = tiles[(r + step) * 4 + c1];
        tiles[idx] = 0;
      }
      moves++;
      document.getElementById('gpz-moves').textContent = moves;
      NBA.playTone(540, 0.04);
      render();

      if (isSolved(tiles)) {
        won = true;
        TimerManager.clear(ID);
        // FIX: Save progress AFTER won=true so Hub clears "進行中"
        NBA.requestSaveProgress(true);
        const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
        if (!alreadyDaily) {
          if (isDailyMode) DailyTracker.markDone(ID);
          NBA.recordResult(ID, true, { moves, sec });
        }
        NBA.showVictory('🧩', '華容道還原晒！', isDailyMode && !alreadyDaily ? '今日華容道挑戰完成！' : '手速同空間感都好勁！', [
          [`${moves} 步`, '今鋪步數'],
          [`${sec} 秒`, '用咗時間']
        ], () => newGame(false));
      } else {
        NBA.requestSaveProgress();
      }
    }

    function swipe(dir) {
      if (won) return;
      const emptyIdx = tiles.indexOf(0), r = Math.floor(emptyIdx / 4), c = emptyIdx % 4;
      let target = -1;
      if (dir === 'up' && r < 3) target = emptyIdx + 4;
      if (dir === 'down' && r > 0) target = emptyIdx - 4;
      if (dir === 'left' && c < 3) target = emptyIdx + 1;
      if (dir === 'right' && c > 0) target = emptyIdx - 1;
      if (target !== -1) clickTile(target, true);
    }

    function render() {
      document.getElementById('gpz-board').innerHTML = tiles.map((v, idx) =>
        v === 0
          ? `<div class="pz-tile empty"></div>`
          : `<div class="pz-tile ${v === idx + 1 ? 'correct' : ''}" onclick="Puzzle15.clickTile(${idx})">${v}</div>`
      ).join('');
    }

    function bindEvents() {
      const boardEl = document.getElementById('gpz-board');
      if (!boardEl || boardEl._bound) return;
      boardEl._bound = true;
      boardEl.addEventListener('touchstart', (e) => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      boardEl.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        suppressClickUntil = Date.now() + 260;
        if (Math.abs(dx) > Math.abs(dy)) swipe(dx > 0 ? 'right' : 'left');
        else swipe(dy > 0 ? 'down' : 'up');
      }, { passive: true });
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '數字華容道',
      shortTitle: '🧩 華容道',
      cat: 'logic',
      icon: '15',
      iconBg: 'rgba(20,184,166,0.16)',
      iconColor: 'var(--accent-teal)',
      desc: '經典 15-Puzzle 滑動拼圖，還原 1 至 15 順序',
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, totalMoves: 0, bestMoves: null, bestSec: null },
      statRows: (s) => [{ name: '🧩 數字華容道', m: [[s.wins, '還原次數'], [NBA.avgStr(s.totalMoves, s.wins, '步'), '平均步數'], [s.bestMoves !== null ? s.bestMoves + '步' : '--', '最少步數'], [s.bestSec !== null ? s.bestSec + 's' : '--', '最快時間']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>將打亂嘅 1 至 15 方塊由左至右、由上至下順序排好，並將空格留喺右下角。</li>
        <li><strong>快捷操作：</strong>支援手機上下左右撥動、直接點擊同行／同棟方塊推成排，以及桌機鍵盤方向鍵／WASD（走第一步先開始計時）。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>行咗：<strong id="gpz-moves">0</strong> 步</span>
          <span>時間：<strong id="gpz-time">0s</strong></span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gpz-daily-btn" onclick="Puzzle15.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Puzzle15.newGame(false)">洗牌</button>
          </div>
        </div>
        <div class="puzzle-board" id="gpz-board"></div>
        <p class="helper-tip">可上下左右撥動、直接點擊方塊推成排，或用鍵盤方向鍵</p>`,
      init() { bindEvents(); newGame(false); },
      newGame,
      onKeyDown(e) {
        const map = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
        if (map[e.key]) { e.preventDefault(); swipe(map[e.key]); }
      },
      serialize() {
        return (!won && moves > 0) ? { tiles, moves, sec, isDailyMode } : null;
      },
      deserialize(d) {
        if (!d) return;
        tiles = d.tiles; moves = d.moves; sec = d.sec; won = false; isDailyMode = Boolean(d.isDailyMode);
        document.getElementById('gpz-moves').textContent = moves;
        document.getElementById('gpz-time').textContent = sec + 's';
        startTimer();
        render();
      }
    });

    return { newGame, clickTile };
  })();

  /* ============================================================================
     11. NONOGRAM / PICROSS (數織繪圖 - NEW!)
  ============================================================================ */
  const Nonogram = (() => {
    const ID = 'gnono';
    const PATTERNS_5 = [
      { name: '❤️ 霓虹愛心', grid: ['01010','11111','11111','01110','00100'] },
      { name: '⭐ 閃亮星星', grid: ['00100','01110','11111','01110','10001'] },
      { name: '🐱 可愛貓面', grid: ['10001','11111','10101','11111','01110'] },
      { name: '👑 黃金皇冠', grid: ['10101','11111','11111','01110','01110'] },
      { name: '💎 鑽石寶石', grid: ['00100','01110','11111','01110','00100'] },
      { name: '🚀 迷你火箭', grid: ['00100','01110','01110','11111','10101'] },
      { name: '🎵 音符旋律', grid: ['00111','00101','00100','01100','01100'] },
      { name: '⚓ 船錨港灣', grid: ['00100','01110','00100','10101','01110'] },
      { name: '⚡ 雷電閃光', grid: ['00110','01100','11111','00110','01100'] },
      { name: '☕ 熱茶咖啡', grid: ['11110','11111','11110','01100','11110'] },
      { name: '🌲 松樹森林', grid: ['00100','01110','11111','00100','01110'] },
      { name: '👻 街機幽靈', grid: ['01110','11111','10101','11111','10101'] }
    ];
    const PATTERNS_8 = [
      { name: '👾 太空侵略者', grid: ['00100100','00011000','00111100','01011010','11111111','10111101','10100101','00011000'] },
      { name: '♠️ 黑桃王牌', grid: ['00011000','00111100','01111110','11111111','11111111','01111110','00011000','00111100'] },
      { name: '🦋 霓虹蝴蝶', grid: ['11000011','11100111','11111111','01111110','00111100','01111110','11100111','11000011'] },
      { name: '🏆 冠軍獎盃', grid: ['11111111','10111101','10111101','01111110','00111100','00011000','00011000','01111110'] },
      { name: '🐠 霓虹熱帶魚', grid: ['00011000','00111100','10110110','11111111','11111111','10111110','00111100','00011000'] },
      { name: '☂️ 雨中雨傘', grid: ['00011000','01111110','11111111','10111101','00011000','00011000','01011000','00110000'] },
      { name: '💀 海盜骷髏', grid: ['00111100','01111110','11011011','11011011','11111111','01100110','00111100','00101010'] },
      { name: '🔔 金色鈴鐺', grid: ['00011000','00111100','01111110','01111110','01111110','11111111','00011000','00011000'] },
      { name: '🏠 溫馨小屋', grid: ['00011000','00111100','01111110','11111111','01111110','01100110','01100110','01111110'] },
      { name: '🌙 彎月星光', grid: ['00111000','01110010','11100000','11100100','11100000','11110000','01111100','00111110'] }
    ];

    let size = 5, solution = [], user = [], puzzleName = '', mode = 'fill'; // user: 0 empty, 1 fill, 2 cross
    let counted = false, over = false, isDailyMode = false, undoStack = [];
    let isDragging = false, dragVal = 1, dragMoved = false, pressTimer = null, longPressed = false;

    function getClues(line) {
      const res = [];
      let run = 0;
      for (const v of line) {
        if (v === 1) run++;
        else if (run > 0) { res.push(run); run = 0; }
      }
      if (run > 0) res.push(run);
      return res.length ? res : [0];
    }

    function cluesMatch(a, b) {
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }

    function pushUndo() {
      undoStack.push(user.map((r) => [...r]));
      if (undoStack.length > 35) undoStack.shift();
    }

    function undo() {
      if (over) return NBA.showToast('本幅已經畫好，撳「新題」再玩！');
      if (!undoStack.length) return NBA.showToast('無得再返轉頭啦');
      user = undoStack.pop();
      NBA.playTone(360, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      size = parseInt(document.getElementById('nono-size').value, 10) || 5;
      const rng = isDailyMode ? NBA.getDailyRng('nono-' + size) : Math.random;
      const bank = size === 5 ? PATTERNS_5 : PATTERNS_8;

      if (isDailyMode || rng() < 0.78) {
        const pick = bank[Math.floor(rng() * bank.length)];
        puzzleName = pick.name;
        solution = pick.grid.map((row) => row.split('').map(Number));
      } else {
        // Procedural balanced pattern (55-65% filled, no all-empty rows/cols)
        puzzleName = size === 5 ? '✨ 隨機 5×5 像素畫' : '✨ 隨機 8×8 像素畫';
        solution = Array.from({ length: size }, () => Array.from({ length: size }, () => (rng() < 0.58 ? 1 : 0)));
        for (let i = 0; i < size; i++) {
          if (solution[i].every((v) => v === 0)) solution[i][Math.floor(rng() * size)] = 1;
          if (solution.every((r) => r[i] === 0)) solution[Math.floor(rng() * size)][i] = 1;
        }
      }

      user = Array.from({ length: size }, () => Array(size).fill(0));
      counted = false; over = false; undoStack = [];
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : `📅 已載入今日 ${size}×${size} 數織挑戰！`);
      }
    }

    function toggleMode() {
      mode = mode === 'fill' ? 'cross' : 'fill';
      const btn = document.getElementById('nono-mode-btn');
      btn.textContent = mode === 'fill' ? '⬛ 模式：塗色' : '✕ 模式：標叉';
      btn.style.background = mode === 'fill' ? 'var(--accent-cyan)' : 'var(--accent-amber)';
    }

    function applyCell(r, c, targetVal) {
      if (over || user[r][c] === targetVal) return;
      if (!counted) { counted = true; NBA.stats.gnono.played++; NBA.saveStats(); }
      user[r][c] = targetVal;
      render();
      checkWin();
    }

    function hint() {
      if (over) return;
      const mismatches = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const want = solution[r][c] === 1 ? 1 : 2;
          if ((solution[r][c] === 1 && user[r][c] !== 1) || (solution[r][c] === 0 && user[r][c] === 1)) {
            mismatches.push([r, c, want]);
          }
        }
      }
      if (!mismatches.length) return;
      pushUndo();
      const [r, c, val] = mismatches[Math.floor(Math.random() * mismatches.length)];
      applyCell(r, c, val);
      NBA.playTone(620, 0.05);
      NBA.requestSaveProgress();
      NBA.showToast(`💡 已幫你確認第 ${r + 1} 行、第 ${c + 1} 欄！`);
    }

    function checkWin() {
      if (over) return;
      // Accept ANY valid coloring that satisfies ALL row & column clues!
      for (let r = 0; r < size; r++) {
        const cur = user[r].map((v) => (v === 1 ? 1 : 0));
        if (!cluesMatch(getClues(cur), getClues(solution[r]))) return;
      }
      for (let c = 0; c < size; c++) {
        const cur = user.map((row) => (row[c] === 1 ? 1 : 0));
        const target = solution.map((row) => row[c]);
        if (!cluesMatch(getClues(cur), getClues(target))) return;
      }

      over = true;
      NBA.requestSaveProgress(true);
      const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
      if (!alreadyDaily) {
        if (isDailyMode) DailyTracker.markDone(ID);
        if (counted) NBA.stats.gnono.played--;
        NBA.recordResult(ID, true, { hardWin: size >= 8 });
      }
      NBA.showVictory('🎨', '數織像素畫完成！', `解出圖案：${puzzleName}` + (isDailyMode && !alreadyDaily ? ' · ✅ 今日挑戰完成！' : ''), [
        [`${size}×${size}`, '棋盤尺寸'],
        [`${NBA.stats.gnono.wins} 幅`, '累計完成數']
      ], () => newGame(false));
    }

    function render() {
      const totalTarget = solution.flat().reduce((a, b) => a + b, 0);
      const totalFilled = user.flat().filter((v) => v === 1).length;
      document.getElementById('nono-prog').textContent = `${totalFilled}/${totalTarget}`;

      const rowClues = solution.map((r) => getClues(r));
      const colClues = Array.from({ length: size }, (_, c) => getClues(solution.map((r) => r[c])));
      const rowDone = solution.map((r, ri) => cluesMatch(getClues(user[ri].map((v) => (v === 1 ? 1 : 0))), rowClues[ri]));
      const colDone = Array.from({ length: size }, (_, c) => cluesMatch(getClues(user.map((row) => (row[c] === 1 ? 1 : 0))), colClues[c]));

      const clueColWidth = size === 5 ? '52px' : '64px';
      const table = document.getElementById('nono-table');
      table.style.gridTemplateColumns = `${clueColWidth} repeat(${size}, 1fr)`;

      let html = `<div class="nono-corner">${size}×${size}</div>`;
      for (let c = 0; c < size; c++) {
        html += `<div class="nono-col-clue ${colDone[c] ? 'done' : ''}">${colClues[c].map((n) => `<span>${n}</span>`).join('')}</div>`;
      }
      for (let r = 0; r < size; r++) {
        html += `<div class="nono-row-clue ${rowDone[r] ? 'done' : ''}">${rowClues[r].map((n) => `<span>${n}</span>`).join('')}</div>`;
        for (let c = 0; c < size; c++) {
          const v = user[r][c];
          let cls = 'nono-cell';
          if (v === 1) cls += ' filled';
          else if (v === 2) cls += ' crossed';
          if (size === 8 && c === 3) cls += ' guide-right';
          if (size === 8 && r === 3) cls += ' guide-bottom';
          html += `<div class="${cls}" data-nr="${r}" data-nc="${c}">${v === 2 ? '✕' : ''}</div>`;
        }
      }
      table.innerHTML = html;
    }

    function bindEvents() {
      const wrap = document.getElementById('nono-wrap');
      if (!wrap || wrap._bound) return;
      wrap._bound = true;

      const startAt = (el, forceCross = false) => {
        if (over || !el) return;
        const r = +el.dataset.nr, c = +el.dataset.nc;
        if (Number.isNaN(r) || Number.isNaN(c)) return;
        pushUndo();
        const cur = user[r][c];
        if (forceCross || mode === 'cross') {
          dragVal = cur === 2 ? 0 : 2;
        } else {
          dragVal = cur === 1 ? 0 : 1;
        }
        isDragging = true;
        dragMoved = false;
        applyCell(r, c, dragVal);
        NBA.playTone(dragVal === 1 ? 560 : 420, 0.03, 'sine', 0);
      };

      wrap.addEventListener('contextmenu', (e) => {
        const el = e.target.closest('.nono-cell');
        if (!el) return;
        e.preventDefault();
        startAt(el, true);
        isDragging = false;
        NBA.requestSaveProgress();
      });

      wrap.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        const el = e.target.closest('.nono-cell');
        if (!el) return;
        longPressed = false;
        if (e.pointerType === 'touch' && mode === 'fill') {
          window.clearTimeout(pressTimer);
          pressTimer = window.setTimeout(() => {
            if (!dragMoved) {
              longPressed = true;
              const r = +el.dataset.nr, c = +el.dataset.nc;
              user[r][c] = user[r][c] === 2 ? 0 : 2;
              dragVal = user[r][c];
              NBA.playTone(420, 0.04);
              render();
              NBA.requestSaveProgress();
            }
          }, 340);
        }
        startAt(el, false);
      });

      wrap.addEventListener('pointermove', (e) => {
        if (!isDragging || longPressed) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const cell = el && el.closest('.nono-cell');
        if (cell) {
          const r = +cell.dataset.nr, c = +cell.dataset.nc;
          if (user[r][c] !== dragVal) {
            dragMoved = true;
            window.clearTimeout(pressTimer);
            applyCell(r, c, dragVal);
          }
        }
      });

      const endDrag = () => {
        window.clearTimeout(pressTimer);
        if (isDragging) {
          isDragging = false;
          NBA.requestSaveProgress();
        }
      };
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '數織繪圖',
      shortTitle: '🎨 數織',
      cat: 'logic',
      icon: '🎨',
      iconBg: 'rgba(16,185,129,0.16)',
      iconColor: 'var(--accent-emerald)',
      desc: '依行列數字線索塗色推理，還原隱藏像素圖案',
      isNew: true,
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, hardWins: 0 },
      statRows: (s) => [{ name: '🎨 數織繪圖', m: [[s.played, '開局數'], [s.wins, '完成幅數'], [s.hardWins, '8×8 勝'], [NBA.pctStr(s), '完成率']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>根據左邊與上方嘅數字線索，塗黑對應連續方格，拼出隱藏像素圖案。</li>
        <li><strong>數字意思：</strong>例如 <code>2 1</code> 代表該行／欄由左至右（或由上至下）依次有「連續 2 格」同「單獨 1 格」，中間至少隔 1 格空白。</li>
        <li><strong>流暢手勢：</strong>支援按住拖曳連續塗色；可切換「⬛ 塗色 / ✕ 標叉」模式（或長按／右鍵快速標叉排除空白格）。線索完成時會自動轉綠！</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>尺寸：
            <select id="nono-size" onchange="Nonogram.newGame(false)">
              <option value="5" selected>5×5 入門</option>
              <option value="8">8×8 進階</option>
            </select>
          </span>
          <span>格數：<strong id="nono-prog" style="color:var(--accent-cyan-hi);">0/0</strong></span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gnono-daily-btn" onclick="Nonogram.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Nonogram.newGame(false)">新題</button>
          </div>
        </div>
        <div class="nono-wrap" id="nono-wrap">
          <div class="nono-table" id="nono-table"></div>
        </div>
        <div style="display:grid; grid-template-columns:1.3fr 1fr 1fr; gap:7px;">
          <button class="btn btn-primary btn-sm" id="nono-mode-btn" onclick="Nonogram.toggleMode()">⬛ 模式：塗色</button>
          <button class="btn btn-secondary btn-sm" onclick="Nonogram.hint()">💡 提示一格</button>
          <button class="btn btn-secondary btn-sm" onclick="Nonogram.undo()">↩ 撤銷</button>
        </div>
        <p class="helper-tip">支援手指滑動連塗；線索變綠代表該行／欄已吻合</p>`,
      init() { bindEvents(); newGame(false); },
      newGame,
      serialize() {
        return (!over && counted) ? { size, solution, user, puzzleName, isDailyMode } : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('nono-size').value = String(d.size || 5);
        size = d.size; solution = d.solution; user = d.user; puzzleName = d.puzzleName || '數織圖案';
        counted = true; over = false; isDailyMode = Boolean(d.isDailyMode); undoStack = [];
        render();
      }
    });

    return { newGame, toggleMode, hint, undo };
  })();

  /* ============================================================================
     12. IDIOM / CANTONESE WORDLE (成語／粵語詞破譯 - NEW!)
  ============================================================================ */
  const WordGame = (() => {
    const ID = 'gword';
    const IDIOM_BANK = [
      ['畫龍點睛','比喻關鍵一筆令整體生動傳神'],['一心一意','專心致志，毫無雜念'],
      ['半途而廢','做事做到一半就放棄'],['胸有成竹','事前已有周詳打算與把握'],
      ['守株待兔','妄想不勞而獲，墨守成規'],['井底之蛙','比喻見識短淺的人'],
      ['杯弓蛇影','因疑神疑鬼而自相驚擾'],['對牛彈琴','對不懂的人講深奧道理'],
      ['狐假虎威','倚仗他人權勢欺壓別人'],['刻舟求劍','拘泥成法、不知變通'],
      ['自相矛盾','言行前後不一致、互相抵觸'],['掩耳盜鈴','自己欺騙自己，徒勞無功'],
      ['拔苗助長','急於求成反而壞了大事'],['塞翁失馬','禍福相倚，壞事可能變好事'],
      ['亡羊補牢','出錯後及時補救，為時未晚'],['葉公好龍','表面愛好某事物，實際並非如此'],
      ['水落石出','事情真相徹底暴露出來'],['鶴立雞群','才華或儀表出眾，超凡脫俗'],
      ['破釜沉舟','下定決心，不留後路誓死一搏'],['臥薪嘗膽','刻苦自勵，發憤圖強'],
      ['鐵杵成針','只要持之以恆，難事也能成功'],['一舉兩得','做一件事同時獲得兩種好處'],
      ['舉一反三','從一件事推知其他相關道理'],['溫故知新','溫習舊知識而獲得新領悟'],
      ['實事求是','從實際出發，探求真實情況'],['循序漸進','按照次序逐步深入推進'],
      ['雪中送炭','在別人最困難時給予及時幫助'],['錦上添花','好上加好，使美者更美'],
      ['名副其實','名聲與實際情況完全相符'],['相得益彰','互相配合使雙方優點更突出'],
      ['風和日麗','微風輕拂、陽光明媚的好天氣'],['春暖花開','春意融融、百花盛開的景象'],
      ['山明水秀','山水風景清麗優美'],['鳥語花香','鳥兒鳴叫、花朵芬芳，生機勃勃'],
      ['欣欣向榮','草木茂盛，比喻事業蓬勃發展'],['蒸蒸日上','事業一天比一天進步興盛'],
      ['迎刃而解','關鍵解決後，其餘難題順利解開'],['得心應手','技藝純熟，運用自如'],
      ['游刃有餘','處理事情從容不迫、綽綽有餘'],['融會貫通','把各方面知識融合並徹底理解'],
      ['集思廣益','集合眾人智慧，獲得更大效益'],['同舟共濟','團結一致，共同克服困難'],
      ['群策群力','大家一起出主意、齊心協力'],['齊心協力','思想統一、共同努力'],
      ['腳踏實地','做事認真踏實，不浮誇'],['精益求精','已經很好還要追求更完美'],
      ['一絲不苟','做事極其細心認真，毫不馬虎'],['全神貫注','全部精神高度集中'],
      ['堅持不懈','一直努力堅持，絕不鬆懈'],['持之以恆','長久堅持，不半途而廢'],
      ['知難而進','明知困難仍勇敢向前迎接挑戰'],['百折不撓','經歷無數挫折依然堅強不屈'],
      ['勇往直前','勇敢無畏地一直向前邁進'],['大公無私','處事公正，毫不偏私'],
      ['光明磊落','心地坦白正直，無不可告人之事'],['誠心誠意','真心實意，毫無虛假'],
      ['飲水思源','喝水時想起水源，比喻不忘本'],['雪恥圖強','洗刷恥辱，發憤自強'],
      ['高瞻遠矚','站得高看得遠，眼光長遠'],['深思熟慮','反覆深入地仔細思考']
    ];

    const CANTO_BANK = [
      ['雞同鴨講','雙方語言或觀念不通，完全傾唔埋欄'],['掂過碌蔗','事情進展極度順利、好易搞掂'],
      ['半斤八兩','兩者實力或情況差唔多，不相上下'],['鬼馬精靈','為人活潑機靈、多計又得意'],
      ['大步檻過','平安渡過難關，逢凶化吉'],['得閒飲茶','香港人最親切嘅日常問候語'],
      ['行街睇戲','放假拍拖或約朋友出街消遣'],['龍馬精神','祝福人精力充沛、身體健康'],
      ['龍精虎猛','形容人活力十足、精神爽利'],['笑口常開','成日保持笑容、開開心心'],
      ['心想事成','心中所想嘅願望全部實現'],['財源廣進','金銀財富源源不絕滾滾而來'],
      ['一帆風順','凡事順順利利，毫無阻滯'],['豬籠入水','形容財運極旺，四面八方賺大錢'],
      ['盆滿缽滿','賺到盤滿缽滿，收穫非常豐厚'],['橫財就手','意料之外嘅財運輕易到手'],
      ['魚蛋燒賣','香港街頭最經典嘅地道小食組合'],['絲襪奶茶','茶餐廳香滑濃郁嘅招牌港式奶茶'],
      ['蛋撻奶茶','經典港式下午茶必點絕配'],['維港夜景','香港舉世聞名嘅維多利亞港夜色'],
      ['獅子山下','象徵香港人守望相助、拼搏不屈精神'],['太平山頂','俯瞰香港全景嘅經典地標'],
      ['天星小輪','穿梭維港逾百年嘅懷舊渡海小輪'],['叮叮電車','港島獨有嘅雙層有軌慢活電車'],
      ['過海隧道','連接港島與九龍嘅重要海底通道'],['打風落雨','颱風襲港狂風暴雨嘅天氣'],
      ['平靚正抵','價錢平、賣相靚、質素正、超抵買'],['頂硬上啦','明知辛苦都要咬緊牙關撐落去'],
      ['唔好意思','廣東話常用禮貌道歉或客氣語'],['唔使客氣','回應多謝時表示唔使見外'],
      ['有傾有講','大家相處融洽，傾得十分投契'],['嘻嘻哈哈','開懷大笑、輕鬆愉快嘅氣氛'],
      ['古靈精怪','諗法奇特搞笑、充滿創意'],['手忙腳亂','事情太急太亂，應付唔切'],
      ['大吉利是','講錯唔好聽說話時即刻講嚟化煞'],['順風順水','生活同事業一直順利平安'],
      ['步步高陞','祝願職位同事業節節上升'],['出入平安','祝福日常外出同歸家都平平安安'],
      ['身體健康','最真摯實用嘅日常與節日祝福'],['萬事勝意','一切事情都比預期更加順心'],
      ['學業進步','祝願讀書考試成績愈來愈好'],['青春常駐','祝福容貌與心境永遠年輕'],
      ['有碗話碗','講說話直腸直肚，唔轉彎抹角'],['斤斤計較','對微細得失過分計較'],
      ['大排長龍','人氣極旺，排隊人龍好長'],['真係好正','大讚食物或體驗極度出色'],
      ['生生猛猛','形容人或海鮮充滿活力生機'],['神推鬼擁','莫名其妙被環境推著去做某件事']
    ];

    let target = '', meaning = '', bankType = 'idiom';
    let guesses = [], current = [], tilePool = [], charStates = {};
    let over = false, clueShown = false, isDailyMode = false, manualOpen = false;
    const MAX_TRIES = 6;

    function scoreWord(guessArr, targetArr) {
      const res = ['gray', 'gray', 'gray', 'gray'];
      const used = [false, false, false, false];
      for (let i = 0; i < 4; i++) {
        if (guessArr[i] === targetArr[i]) { res[i] = 'green'; used[i] = true; }
      }
      for (let i = 0; i < 4; i++) {
        if (res[i] === 'green') continue;
        for (let j = 0; j < 4; j++) {
          if (!used[j] && guessArr[i] === targetArr[j]) {
            res[i] = 'yellow'; used[j] = true; break;
          }
        }
      }
      return res;
    }

    function updateCharStates(guessArr, colors) {
      const rank = { gray: 1, yellow: 2, green: 3 };
      guessArr.forEach((ch, i) => {
        const prev = charStates[ch];
        if (!prev || rank[colors[i]] > rank[prev]) charStates[ch] = colors[i];
      });
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      bankType = document.getElementById('word-bank-sel').value || 'idiom';
      const bank = bankType === 'canto' ? CANTO_BANK : IDIOM_BANK;
      const rng = isDailyMode ? NBA.getDailyRng('gword-' + bankType) : Math.random;
      const pick = bank[Math.floor(rng() * bank.length)];
      target = pick[0];
      meaning = pick[1];
      guesses = []; current = []; charStates = {}; over = false; clueShown = false;

      // Build 24-tile smart candidate keyboard (all target chars + distractors from same bank)
      const set = new Set([...target]);
      const shuffledWords = NBA.shuffleArr(bank, rng);
      for (const [w] of shuffledWords) {
        if (set.size >= 24) break;
        for (const ch of [...w]) {
          if (set.size >= 24) break;
          set.add(ch);
        }
      }
      tilePool = NBA.shuffleArr([...set], rng);
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日四字詞破譯挑戰！');
      }
    }

    function pressChar(ch) {
      if (over || current.length >= 4) return;
      current.push(ch);
      NBA.playTone(540, 0.04);
      render();
    }

    function backspace() {
      if (over || current.length === 0) return;
      current.pop();
      NBA.playTone(380, 0.04);
      render();
    }

    function showClue() {
      if (over) return;
      clueShown = true;
      NBA.playTone(580, 0.05);
      render();
      NBA.requestSaveProgress();
    }

    function toggleManual() {
      manualOpen = !manualOpen;
      const row = document.getElementById('word-manual-row');
      row.classList.toggle('show', manualOpen);
      if (manualOpen) document.getElementById('word-manual-input').focus();
    }

    function submitManual() {
      const inp = document.getElementById('word-manual-input');
      const val = (inp.value || '').trim();
      const chars = [...val];
      if (chars.length !== 4) return NBA.showToast('請輸入剛好 4 個中文字！');
      current = chars;
      inp.value = '';
      submit();
    }

    function submit() {
      if (over) return;
      if (current.length !== 4) return NBA.showToast('請先揀滿 4 個字！');
      const guessArr = [...current];
      const targetArr = [...target];
      const colors = scoreWord(guessArr, targetArr);
      guesses.push({ chars: guessArr, colors });
      updateCharStates(guessArr, colors);
      current = [];
      NBA.playTone(620, 0.06);

      if (colors.every((c) => c === 'green')) {
        over = true;
        clueShown = true;
        render();
        NBA.requestSaveProgress(true);
        const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
        if (!alreadyDaily) {
          if (isDailyMode) DailyTracker.markDone(ID);
          NBA.recordResult(ID, true, { steps: guesses.length, cantoWin: bankType === 'canto' });
        }
        NBA.showVictory('📝', `破譯成功：${target}`, `釋義：${meaning}` + (isDailyMode && !alreadyDaily ? ' · ✅ 今日挑戰完成！' : ''), [
          [`${guesses.length} 次`, '今鋪猜咗'],
          [`${NBA.stats.gword.wins} 題`, '累計猜中']
        ], () => newGame(false));
        return;
      }

      if (guesses.length >= MAX_TRIES) {
        over = true;
        clueShown = true;
        if (!(isDailyMode && DailyTracker.isDone(ID))) {
          NBA.recordResult(ID, false);
        }
        render();
        NBA.requestSaveProgress(true);
        NBA.showToast(`機會用晒啦！答案係「${target}」：${meaning}`);
        NBA.playTone(200, 0.25, 'sawtooth');
        return;
      }

      render();
      NBA.requestSaveProgress();
    }

    function render() {
      const clueEl = document.getElementById('word-clue-bar');
      clueEl.textContent = clueShown
        ? (over ? `答案「${target}」：${meaning}` : `💡 字義提示：${meaning}`)
        : '點選下方候選字拼出四字詞，或撳「💡 睇提示」查看解釋';

      let gridHtml = '';
      for (let r = 0; r < MAX_TRIES; r++) {
        gridHtml += `<div class="word-row">`;
        if (r < guesses.length) {
          const g = guesses[r];
          for (let c = 0; c < 4; c++) {
            gridHtml += `<div class="word-cell st-${g.colors[c]}">${NBA.escapeHtml(g.chars[c])}</div>`;
          }
        } else if (r === guesses.length && !over) {
          for (let c = 0; c < 4; c++) {
            const ch = current[c] || '';
            gridHtml += `<div class="word-cell ${ch ? 'filled' : ''}">${NBA.escapeHtml(ch)}</div>`;
          }
        } else {
          for (let c = 0; c < 4; c++) gridHtml += `<div class="word-cell"></div>`;
        }
        gridHtml += `</div>`;
      }
      document.getElementById('word-grid').innerHTML = gridHtml;

      document.getElementById('word-bank').innerHTML = tilePool.map((ch) => {
        const st = charStates[ch] ? `st-${charStates[ch]}` : '';
        return `<button class="word-key ${st}" onclick="WordGame.pressChar('${ch}')">${NBA.escapeHtml(ch)}</button>`;
      }).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '成語／粵語破譯',
      shortTitle: '📝 詞語破譯',
      cat: 'logic',
      icon: '字',
      iconBg: 'rgba(249,115,22,0.16)',
      iconColor: 'var(--accent-orange)',
      desc: 'Wordle 變體！6 次機會猜出四字成語或地道粵語詞',
      isNew: true,
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, totalSteps: 0, bestSteps: null, cantoWins: 0 },
      statRows: (s) => [{ name: '📝 成語／粵語破譯', m: [[s.played, '題數'], [s.wins, '猜中'], [s.cantoWins, '粵語詞勝'], [s.bestSteps !== null ? s.bestSteps + '步' : '--', '最快猜中']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>喺 6 次機會內猜出隱藏嘅 <strong>四字成語</strong> 或 <strong>香港地道粵語四字詞</strong>。</li>
        <li><strong>Wordle 色格提示：</strong><br>
          🟢 <strong>綠色</strong>：字同位置完全啱 · 🟡 <strong>黃色</strong>：答案有呢個字但位置唔啱 · ⬛ <strong>灰色</strong>：答案唔包含呢個字。</li>
        <li><strong>手機單手零打字：</strong>每題自動提供 24 個候選字方塊直接點選（必定包含所有正解字），亦支援切換「⌨️ 手動輸入」自由打字，遇到困難可撳「💡 字義提示」！</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>詞庫：
            <select id="word-bank-sel" onchange="WordGame.newGame(false)">
              <option value="idiom" selected>📜 四字成語</option>
              <option value="canto">🏙️ 港式粵語</option>
            </select>
          </span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gword-daily-btn" onclick="WordGame.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="WordGame.newGame(false)">換詞</button>
          </div>
        </div>
        <div class="word-clue-bar" id="word-clue-bar">點選下方候選字拼出四字詞</div>
        <div class="word-grid" id="word-grid"></div>
        <div class="word-manual-row" id="word-manual-row">
          <input class="word-manual-input" id="word-manual-input" maxlength="4" placeholder="手動輸入四字詞..." onkeydown="if(event.key==='Enter')WordGame.submitManual()">
          <button class="btn btn-primary btn-sm" onclick="WordGame.submitManual()">送出</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr 0.8fr 1.1fr; gap:6px; margin-bottom:8px;">
          <button class="btn btn-secondary btn-sm" onclick="WordGame.showClue()">💡 睇提示</button>
          <button class="btn btn-secondary btn-sm" onclick="WordGame.toggleManual()">⌨️ 手打</button>
          <button class="btn btn-secondary btn-sm" onclick="WordGame.backspace()">⌫</button>
          <button class="btn btn-primary btn-sm" onclick="WordGame.submit()">確定送出</button>
        </div>
        <div class="word-bank" id="word-bank"></div>`,
      init() { newGame(false); },
      newGame,
      serialize() {
        return (!over && guesses.length > 0)
          ? { target, meaning, bankType, guesses, tilePool, charStates, clueShown, isDailyMode }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('word-bank-sel').value = d.bankType || 'idiom';
        target = d.target; meaning = d.meaning; bankType = d.bankType || 'idiom';
        guesses = d.guesses; tilePool = d.tilePool; charStates = d.charStates || {};
        clueShown = Boolean(d.clueShown); isDailyMode = Boolean(d.isDailyMode);
        current = []; over = false;
        render();
      }
    });

    return { newGame, pressChar, backspace, showClue, toggleManual, submitManual, submit };
  })();

  global.Minesweeper = Minesweeper;
  global.Mastermind = Mastermind;
  global.Sudoku6 = Sudoku6;
  global.Puzzle15 = Puzzle15;
  global.Nonogram = Nonogram;
  global.WordGame = WordGame;
})(window);
