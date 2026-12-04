/* ==================== POKER TABLE GAMES (6 GAMES) ==================== */
(function (global) {
  'use strict';
  const NBA = global.NBA;
  const { CARD_SUITS, BIG2_RANKS, STD_RANKS, SEAT_NAMES, TimerManager, DailyTracker } = NBA;

  /* ============================================================================
     1. BIG TWO (鋤大D)
  ============================================================================ */
  const Big2 = (() => {
    const ID = 'gbig2';
    let hands = [[], [], [], []], turn = 0, lastPlay = null, lastPlayer = -1;
    let sel = new Set(), sortMode = 'rank', firstTurn = true, over = false;
    let passedSeats = [false, false, false, false];
    let waitingReshuffleChoice = false;
    let swipeMode = null, swipedIdxs = new Set(), swipeMoved = false;

    const cardVal = (c) => c.rank * 4 + c.suit;
    const sortHand = (h) => h.sort((a, b) => sortMode === 'rank'
      ? (b.rank - a.rank || b.suit - a.suit)
      : (b.suit - a.suit || b.rank - a.rank));

    function canReshuffle(hand) {
      let acesOrTwos = 0, faceCards = 0;
      hand.forEach((c) => {
        if (c.rank === 11 || c.rank === 12) acesOrTwos++;
        if (c.rank >= 8 && c.rank <= 10) faceCards++;
      });
      return acesOrTwos === 0 && faceCards <= 2;
    }

    // FIX: Sort DESCENDING so s[0] is ALWAYS the highest card!
    function evalCombo(cards) {
      const n = cards.length;
      if (![1, 2, 3, 5].includes(n)) return null;
      const s = [...cards].sort((a, b) => cardVal(b) - cardVal(a));
      if (n === 1) return { type: 'single', len: 1, key: cardVal(s[0]), name: '單隻' };
      if (n === 2) return s[0].rank === s[1].rank ? { type: 'pair', len: 2, key: cardVal(s[0]), name: '一對' } : null;
      if (n === 3) return (s[0].rank === s[1].rank && s[1].rank === s[2].rank) ? { type: 'triple', len: 3, key: cardVal(s[0]), name: '三條' } : null;

      const counts = {};
      s.forEach((c) => { counts[c.rank] = (counts[c.rank] || 0) + 1; });
      const groups = Object.entries(counts)
        .map(([rk, cnt]) => ({ rk: +rk, cnt }))
        .sort((a, b) => b.cnt - a.cnt || b.rk - a.rk);
      const isFlush = s.every((c) => c.suit === s[0].suit);
      const rks = s.map((c) => c.rank).sort((a, b) => a - b);

      let isStraight = false, straightKey = 0;
      if (new Set(rks).size === 5) {
        if (rks[4] - rks[0] === 4 && rks[4] < 12) {
          isStraight = true;
          straightKey = s[0].rank * 10 + s[0].suit; // highest card rank & suit
        } else if (rks.join(',') === '0,1,2,11,12') {
          // A-2-3-4-5
          const c2 = s.find((c) => c.rank === 12);
          isStraight = true;
          straightKey = 120 + c2.suit;
        } else if (rks.join(',') === '0,1,2,3,12') {
          // 2-3-4-5-6 (largest HK Big 2 straight)
          const c2 = s.find((c) => c.rank === 12);
          isStraight = true;
          straightKey = 130 + c2.suit;
        }
      }

      if (isStraight && isFlush) return { type: '5card', rank5: 5, len: 5, key: straightKey, name: '同花順' };
      if (groups[0].cnt === 4) return { type: '5card', rank5: 4, len: 5, key: groups[0].rk, name: '四條' };
      if (groups[0].cnt === 3 && groups[1].cnt === 2) return { type: '5card', rank5: 3, len: 5, key: groups[0].rk, name: '夫佬' };
      // HK Big 2 Flush: compare suit first (♠>♥>♣>♦), then highest rank
      if (isFlush) return { type: '5card', rank5: 2, len: 5, key: s[0].suit * 100 + s[0].rank, name: '同花' };
      if (isStraight) return { type: '5card', rank5: 1, len: 5, key: straightKey, name: '蛇' };
      return null;
    }

    function canBeat(combo, target) {
      if (!combo) return false;
      if (!target) return true;
      if (combo.len !== target.len) return false;
      if (combo.len < 5) return combo.key > target.key;
      if (combo.rank5 !== target.rank5) return combo.rank5 > target.rank5;
      return combo.key > target.key;
    }

    function findValidPlays(hand, target, mustIncludeD3) {
      const results = [];
      const byRank = {};
      hand.forEach((c, idx) => { (byRank[c.rank] = byRank[c.rank] || []).push(idx); });
      const d3Idx = hand.findIndex((c) => c.suit === 0 && c.rank === 0);

      if (!target || target.len === 1) {
        hand.forEach((c, i) => {
          const ev = evalCombo([c]);
          if (canBeat(ev, target)) results.push({ indices: [i], ev });
        });
      }

      if (!target || target.len === 2) {
        // Check all pair combinations within each rank (handles high suit pairs!)
        Object.values(byRank).forEach((idxs) => {
          if (idxs.length >= 2) {
            for (let a = 0; a < idxs.length; a++) {
              for (let b = a + 1; b < idxs.length; b++) {
                const pair = [idxs[a], idxs[b]];
                const ev = evalCombo(pair.map((i) => hand[i]));
                if (canBeat(ev, target)) results.push({ indices: pair, ev });
              }
            }
          }
        });
      }

      if (!target || target.len === 3) {
        Object.values(byRank).forEach((idxs) => {
          if (idxs.length >= 3) {
            const tri = idxs.slice(-3);
            const ev = evalCombo(tri.map((i) => hand[i]));
            if (canBeat(ev, target)) results.push({ indices: tri, ev });
            if (idxs.length === 4) {
              const triHi = idxs.slice(0, 3);
              const evHi = evalCombo(triHi.map((i) => hand[i]));
              if (canBeat(evHi, target)) results.push({ indices: triHi, ev: evHi });
            }
          }
        });
      }

      if (!target || target.len === 5) {
        const straightPatterns = [
          [0,1,2,3,4],[1,2,3,4,5],[2,3,4,5,6],[3,4,5,6,7],[4,5,6,7,8],[5,6,7,8,9],[6,7,8,9,10],[7,8,9,10,11],
          [11,12,0,1,2],[12,0,1,2,3]
        ];
        for (const pat of straightPatterns) {
          if (!pat.every((r) => byRank[r] && byRank[r].length)) continue;
          // 1) Check same-suit Straight Flush for each suit
          for (let s = 0; s < 4; s++) {
            const sf = pat.map((r) => byRank[r].find((i) => hand[i].suit === s));
            if (sf.every((x) => x !== undefined)) {
              const ev = evalCombo(sf.map((i) => hand[i]));
              if (canBeat(ev, target)) results.push({ indices: sf, ev });
            }
          }
          // 2) Lowest suit combo & highest top-card suit combo
          const seqLo = pat.map((r) => byRank[r][byRank[r].length - 1]);
          const evLo = evalCombo(seqLo.map((i) => hand[i]));
          if (canBeat(evLo, target)) results.push({ indices: seqLo, ev: evLo });

          const seqHi = pat.map((r, idx) => (idx === 4 || r === 12) ? byRank[r][0] : byRank[r][byRank[r].length - 1]);
          const evHi = evalCombo(seqHi.map((i) => hand[i]));
          if (canBeat(evHi, target)) results.push({ indices: seqHi, ev: evHi });
        }

        // Flushes: check both lowest 5 and highest 5 (plus d3 variant)
        const bySuit = {};
        hand.forEach((c, i) => { (bySuit[c.suit] = bySuit[c.suit] || []).push(i); });
        Object.values(bySuit).forEach((idxs) => {
          if (idxs.length >= 5) {
            const combos = [idxs.slice(-5), idxs.slice(0, 5)];
            if (mustIncludeD3 && idxs.includes(d3Idx)) {
              const rest = idxs.filter((i) => i !== d3Idx);
              combos.push([d3Idx, ...rest.slice(-4)]);
            }
            combos.forEach((fl) => {
              const ev = evalCombo(fl.map((i) => hand[i]));
              if (canBeat(ev, target)) results.push({ indices: fl, ev });
            });
          }
        });

        // Full houses
        const triples = Object.values(byRank).filter((a) => a.length >= 3);
        const pairs = Object.values(byRank).filter((a) => a.length >= 2);
        triples.forEach((t) => pairs.forEach((p) => {
          if (hand[t[0]].rank !== hand[p[0]].rank) {
            const combo = [...t.slice(-3), ...p.slice(-2)];
            const ev = evalCombo(combo.map((i) => hand[i]));
            if (canBeat(ev, target)) results.push({ indices: combo, ev });
          }
        }));

        // Four of a kind + SMALLEST kicker (or ♦3 on first turn)
        Object.values(byRank).filter((a) => a.length === 4).forEach((q) => {
          let kicker = -1;
          if (mustIncludeD3 && d3Idx !== -1 && !q.includes(d3Idx)) {
            kicker = d3Idx;
          } else {
            // Find lowest cardVal not in quad
            let minVal = Infinity;
            hand.forEach((c, idx) => {
              if (!q.includes(idx) && cardVal(c) < minVal) { minVal = cardVal(c); kicker = idx; }
            });
          }
          if (kicker !== -1) {
            const combo = [...q, kicker];
            const ev = evalCombo(combo.map((i) => hand[i]));
            if (canBeat(ev, target)) results.push({ indices: combo, ev });
          }
        });
      }

      const filtered = mustIncludeD3
        ? results.filter((r) => r.indices.some((i) => hand[i].suit === 0 && hand[i].rank === 0))
        : results;

      // Deduplicate and sort smallest-first
      const seen = new Set();
      return filtered.filter((r) => {
        const k = [...r.indices].sort((a, b) => a - b).join(',');
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      }).sort((a, b) => (a.ev.rank5 || 0) - (b.ev.rank5 || 0) || a.ev.key - b.ev.key);
    }

    function newGame() {
      TimerManager.clear(ID);
      const deck = NBA.makeShuffledDeck();
      hands = [deck.slice(0, 13), deck.slice(13, 26), deck.slice(26, 39), deck.slice(39, 52)];
      hands.forEach((h) => sortHand(h));
      lastPlay = null; lastPlayer = -1; sel.clear(); firstTurn = true; over = false;
      passedSeats = [false, false, false, false];
      turn = hands.findIndex((h) => h.some((c) => c.suit === 0 && c.rank === 0));
      if (turn === -1) turn = 0;

      const eligible = canReshuffle(hands[0]);
      waitingReshuffleChoice = eligible && turn !== 0;
      const resBtn = document.getElementById('big2-reshuffle-btn');
      const keepBtn = document.getElementById('big2-keep-btn');
      if (resBtn) resBtn.style.display = eligible ? 'inline-flex' : 'none';
      if (keepBtn) keepBtn.style.display = waitingReshuffleChoice ? 'inline-flex' : 'none';
      if (eligible && NBA.activeGame === ID) NBA.showToast('手牌「雙公無 A、2」，可重洗或保留開打！');

      render();
      NBA.requestSaveProgress();
      scheduleAiIfNeeded();
    }

    function keepHandAndStart() {
      waitingReshuffleChoice = false;
      const resBtn = document.getElementById('big2-reshuffle-btn');
      const keepBtn = document.getElementById('big2-keep-btn');
      if (resBtn) resBtn.style.display = 'none';
      if (keepBtn) keepBtn.style.display = 'none';
      render();
      scheduleAiIfNeeded();
    }

    function scheduleAiIfNeeded() {
      TimerManager.clear(ID);
      if (NBA.activeGame !== ID || over || turn === 0 || waitingReshuffleChoice) return;
      TimerManager.setTimeout(ID, aiStep, 600);
    }

    function sortToggle() {
      sortMode = sortMode === 'rank' ? 'suit' : 'rank';
      sortHand(hands[0]);
      sel.clear();
      NBA.playTone(460, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function hint() {
      if (turn !== 0 || over) return;
      const target = (lastPlayer === 0 || lastPlayer === -1) ? null : lastPlay;
      const valid = findValidPlays(hands[0], target, firstTurn);
      if (!valid.length) return NBA.showToast('無牌大得過，請撳 PASS');
      // Cycle through hints if already matching
      const currentKey = [...sel].sort((a, b) => a - b).join(',');
      let idx = valid.findIndex((v) => [...v.indices].sort((a, b) => a - b).join(',') === currentKey);
      const next = valid[(idx + 1) % valid.length];
      sel = new Set(next.indices);
      NBA.playTone(540, 0.05);
      render();
    }

    function playSelected() {
      if (turn !== 0 || over) return;
      const idxs = [...sel];
      if (!idxs.length) return NBA.showToast('請先揀要出嘅牌');
      const cards = idxs.map((i) => hands[0][i]);
      if (firstTurn && !cards.some((c) => c.suit === 0 && c.rank === 0)) {
        return NBA.showToast('首局第一手牌必須包含 ♦3！');
      }
      const ev = evalCombo(cards);
      if (!ev) return NBA.showToast('唔係合法牌型（支援 1 / 2 / 3 / 5 隻）');
      const target = (lastPlayer === 0 || lastPlayer === -1) ? null : lastPlay;
      if (!canBeat(ev, target)) return NBA.showToast('你揀嘅牌細過上家，出唔到！');
      waitingReshuffleChoice = false;
      document.getElementById('big2-reshuffle-btn').style.display = 'none';
      document.getElementById('big2-keep-btn').style.display = 'none';
      commitPlay(0, idxs, cards, ev);
    }

    function pass() {
      if (turn !== 0 || over) return;
      if (firstTurn || lastPlayer === 0 || lastPlayer === -1) {
        return NBA.showToast('到你話事領出，唔可以 PASS！');
      }
      sel.clear();
      passedSeats[0] = true;
      NBA.playTone(340, 0.05);
      NBA.showToast('你選擇 PASS');
      nextTurn();
    }

    function commitPlay(player, idxs, cards, ev) {
      const removeSet = new Set(idxs);
      hands[player] = hands[player].filter((_, i) => !removeSet.has(i));
      lastPlay = { ...ev, cards };
      lastPlayer = player;
      firstTurn = false;
      passedSeats = [false, false, false, false];
      document.getElementById('big2-reshuffle-btn').style.display = 'none';
      document.getElementById('big2-keep-btn').style.display = 'none';

      if (player === 0) {
        sel.clear();
        if (ev.rank5 >= 4) {
          NBA.stats.gbig2.special5Wins++;
          NBA.saveStats();
        }
      }
      NBA.playTone(620, 0.06);

      if (hands[player].length === 0) {
        over = true;
        TimerManager.clear(ID);
        render();
        NBA.requestSaveProgress(true);
        const youWon = player === 0;
        NBA.recordResult(ID, youWon);
        if (youWon) {
          NBA.showVictory('♦️', '鋤大D 贏咗！', '清晒手牌，漂亮勝出！', [
            [`${NBA.stats.gbig2.wins} 局`, '鋤大D勝場'],
            [`${NBA.stats.gbig2.streak} 連勝`, '目前連勝']
          ], newGame);
        } else {
          NBA.showToast(`${SEAT_NAMES[player]} 出晒牌贏咗！撳「開新局」再戰`);
          NBA.playTone(220, 0.25, 'sawtooth');
        }
        return;
      }

      nextTurn();
    }

    function nextTurn() {
      turn = (turn + 1) % 4;
      if (turn === lastPlayer) passedSeats = [false, false, false, false];
      render();
      NBA.requestSaveProgress();
      scheduleAiIfNeeded();
    }

    function aiStep() {
      if (over || turn === 0 || NBA.activeGame !== ID) return;
      const p = turn;
      const target = (lastPlayer === p || lastPlayer === -1) ? null : lastPlay;
      const valid = findValidPlays(hands[p], target, firstTurn);
      if (!valid.length) {
        passedSeats[p] = true;
        NBA.playTone(300, 0.03, 'sine', 0);
        nextTurn();
        return;
      }
      if (!target) {
        valid.sort((a, b) => b.ev.len - a.ev.len || a.ev.key - b.ev.key);
      }
      const pick = valid[0];
      commitPlay(p, pick.indices, pick.indices.map((i) => hands[p][i]), pick.ev);
    }

    function toggleCard(idx) {
      if (over) return;
      if (swipeMoved) { swipeMoved = false; return; }
      if (sel.has(idx)) sel.delete(idx); else sel.add(idx);
      NBA.playTone(480, 0.03);
      render();
    }

    function clearSelection() {
      if (sel.size > 0) { sel.clear(); render(); }
    }

    function render() {
      const passBtn = document.getElementById('big2-pass-btn');
      if (passBtn) passBtn.disabled = (turn !== 0 || over || firstTurn || lastPlayer === 0 || lastPlayer === -1);
      const statusEl = document.getElementById('big2-status');
      if (statusEl) {
        statusEl.textContent = over
          ? '本局結束'
          : (waitingReshuffleChoice ? '雙公無A2：請揀重洗或保留' : (turn === 0
            ? (firstTurn ? '你揸 ♦3 先出' : (lastPlayer === 0 ? '三家 PASS，你話事' : '到你出牌'))
            : `${SEAT_NAMES[turn]} 思考中...`));
      }
      document.getElementById('big2-opps').innerHTML = [1, 2, 3].map((p) => `
        <div class="opp-box ${turn === p && !over ? 'active-turn' : ''}">
          <div class="opp-name">${SEAT_NAMES[p]}</div>
          <div class="opp-info">剩 ${hands[p].length} 張</div>
          ${passedSeats[p] ? '<div class="opp-pass-tag">已 PASS</div>' : ''}
        </div>
      `).join('');

      if (lastPlay) {
        document.getElementById('big2-last-label').textContent = `${SEAT_NAMES[lastPlayer]} 出咗【${lastPlay.name}】`;
        document.getElementById('big2-table-cards').innerHTML = lastPlay.cards.map((c) => `
          <div class="mini-poker ${c.red ? 'red' : ''}"><div class="rk">${BIG2_RANKS[c.rank]}</div><div class="st">${CARD_SUITS[c.suit]}</div></div>
        `).join('');
      } else {
        document.getElementById('big2-last-label').textContent = '桌面暫無出牌（首局必須包含 ♦3）';
        document.getElementById('big2-table-cards').innerHTML = '';
      }

      const h = hands[0];
      const renderCard = (c, idx) => `
        <div class="hand-card ${c.red ? 'red' : ''} ${sel.has(idx) ? 'selected' : ''}" data-b2idx="${idx}" onclick="Big2.toggleCard(${idx})">
          <div class="rk">${BIG2_RANKS[c.rank]}</div>
          <div class="st">${CARD_SUITS[c.suit]}</div>
        </div>
      `;
      const row1 = h.slice(0, Math.min(7, h.length));
      const row2 = h.slice(7);
      document.getElementById('big2-hand').innerHTML =
        `<div class="hand-row">${row1.map((c, i) => renderCard(c, i)).join('')}</div>` +
        (row2.length ? `<div class="hand-row">${row2.map((c, i) => renderCard(c, i + 7)).join('')}</div>` : '');
    }

    function bindEvents() {
      const handEl = document.getElementById('big2-hand');
      if (!handEl || handEl._bound) return;
      handEl._bound = true;
      handEl.addEventListener('touchstart', (e) => {
        const c = e.target.closest('[data-b2idx]');
        if (!c) return;
        const idx = +c.dataset.b2idx;
        swipeMode = sel.has(idx) ? 'remove' : 'add';
        swipedIdxs = new Set([idx]);
        swipeMoved = false;
      }, { passive: true });
      handEl.addEventListener('touchmove', (e) => {
        if (!swipeMode) return;
        const t = e.touches[0];
        const el = document.elementFromPoint(t.clientX, t.clientY);
        const c = el && el.closest('[data-b2idx]');
        if (c) {
          const idx = +c.dataset.b2idx;
          if (!swipedIdxs.has(idx)) {
            if (!swipeMoved) {
              // Apply to starting card too
              const firstIdx = [...swipedIdxs][0];
              if (swipeMode === 'add') sel.add(firstIdx); else sel.delete(firstIdx);
            }
            swipeMoved = true;
            swipedIdxs.add(idx);
            if (swipeMode === 'add') sel.add(idx); else sel.delete(idx);
            NBA.playTone(500, 0.02, 'sine', 0);
            render();
          }
        }
      }, { passive: true });
      handEl.addEventListener('touchend', () => { swipeMode = null; swipedIdxs.clear(); }, { passive: true });
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '鋤大D',
      shortTitle: '♦️ 鋤大D',
      cat: 'poker',
      icon: '♦2',
      iconBg: 'rgba(244,63,94,0.16)',
      iconColor: 'var(--accent-rose)',
      desc: '經典四人攀爬類撲克，壓制對手搶先出清手牌',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, special5Wins: 0 },
      statRows: (s) => [{ name: '♦️ 鋤大D', m: [[s.played, '局數'], [s.wins, '勝場'], [NBA.pctStr(s), '勝率'], [s.maxStreak, '最長連勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>獲勝目標：</strong>四人對戰，鬥快將手上 13 張牌全部打出即勝。</li>
        <li><strong>點數與花色大細：</strong>點數 <code>2 > A > K > Q > J > 10 > … > 3</code>；花色 <code>♠ > ♥ > ♣ > ♦</code>（點數相同時比最大花色）。</li>
        <li><strong>合法牌型：</strong>單隻、一對、三條，以及 5 隻牌（<code>同花順 > 四條+1 > 夫佬 > 同花 > 蛇</code>）。港式順子以 <code>2-3-4-5-6</code> 最大，同花先比花色再比最大點數。</li>
        <li><strong>開局與重洗：</strong>揸 <strong>♦3</strong> 者先出，第一手必須包含 ♦3。若開局「雙公無 A、2」，可自選重洗或保留開打。</li>
        <li><strong>單手操作：</strong>可逐張點擊或手指橫掃連選；點桌面空白處可一鍵取消選牌。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span id="big2-status" style="color:var(--accent-cyan-hi);">準備開局</span>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button class="btn btn-amber btn-sm" id="big2-reshuffle-btn" style="display:none;" onclick="Big2.newGame()">🔄 重洗</button>
            <button class="btn btn-emerald btn-sm" id="big2-keep-btn" style="display:none;" onclick="Big2.keepHandAndStart()">▶ 保留開打</button>
            <button class="btn btn-secondary btn-sm" onclick="Big2.sortToggle()">理牌</button>
            <button class="btn btn-secondary btn-sm" onclick="Big2.newGame()">開新局</button>
          </div>
        </div>
        <div class="table-opponents" id="big2-opps"></div>
        <div class="table-center" onclick="Big2.clearSelection()">
          <div class="table-label" id="big2-last-label">桌面暫無出牌（首局必須包含 ♦3）</div>
          <div class="played-cards-row" id="big2-table-cards"></div>
        </div>
        <div class="hand-rows" id="big2-hand"></div>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1.3fr; gap:6px;">
          <button class="btn btn-secondary" onclick="Big2.clearSelection()">✕ 重選</button>
          <button class="btn btn-secondary" id="big2-pass-btn" onclick="Big2.pass()">PASS</button>
          <button class="btn btn-secondary" onclick="Big2.hint()">💡 提示</button>
          <button class="btn btn-primary" onclick="Big2.playSelected()">出牌</button>
        </div>`,
      init() { bindEvents(); newGame(); },
      newGame,
      onEnter() { render(); scheduleAiIfNeeded(); },
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        return (!over && hands[0].length > 0 && (hands[0].length < 13 || lastPlay !== null))
          ? { hands, turn, lastPlay, lastPlayer, firstTurn, sortMode, passedSeats }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        TimerManager.clear(ID);
        hands = d.hands; turn = d.turn; lastPlay = d.lastPlay; lastPlayer = d.lastPlayer;
        firstTurn = d.firstTurn; sortMode = d.sortMode || 'rank';
        passedSeats = d.passedSeats || [false, false, false, false];
        over = false; waitingReshuffleChoice = false; sel.clear();
        document.getElementById('big2-reshuffle-btn').style.display = 'none';
        document.getElementById('big2-keep-btn').style.display = 'none';
        render();
      }
    });

    return { newGame, keepHandAndStart, sortToggle, hint, playSelected, pass, toggleCard, clearSelection };
  })();

  /* ============================================================================
     2. HEARTS (傷心小棧)
  ============================================================================ */
  const Hearts = (() => {
    const ID = 'ghearts';
    let totalScores = [0, 0, 0, 0], roundScores = [0, 0, 0, 0], roundNum = 1;
    let hands = [[], [], [], []], trick = [], turn = 0, leadSuit = -1;
    let broken = false, phase = 'pass', passSel = new Set(), over = false;
    let receivedKeys = new Set();

    const pwr = (c) => (c.rank === 0 ? 13 : c.rank);
    const cardKey = (c) => `${c.suit}-${c.rank}`;
    const dirNames = ['傳畀下家', '傳畀上家', '傳畀對家'];

    function newMatch() {
      TimerManager.clear(ID);
      totalScores = [0, 0, 0, 0];
      roundNum = 1;
      over = false;
      startRound();
    }

    function startRound() {
      TimerManager.clear(ID);
      const deck = NBA.makeShuffledDeck();
      hands = [deck.slice(0, 13), deck.slice(13, 26), deck.slice(26, 39), deck.slice(39, 52)];
      hands.forEach((h) => h.sort((a, b) => a.suit - b.suit || a.rank - b.rank));
      roundScores = [0, 0, 0, 0];
      trick = []; leadSuit = -1; broken = false; passSel.clear(); receivedKeys.clear();
      const passDir = (roundNum - 1) % 4;
      if (passDir === 3) {
        phase = 'play';
        beginPlay();
      } else {
        phase = 'pass';
        render();
        NBA.requestSaveProgress();
      }
    }

    function confirmPass() {
      if (phase !== 'pass' || over) return;
      if (passSel.size !== 3) return NBA.showToast('要揀足 3 張牌先可以傳！');
      const passDir = (roundNum - 1) % 4;
      const offset = [1, 3, 2][passDir];
      const passedCards = [[], [], [], []];
      [...passSel].sort((a, b) => b - a).forEach((i) => passedCards[0].push(hands[0].splice(i, 1)[0]));
      const dangerScore = (c) => (c.suit === 3 && c.rank === 11) ? 99 : (c.rank === 0 ? 14 : c.rank);
      for (let p = 1; p < 4; p++) {
        hands[p].sort((a, b) => dangerScore(b) - dangerScore(a));
        passedCards[p] = hands[p].splice(0, 3);
      }
      receivedKeys.clear();
      for (let p = 0; p < 4; p++) {
        const dest = (p + offset) % 4;
        if (dest === 0) passedCards[p].forEach((c) => receivedKeys.add(cardKey(c)));
        hands[dest].push(...passedCards[p]);
        hands[dest].sort((a, b) => a.suit - b.suit || a.rank - b.rank);
      }
      passSel.clear();
      phase = 'play';
      NBA.playTone(560, 0.06);
      const recLabels = hands[0].filter((c) => receivedKeys.has(cardKey(c))).map((c) => CARD_SUITS[c.suit] + STD_RANKS[c.rank]).join(' ');
      NBA.showToast(`收到 3 張牌：${recLabels}`);
      TimerManager.setTimeout(ID, () => { receivedKeys.clear(); render(); }, 2600);
      beginPlay();
    }

    function beginPlay() {
      turn = hands.findIndex((h) => h.some((c) => c.suit === 1 && c.rank === 1));
      if (turn === -1) turn = 0;
      render();
      NBA.requestSaveProgress();
      scheduleNextIfNeeded();
    }

    function scheduleNextIfNeeded() {
      TimerManager.clearTimeouts(ID);
      if (NBA.activeGame !== ID || over || phase !== 'play') return;
      if (trick.length === 4) {
        TimerManager.setTimeout(ID, resolveTrick, 780);
      } else if (turn !== 0) {
        TimerManager.setTimeout(ID, aiPlay, 480);
      }
    }

    function isLegal(hand, card, isFirst) {
      if (trick.length === 0) {
        if (isFirst) return card.suit === 1 && card.rank === 1;
        if (card.suit === 2 && !broken && hand.some((c) => c.suit !== 2)) return false;
        return true;
      }
      if (hand.some((c) => c.suit === leadSuit)) return card.suit === leadSuit;
      if (isFirst) {
        const nonPoint = hand.filter((c) => c.suit !== 2 && !(c.suit === 3 && c.rank === 11));
        if (nonPoint.length > 0 && (card.suit === 2 || (card.suit === 3 && card.rank === 11))) return false;
      }
      return true;
    }

    function clickHand(idx) {
      if (over) return;
      if (phase === 'pass') {
        if (passSel.has(idx)) passSel.delete(idx);
        else if (passSel.size < 3) passSel.add(idx);
        NBA.playTone(480, 0.03);
        render();
        return;
      }
      if (turn !== 0 || trick.length >= 4) return;
      const isFirst = hands[0].length === 13;
      const card = hands[0][idx];
      if (!isLegal(hands[0], card, isFirst)) {
        return NBA.showToast(isFirst && trick.length === 0 ? '首圈必須出 ♣2！' : '必須跟出同花色（或紅心未破冰／首圈不可墊分）！');
      }
      playCard(0, idx);
    }

    function playCard(p, idx) {
      const card = hands[p].splice(idx, 1)[0];
      if (trick.length === 0) leadSuit = card.suit;
      if (card.suit === 2) broken = true;
      trick.push({ player: p, card });
      NBA.playTone(540, 0.05);
      if (trick.length < 4) turn = (turn + 1) % 4;
      render();
      NBA.requestSaveProgress();
      scheduleNextIfNeeded();
    }

    function aiPlay() {
      if (over || phase !== 'play' || turn === 0 || trick.length >= 4 || NBA.activeGame !== ID) return;
      const p = turn, isFirst = hands[p].length === 13;
      const legal = hands[p].map((c, i) => ({ c, i })).filter((x) => isLegal(hands[p], x.c, isFirst));
      if (!legal.length) return;
      legal.sort((a, b) => pwr(a.c) - pwr(b.c));
      let pick = legal[0].i;
      if (trick.length > 0 && legal[0].c.suit !== leadSuit) {
        // Void in lead suit: dump ♠Q first, then highest Heart, then highest card
        const sq = legal.find((x) => x.c.suit === 3 && x.c.rank === 11);
        const hearts = legal.filter((x) => x.c.suit === 2);
        if (sq) pick = sq.i;
        else if (hearts.length) pick = hearts[hearts.length - 1].i;
        else pick = legal[legal.length - 1].i;
      } else if (trick.length === 3) {
        // Last to play following suit: if no points in trick, safe to play highest; else try to duck under current high
        const trickPts = trick.some((t) => t.card.suit === 2 || (t.card.suit === 3 && t.card.rank === 11));
        const curMax = Math.max(...trick.filter((t) => t.card.suit === leadSuit).map((t) => pwr(t.card)));
        if (!trickPts) {
          const safeHi = legal.filter((x) => !(x.c.suit === 3 && x.c.rank === 11));
          if (safeHi.length) pick = safeHi[safeHi.length - 1].i;
        } else {
          const under = legal.filter((x) => pwr(x.c) < curMax);
          if (under.length) pick = under[under.length - 1].i;
        }
      }
      playCard(p, pick);
    }

    function resolveTrick() {
      if (over || trick.length !== 4) return;
      let winEntry = trick[0];
      trick.forEach((t) => {
        if (t.card.suit === leadSuit && pwr(t.card) > pwr(winEntry.card)) winEntry = t;
      });
      let pts = 0;
      trick.forEach((t) => {
        if (t.card.suit === 2) pts += 1;
        if (t.card.suit === 3 && t.card.rank === 11) pts += 13;
      });
      roundScores[winEntry.player] += pts;
      trick = []; leadSuit = -1; turn = winEntry.player;

      if (hands[0].length === 0) {
        const moonPlayer = roundScores.indexOf(26);
        const yourZeroRound = roundScores[0] === 0;
        const yourAdded = moonPlayer !== -1 ? (moonPlayer === 0 ? 0 : 26) : roundScores[0];
        if (moonPlayer !== -1) {
          NBA.showToast(`🌙 ${SEAT_NAMES[moonPlayer]} 豬羊變色！本局變 0 分，其餘三家各 +26 分！`);
          for (let i = 0; i < 4; i++) if (i !== moonPlayer) totalScores[i] += 26;
        } else {
          for (let i = 0; i < 4; i++) totalScores[i] += roundScores[i];
        }

        if (Math.max(...totalScores) >= 100) {
          over = true;
          render();
          NBA.requestSaveProgress(true);
          const minScore = Math.min(...totalScores);
          const youWon = totalScores[0] === minScore;
          // FIX: Pass zeroRound even on the final match-ending round!
          NBA.recordResult(ID, youWon, {
            heartScore: totalScores[0],
            moon: moonPlayer === 0,
            zeroRound: yourZeroRound
          });
          NBA.showVictory(
            youWon ? '♥️' : '💔',
            youWon ? '傷心小棧總冠軍！' : '今場分數過百啦！',
            `最終分數：你 ${totalScores[0]} 分（最低分勝）`,
            [[`${totalScores[0]} 分`, '你嘅總分'], [`${minScore} 分`, '全場最低分']],
            newMatch
          );
        } else {
          if (moonPlayer === 0) { NBA.stats.ghearts.moonShots++; NBA.saveStats(); }
          if (yourZeroRound) { NBA.stats.ghearts.zeroRound = true; NBA.saveStats(); }
          if (moonPlayer === -1) {
            NBA.showToast(`第 ${roundNum} 局完！本局你加 ${yourAdded} 分，進入下一局`);
          }
          roundNum++;
          render();
          NBA.requestSaveProgress();
          TimerManager.setTimeout(ID, startRound, 1250);
        }
        return;
      }

      render();
      NBA.requestSaveProgress();
      scheduleNextIfNeeded();
    }

    function render() {
      document.getElementById('ht-status').textContent = `第 ${roundNum} 局 · 你總分 ${totalScores[0]}`;
      document.getElementById('ht-broken').textContent = broken ? '💔 紅心已破冰' : '🤍 紅心未破冰';
      document.getElementById('ht-opps').innerHTML = [1, 2, 3].map((p) => `
        <div class="opp-box ${phase === 'play' && turn === p && !over ? 'active-turn' : ''}">
          <div class="opp-name">${SEAT_NAMES[p]}</div>
          <div class="opp-info">本局 +${roundScores[p]} · 總 ${totalScores[p]}</div>
        </div>
      `).join('');

      const passBar = document.getElementById('ht-pass-bar');
      const passDir = (roundNum - 1) % 4;
      if (phase === 'pass' && !over) {
        passBar.style.display = 'block';
        const dirText = dirNames[passDir] || dirNames[0];
        document.getElementById('ht-pass-btn').textContent = `揀 3 張牌${dirText}（${passSel.size}/3）`;
        document.getElementById('ht-table-label').textContent = `請先揀 3 張唔想要嘅牌${dirText}`;
      } else {
        passBar.style.display = 'none';
        document.getElementById('ht-table-label').textContent = over
          ? '本場結束'
          : (trick.length === 4 ? '結算本墩中...' : (turn === 0 ? `輪到你出牌（本局你暫得 ${roundScores[0]} 分）` : `${SEAT_NAMES[turn]} 出牌中...`));
      }

      document.getElementById('ht-table-cards').innerHTML = trick.map((t) => `
        <div class="mini-poker ${t.card.red ? 'red' : ''}">
          <div class="rk">${STD_RANKS[t.card.rank]}</div>
          <div class="st">${CARD_SUITS[t.card.suit]}</div>
          <div class="seat-tag">${SEAT_NAMES[t.player].slice(0, 2)}</div>
        </div>
      `).join('');

      const h = hands[0], isFirst = h.length === 13;
      const renderCard = (c, idx) => {
        const sel = phase === 'pass' && passSel.has(idx);
        const legal = phase === 'pass' || (turn === 0 && trick.length < 4 && isLegal(h, c, isFirst));
        const flash = receivedKeys.has(cardKey(c));
        return `
          <div class="hand-card ${c.red ? 'red' : ''} ${sel ? 'selected' : ''} ${flash ? 'received-flash' : ''} ${!legal && phase === 'play' && turn === 0 ? 'disabled' : ''}" onclick="Hearts.clickHand(${idx})">
            <div class="rk">${STD_RANKS[c.rank]}</div>
            <div class="st">${CARD_SUITS[c.suit]}</div>
          </div>
        `;
      };
      const row1 = h.slice(0, Math.min(7, h.length));
      const row2 = h.slice(7);
      document.getElementById('ht-hand').innerHTML =
        `<div class="hand-row">${row1.map((c, i) => renderCard(c, i)).join('')}</div>` +
        (row2.length ? `<div class="hand-row">${row2.map((c, i) => renderCard(c, i + 7)).join('')}</div>` : '');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '傷心小棧',
      shortTitle: '♥️ 傷心小棧',
      cat: 'poker',
      icon: '♥Q',
      iconBg: 'rgba(236,72,153,0.16)',
      iconColor: '#ec4899',
      desc: '經典吃墩避分撲克，閃避紅心與黑桃皇后',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, totalScore: 0, bestScore: null, moonShots: 0, zeroRound: false },
      statRows: (s) => [{ name: '♥️ 傷心小棧', m: [[s.played, '場數'], [s.wins, '冠軍數'], [NBA.avgStr(s.totalScore, s.played, '分'), '平均分'], [s.bestScore !== null ? s.bestScore + '分' : '--', '最低分紀錄']] }],
      rules: `<ul class="rule-list">
        <li><strong>基本流程（吃墩避分）：</strong>每圈四家各出 1 隻牌，<strong>跟出首家花色且點數最大者（A 最大，2 最小）會「食墩」拿走 4 張牌</strong>並領出下一圈。</li>
        <li><strong>扣分規則（愈低分愈好）：</strong>每隻紅心 ♥ 計 <strong>1 分</strong>，<strong>♠Q（豬王）計 13 分</strong>。有玩家累計滿 100 分時結束，<strong>總分最低者勝</strong>。</li>
        <li><strong>跟牌與破冰限制：</strong>首圈由揸 <strong>♣2</strong> 者先出（首圈不可墊紅心或 ♠Q）；每圈必須跟同花色，紅心破冰前不能主動領出紅心。</li>
        <li><strong>傳牌與豬羊變色：</strong>每 4 局循環「下家 → 上家 → 對家 → 唔傳」各 3 張牌。單局獨得全部 26 分會觸發「豬羊變色」，自己變 0 分、其餘三家各加 26 分！</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span id="ht-status" style="color:var(--accent-cyan-hi);">第 1 局</span>
          <span id="ht-broken" style="font-size:11.5px; color:var(--text-secondary);">🤍 紅心未破冰</span>
          <button class="btn btn-secondary btn-sm" onclick="Hearts.newMatch()">重置總分</button>
        </div>
        <div class="table-opponents" id="ht-opps"></div>
        <div class="table-center">
          <div class="table-label" id="ht-table-label">請出牌</div>
          <div class="played-cards-row" id="ht-table-cards" style="padding-bottom:14px;"></div>
        </div>
        <div class="hand-rows" id="ht-hand"></div>
        <div id="ht-pass-bar" style="display:none;">
          <button class="btn btn-primary" style="width:100%;" id="ht-pass-btn" onclick="Hearts.confirmPass()">揀 3 張牌傳畀對手（0/3）</button>
        </div>`,
      init() { newMatch(); },
      newGame: newMatch,
      onEnter() { render(); scheduleNextIfNeeded(); },
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        return (!over && hands[0].length > 0 && (hands[0].length < 13 || roundNum > 1 || trick.length > 0 || phase === 'play'))
          ? { totalScores, roundScores, roundNum, hands, trick, turn, leadSuit, broken, phase }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        TimerManager.clear(ID);
        totalScores = d.totalScores; roundScores = d.roundScores; roundNum = d.roundNum;
        hands = d.hands; trick = d.trick || []; turn = d.turn; leadSuit = d.leadSuit;
        broken = d.broken; phase = d.phase; over = false; passSel.clear(); receivedKeys.clear();
        render();
      }
    });

    return { newMatch, confirmPass, clickHand };
  })();

  /* ============================================================================
     3. KLONDIKE SOLITAIRE (紙牌接龍)
  ============================================================================ */
  const Solitaire = (() => {
    const ID = 'gsol';
    let stock = [], waste = [], found = [[], [], [], []], tab = [[], [], [], [], [], [], []];
    let sel = null, moves = 0, counted = false, won = false, undoStack = [];

    function pushUndo() {
      undoStack.push(JSON.stringify({ stock, waste, found, tab, moves }));
      if (undoStack.length > 40) undoStack.shift();
    }

    function undo() {
      if (won) return NBA.showToast('本局已經過關，撳「新局」再玩！');
      if (!undoStack.length) return NBA.showToast('無得再返轉頭啦');
      const prev = JSON.parse(undoStack.pop());
      stock = prev.stock; waste = prev.waste; found = prev.found; tab = prev.tab; moves = prev.moves;
      sel = null;
      NBA.playTone(360, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function newGame() {
      TimerManager.clear(ID);
      const deck = NBA.makeShuffledDeck();
      found = [[], [], [], []]; tab = [[], [], [], [], [], [], []];
      waste = []; sel = null; moves = 0; counted = false; won = false; undoStack = [];
      let ptr = 0;
      for (let c = 0; c < 7; c++) {
        for (let r = 0; r <= c; r++) {
          const card = deck[ptr++];
          card.up = (r === c);
          tab[c].push(card);
        }
      }
      stock = deck.slice(ptr).map((c) => ({ ...c, up: false }));
      render();
      NBA.requestSaveProgress();
    }

    function markStarted() {
      if (!counted) { counted = true; NBA.stats.gsol.played++; NBA.saveStats(); }
    }

    // Pure predicate: DOES NOT mutate found! (Fixes card-duplication undo bug!)
    function canSendToFoundation(card) {
      const f = found[card.suit];
      return (f.length === 0 && card.rank === 0) || (f.length > 0 && card.rank === f[f.length - 1].rank + 1);
    }

    function drawStock() {
      if (won) return;
      if (stock.length === 0 && waste.length === 0) return;
      pushUndo();
      markStarted();
      sel = null;
      const count = parseInt(document.getElementById('sol-draw-mode').value, 10) || 1;
      if (stock.length === 0) {
        stock = waste.reverse().map((c) => ({ ...c, up: false }));
        waste = [];
      } else {
        for (let i = 0; i < count && stock.length > 0; i++) {
          const c = stock.pop();
          c.up = true;
          waste.push(c);
        }
      }
      moves++;
      NBA.playTone(440, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function clickWaste() {
      if (won || !waste.length) return;
      markStarted();
      if (sel && sel.zone === 'waste') {
        const top = waste[waste.length - 1];
        if (canSendToFoundation(top)) {
          pushUndo();
          found[top.suit].push(waste.pop());
          moves++;
          NBA.playTone(640, 0.05);
          sel = null;
          render();
          NBA.requestSaveProgress();
          checkAutoFinish();
          return;
        }
        sel = null;
      } else {
        sel = { zone: 'waste' };
        NBA.playTone(500, 0.04);
      }
      render();
    }

    function clickFound(fIdx) {
      if (won) return;
      // Allow selecting top foundation card to bring back to tableau
      if (!sel) {
        if (found[fIdx].length > 0) {
          sel = { zone: 'found', idx: fIdx };
          NBA.playTone(480, 0.04);
          render();
        }
        return;
      }
      if (sel.zone === 'found' && sel.idx === fIdx) {
        sel = null;
        render();
        return;
      }
      const moving = getSelectedCards();
      if (!moving || moving.length !== 1) { sel = null; render(); return; }
      const card = moving[0], pile = found[fIdx];
      const canPlace = pile.length === 0
        ? (card.rank === 0 && card.suit === fIdx)
        : (card.suit === fIdx && card.rank === pile[pile.length - 1].rank + 1);
      if (canPlace) {
        pushUndo();
        markStarted();
        removeSelected();
        pile.push(card);
        moves++;
        NBA.playTone(640, 0.05);
        sel = null;
        render();
        NBA.requestSaveProgress();
        checkAutoFinish();
      } else {
        NBA.showToast('只可以按同花色由 A 到 K 順序放上去！');
        sel = null;
        render();
      }
    }

    function clickTab(colIdx, cardIdx) {
      if (won) return;
      markStarted();
      const col = tab[colIdx];
      if (col.length === 0) {
        if (!sel) return;
        const moving = getSelectedCards();
        if (moving && moving[0].rank === 12) {
          pushUndo();
          removeSelected();
          col.push(...moving);
          moves++;
          NBA.playTone(580, 0.05);
        } else {
          NBA.showToast('空位只可以放 K！');
        }
        sel = null;
        render();
        NBA.requestSaveProgress();
        checkAutoFinish();
        return;
      }
      const targetCard = col[cardIdx];
      if (!targetCard || !targetCard.up) return;

      if (sel) {
        if (sel.zone === 'tab' && sel.col === colIdx && sel.idx === cardIdx) {
          // Double-tap top tableau card -> auto-send to foundation (pushUndo BEFORE mutating!)
          if (cardIdx === col.length - 1 && canSendToFoundation(targetCard)) {
            pushUndo();
            found[targetCard.suit].push(col.pop());
            if (col.length > 0 && !col[col.length - 1].up) col[col.length - 1].up = true;
            moves++;
            NBA.playTone(640, 0.05);
            sel = null;
            render();
            NBA.requestSaveProgress();
            checkAutoFinish();
            return;
          }
          sel = null;
          render();
          return;
        }
        const moving = getSelectedCards(), destTop = col[col.length - 1];
        if (moving && destTop.red !== moving[0].red && destTop.rank === moving[0].rank + 1) {
          pushUndo();
          removeSelected();
          col.push(...moving);
          moves++;
          NBA.playTone(580, 0.05);
          sel = null;
          render();
          NBA.requestSaveProgress();
          checkAutoFinish();
          return;
        }
      }

      sel = { zone: 'tab', col: colIdx, idx: cardIdx };
      NBA.playTone(500, 0.04);
      render();
    }

    function getSelectedCards() {
      if (!sel) return null;
      if (sel.zone === 'waste') return waste.length ? [waste[waste.length - 1]] : null;
      if (sel.zone === 'found') return found[sel.idx].length ? [found[sel.idx][found[sel.idx].length - 1]] : null;
      if (sel.zone === 'tab') return tab[sel.col].slice(sel.idx);
      return null;
    }

    function removeSelected() {
      if (!sel) return;
      if (sel.zone === 'waste') waste.pop();
      else if (sel.zone === 'found') found[sel.idx].pop();
      else if (sel.zone === 'tab') {
        const col = tab[sel.col];
        col.splice(sel.idx);
        if (col.length > 0 && !col[col.length - 1].up) col[col.length - 1].up = true;
      }
    }

    function autoCollect(silent = false) {
      if (won) return;
      let canAny = (waste.length > 0 && canSendToFoundation(waste[waste.length - 1])) ||
        tab.some((col) => col.length > 0 && col[col.length - 1].up && canSendToFoundation(col[col.length - 1]));
      if (!canAny) {
        if (!silent) NBA.showToast('暫時無牌可以直接飛上去');
        return;
      }
      pushUndo();
      markStarted();
      let loop = true;
      while (loop) {
        loop = false;
        if (waste.length > 0 && canSendToFoundation(waste[waste.length - 1])) {
          const c = waste.pop();
          found[c.suit].push(c);
          moves++; loop = true;
        }
        for (const col of tab) {
          if (col.length > 0 && col[col.length - 1].up && canSendToFoundation(col[col.length - 1])) {
            const c = col.pop();
            found[c.suit].push(c);
            if (col.length > 0) col[col.length - 1].up = true;
            moves++; loop = true;
          }
        }
      }
      sel = null;
      NBA.playTone(680, 0.06);
      render();
      NBA.requestSaveProgress();
      checkWin();
    }

    function checkAutoFinish() {
      checkWin();
      if (won) return;
      const allRevealed = stock.length === 0 && waste.length === 0 && tab.every((col) => col.every((c) => c.up));
      if (allRevealed && !found.every((f) => f.length === 13)) {
        TimerManager.setTimeout(ID, () => autoCollect(true), 220);
      }
    }

    function checkWin() {
      if (won) return;
      if (found.every((f) => f.length === 13)) {
        won = true;
        TimerManager.clear(ID);
        if (counted) NBA.stats.gsol.played--;
        const isDraw3 = document.getElementById('sol-draw-mode').value === '3';
        NBA.recordResult(ID, true, { moves, draw3: isDraw3 });
        NBA.requestSaveProgress(true);
        NBA.showVictory('♠️', '紙牌接龍大功告成！', '四個花色全部由 A 疊到 K！', [
          [`${moves} 步`, '本局步數'],
          [`${NBA.stats.gsol.wins} 局`, '接龍過關數']
        ], newGame);
      }
    }

    function render() {
      document.getElementById('sol-moves').textContent = moves;
      const drawMode = parseInt(document.getElementById('sol-draw-mode').value, 10) || 1;
      let topHtml = `<div class="sol-slot" onclick="Solitaire.drawStock()">${stock.length ? `<div class="sol-card back"></div>` : '↻'}</div>`;

      if (drawMode === 3) {
        const shown = waste.slice(-3);
        topHtml += `<div class="sol-waste-fan">` + shown.map((w, i) => {
          const isTop = i === shown.length - 1;
          const isSel = isTop && sel && sel.zone === 'waste';
          return `<div class="sol-fan-card ${w.red ? 'red' : ''} ${isSel ? 'selected' : ''} ${isTop ? '' : 'dim'}" style="left:${i * 22}%;z-index:${i + 1};" ${isTop ? 'onclick="Solitaire.clickWaste()"' : ''}><div>${STD_RANKS[w.rank]}</div><div>${CARD_SUITS[w.suit]}</div></div>`;
        }).join('') + (shown.length === 0 ? `<div class="sol-slot" style="width:48%;height:100%;"></div>` : '') + `</div>`;
      } else {
        if (waste.length) {
          const w = waste[waste.length - 1], isSel = sel && sel.zone === 'waste';
          topHtml += `<div class="sol-slot" onclick="Solitaire.clickWaste()"><div class="sol-card ${w.red ? 'red' : ''} ${isSel ? 'selected' : ''}"><div>${STD_RANKS[w.rank]}</div><div>${CARD_SUITS[w.suit]}</div></div></div>`;
        } else {
          topHtml += `<div class="sol-slot"></div>`;
        }
        topHtml += `<div></div>`;
      }

      for (let f = 0; f < 4; f++) {
        const pile = found[f];
        const isSel = sel && sel.zone === 'found' && sel.idx === f;
        if (pile.length) {
          const c = pile[pile.length - 1];
          topHtml += `<div class="sol-slot" onclick="Solitaire.clickFound(${f})"><div class="sol-card ${c.red ? 'red' : ''} ${isSel ? 'selected' : ''}"><div>${STD_RANKS[c.rank]}</div><div>${CARD_SUITS[c.suit]}</div></div></div>`;
        } else {
          topHtml += `<div class="sol-slot" onclick="Solitaire.clickFound(${f})" style="color:${(f === 0 || f === 2) ? 'var(--card-red)' : 'var(--text-muted)'}">${CARD_SUITS[f]}</div>`;
        }
      }
      document.getElementById('sol-top').innerHTML = topHtml;

      document.getElementById('sol-tableau').innerHTML = tab.map((col, cIdx) => {
        if (col.length === 0) {
          return `<div class="sol-col" onclick="Solitaire.clickTab(${cIdx}, 0)"><div class="sol-slot" style="height:60px;">K</div></div>`;
        }
        let offset = 0;
        const stepUp = col.length > 9 ? 19 : 23;
        const cardsHtml = col.map((c, idx) => {
          const topPx = offset;
          offset += c.up ? stepUp : 10;
          const isSel = sel && sel.zone === 'tab' && sel.col === cIdx && idx >= sel.idx;
          if (!c.up) return `<div class="sol-tab-card back" style="top:${topPx}px;z-index:${idx + 1};"></div>`;
          return `<div class="sol-tab-card ${c.red ? 'red' : ''} ${isSel ? 'selected' : ''}" style="top:${topPx}px;z-index:${idx + 1};" onclick="event.stopPropagation();Solitaire.clickTab(${cIdx},${idx})"><div>${STD_RANKS[c.rank]}${CARD_SUITS[c.suit]}</div></div>`;
        }).join('');
        const colHeight = Math.max(290, offset + 64);
        return `<div class="sol-col" style="min-height:${colHeight}px;">${cardsHtml}</div>`;
      }).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '紙牌接龍',
      shortTitle: '♠️ 接龍',
      cat: 'poker',
      icon: '♠K',
      iconBg: 'rgba(16,185,129,0.16)',
      iconColor: 'var(--accent-emerald)',
      desc: '傳統單人 Klondike 接龍，依序歸位四花色',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, totalMoves: 0, bestMoves: null, draw3Wins: 0 },
      statRows: (s) => [{ name: '♠️ 紙牌接龍', m: [[s.played, '開局數'], [s.wins, '過關數'], [NBA.avgStr(s.totalMoves, s.wins, '步'), '平均步數'], [s.bestMoves !== null ? s.bestMoves + '步' : '--', '最少步數']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>將 52 張牌按同花色由 <strong>A → 2 → … → K</strong> 依序疊入右上角 4 個基礎花色區。</li>
        <li><strong>下方牌疊規則：</strong>7 棟牌必須<strong>紅黑梅花間竹、由大到小（K 到 A）</strong>疊放；空棟只可放 K 或以 K 為首的整疊牌。</li>
        <li><strong>快捷操作：</strong>雙擊最頂層單張牌會自動飛上基礎區；翻 3 張模式會扇形展開最近 3 張棄牌；必要時亦可將基礎區頂牌拉回下方牌疊。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>模式：
            <select id="sol-draw-mode" onchange="Solitaire.newGame()">
              <option value="1" selected>翻 1 張</option>
              <option value="3">翻 3 張</option>
            </select>
          </span>
          <span>步數：<strong id="sol-moves">0</strong></span>
          <div style="display:flex; gap:4px;">
            <button class="btn btn-secondary btn-sm" onclick="Solitaire.undo()">↩ 撤銷</button>
            <button class="btn btn-secondary btn-sm" onclick="Solitaire.autoCollect()">⚡ 收牌</button>
            <button class="btn btn-secondary btn-sm" onclick="Solitaire.newGame()">新局</button>
          </div>
        </div>
        <div class="sol-top" id="sol-top"></div>
        <div class="sol-tableau" id="sol-tableau"></div>`,
      init() { newGame(); },
      newGame,
      onLeave() { TimerManager.clear(ID); },
      serialize() {
        return (!won && moves > 0 && !found.every((f) => f.length === 13))
          ? { stock, waste, found, tab, moves, counted, mode: document.getElementById('sol-draw-mode').value }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('sol-draw-mode').value = d.mode || '1';
        stock = d.stock; waste = d.waste; found = d.found; tab = d.tab;
        moves = d.moves; counted = d.counted; won = false; sel = null; undoStack = [];
        render();
      }
    });

    return { newGame, undo, drawStock, clickWaste, clickFound, clickTab, autoCollect };
  })();

  /* ============================================================================
     4. FISHING (撲克釣魚)
  ============================================================================ */
  const Fishing = (() => {
    const ID = 'gfish';
    let cards = [], flipped = [], matchedCount = 0, moves = 0;
    let lock = false, peekUsed = false, counted = false, over = false;

    function newGame() {
      TimerManager.clear(ID);
      const total = parseInt(document.getElementById('fish-count').value, 10) || 16;
      const grid = document.getElementById('fish-grid');
      grid.className = `fish-grid g${total}`;
      let pool = [];
      if (total === 52) {
        pool = NBA.makeShuffledDeck();
      } else {
        const pairsNeeded = total / 2;
        const ranks = NBA.shuffleArr([0,1,2,3,4,5,6,7,8,9,10,11,12]).slice(0, pairsNeeded);
        ranks.forEach((r) => {
          const suits = NBA.shuffleArr([0, 1, 2, 3]);
          pool.push(
            { suit: suits[0], rank: r, red: suits[0] === 0 || suits[0] === 2 },
            { suit: suits[1], rank: r, red: suits[1] === 0 || suits[1] === 2 }
          );
        });
        pool = NBA.shuffleArr(pool);
      }
      cards = pool.map((c) => ({ ...c, flipped: false, matched: false }));
      flipped = []; matchedCount = 0; moves = 0; lock = false; peekUsed = false; counted = false; over = false;
      document.getElementById('fish-peek-btn').disabled = false;
      render();
      NBA.requestSaveProgress();
    }

    function peek() {
      if (lock || peekUsed || over) return;
      peekUsed = true;
      document.getElementById('fish-peek-btn').disabled = true;
      lock = true;
      flipped = [];
      cards.forEach((c) => { if (!c.matched) c.flipped = true; });
      NBA.playTone(600, 0.08);
      render();
      NBA.showToast('👀 偷瞄 2 秒記住牌位！');
      TimerManager.setTimeout(ID, () => {
        cards.forEach((c) => { if (!c.matched) c.flipped = false; });
        lock = false;
        render();
        NBA.requestSaveProgress();
      }, 2000);
    }

    function click(idx) {
      if (lock || over) return;
      const c = cards[idx];
      if (!c || c.flipped || c.matched) return;
      if (!counted) { counted = true; NBA.stats.gfish.played++; NBA.saveStats(); }
      c.flipped = true;
      flipped.push(idx);
      NBA.playTone(520, 0.04);
      render();

      if (flipped.length === 2) {
        moves++;
        const [i1, i2] = flipped;
        if (cards[i1].rank === cards[i2].rank) {
          cards[i1].matched = true;
          cards[i2].matched = true;
          flipped = [];
          matchedCount++;
          NBA.playTone(680, 0.07);
          render();
          const totalPairs = cards.length / 2;
          if (matchedCount === totalPairs) {
            over = true;
            NBA.stats.gfish.played--;
            if (!peekUsed) NBA.stats.gfish.noPeekWin = true;
            NBA.recordResult(ID, true, { moves, win52: cards.length === 52 });
            NBA.requestSaveProgress(true);
            NBA.showVictory('🎣', '全部撲克釣晒上嚟！', `成功配對 ${totalPairs} 對撲克牌！`, [
              [`${moves} 步`, '總翻牌次數'],
              [`${NBA.stats.gfish.wins} 局`, '釣魚過關數']
            ], newGame);
          } else {
            NBA.requestSaveProgress();
          }
        } else {
          lock = true;
          TimerManager.setTimeout(ID, () => {
            cards[i1].flipped = false;
            cards[i2].flipped = false;
            flipped = [];
            lock = false;
            render();
            NBA.requestSaveProgress();
          }, 680);
        }
      }
    }

    function render() {
      const totalPairs = cards.length / 2;
      document.getElementById('fish-pairs').textContent = `${matchedCount}/${totalPairs}`;
      document.getElementById('fish-moves').textContent = moves;
      document.getElementById('fish-grid').innerHTML = cards.map((c, i) => {
        if (c.matched) return `<div class="fish-card matched"><div class="rk">${STD_RANKS[c.rank]}</div><div class="st">${CARD_SUITS[c.suit]}</div></div>`;
        if (c.flipped) return `<div class="fish-card flipped ${c.red ? 'red' : ''}"><div class="rk">${STD_RANKS[c.rank]}</div><div class="st">${CARD_SUITS[c.suit]}</div></div>`;
        return `<div class="fish-card" onclick="Fishing.click(${i})"></div>`;
      }).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '撲克釣魚',
      shortTitle: '🎣 釣魚',
      cat: 'poker',
      icon: '🎣',
      iconBg: 'rgba(14,165,233,0.16)',
      iconColor: 'var(--accent-cyan-hi)',
      desc: '考驗瞬間記憶力，翻開並配對成雙撲克牌',
      hasDaily: false,
      defaultStats: { played: 0, wins: 0, totalMoves: 0, bestMoves: null, win52: false, noPeekWin: false },
      statRows: (s) => [{ name: '🎣 撲克釣魚', m: [[s.played, '開局數'], [s.wins, '過關數'], [NBA.avgStr(s.totalMoves, s.wins, '步'), '平均步數'], [s.bestMoves !== null ? s.bestMoves + '步' : '--', '最少步數']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>翻開蓋住嘅撲克牌，用最少步數配對晒全部撲克牌。</li>
        <li><strong>配對規則：</strong>每回合翻兩張牌，只要<strong>點數相同</strong>（唔計花色，例如 ♠7 配 ♥7）即算成功釣起並鎖定。</li>
        <li><strong>輔助功能：</strong>支援 16 / 24 / 52 張全副撲克；每局有一次「👁️ 偷瞄」可偷睇 2 秒（唔用偷瞄過關可解鎖「過目不忘」成就）。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>牌數：
            <select id="fish-count" onchange="Fishing.newGame()">
              <option value="16" selected>16 張（8對）</option>
              <option value="24">24 張（12對）</option>
              <option value="52">52 張（全副）</option>
            </select>
          </span>
          <span>配對：<strong id="fish-pairs">0/8</strong> · <strong id="fish-moves">0</strong>步</span>
          <div style="display:flex; gap:4px;">
            <button class="btn btn-secondary btn-sm" id="fish-peek-btn" onclick="Fishing.peek()">👁️ 偷瞄</button>
            <button class="btn btn-secondary btn-sm" onclick="Fishing.newGame()">重開</button>
          </div>
        </div>
        <div class="fish-grid g16" id="fish-grid"></div>`,
      init() { newGame(); },
      newGame,
      onLeave() {
        TimerManager.clear(ID);
        if (lock) {
          cards.forEach((c) => { if (!c.matched) c.flipped = false; });
          flipped = [];
          lock = false;
        }
      },
      serialize() {
        return (!over && moves > 0 && matchedCount < cards.length / 2)
          ? { cards: cards.map((c) => ({ ...c, flipped: false })), matchedCount, moves, peekUsed, counted, countVal: document.getElementById('fish-count').value }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        document.getElementById('fish-count').value = d.countVal || '16';
        document.getElementById('fish-grid').className = 'fish-grid g' + (d.countVal || '16');
        cards = d.cards.map((c) => ({ ...c, flipped: false }));
        matchedCount = d.matchedCount; moves = d.moves; peekUsed = d.peekUsed; counted = d.counted;
        flipped = []; lock = false; over = false;
        document.getElementById('fish-peek-btn').disabled = peekUsed;
        render();
      }
    });

    return { newGame, peek, click };
  })();

  /* ============================================================================
     5. 24 POINT (撲克 24 點)
  ============================================================================ */
  const Game24 = (() => {
    const ID = 'g24';
    function gcd(a, b) { return b === 0 ? Math.abs(a) : gcd(b, a % b); }
    class Frac {
      constructor(n, d = 1) {
        if (d === 0) throw new Error('Zero denominator');
        if (d < 0) { n = -n; d = -d; }
        const g = gcd(n, d) || 1;
        this.n = n / g; this.d = d / g;
      }
      add(o) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
      sub(o) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
      mul(o) { return new Frac(this.n * o.n, this.d * o.d); }
      div(o) { return o.n === 0 ? null : new Frac(this.n * o.d, this.d * o.n); }
      eq(val) { return this.d === 1 && this.n === val; }
      str() { return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`; }
    }

    function solve24(nums) {
      const items = nums.map((v) => ({ f: new Frac(v), expr: `${v}` }));
      function dfs(arr) {
        if (arr.length === 1) return arr[0].f.eq(24) ? arr[0].expr : null;
        for (let i = 0; i < arr.length; i++) {
          for (let j = 0; j < arr.length; j++) {
            if (i === j) continue;
            const rest = arr.filter((_, idx) => idx !== i && idx !== j), a = arr[i], b = arr[j];
            const ops = [
              { f: a.f.add(b.f), e: `(${a.expr} + ${b.expr})` },
              { f: a.f.sub(b.f), e: `(${a.expr} − ${b.expr})` },
              { f: a.f.mul(b.f), e: `(${a.expr} × ${b.expr})` },
              { f: a.f.div(b.f), e: `(${a.expr} ÷ ${b.expr})` }
            ];
            for (const op of ops) {
              if (op.f) {
                const res = dfs([...rest, { f: op.f, expr: op.e }]);
                if (res) return res;
              }
            }
          }
        }
        return null;
      }
      return dfs(items);
    }

    const RANKS24 = [
      { label: 'A', val: 1 }, { label: '2', val: 2 }, { label: '3', val: 3 }, { label: '4', val: 4 },
      { label: '5', val: 5 }, { label: '6', val: 6 }, { label: '7', val: 7 }, { label: '8', val: 8 },
      { label: '9', val: 9 }, { label: '10', val: 10 }, { label: 'J', val: 10 }, { label: 'Q', val: 10 }, { label: 'K', val: 10 }
    ];

    let initial = [], history = [], selIdx = null, selOp = null, solution = null;
    let over = false, hintUsed = false, isDailyMode = false;

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      const rng = isDailyMode ? NBA.getDailyRng('g24') : Math.random;
      const deck = [];
      CARD_SUITS.forEach((s, si) => RANKS24.forEach((r) => deck.push({ ...r, suit: s, red: si === 0 || si === 2 })));
      const picked = NBA.shuffleArr(deck, rng).slice(0, 4);
      initial = picked.map((c, idx) => ({ id: idx, f: new Frac(c.val), label: c.label, suit: c.suit, red: c.red, merged: false, expr: c.label }));
      solution = solve24(picked.map((c) => c.val));
      over = false; hintUsed = false;
      reset(true);
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日 24 點挑戰題！');
      }
    }

    function reset(silent = false) {
      if (over) return NBA.showToast('本題已結束，請撳「換牌」玩下一題');
      history = [initial.map((c) => ({ ...c }))];
      selIdx = null; selOp = null;
      document.getElementById('g24-hint').style.display = 'none';
      if (!silent) NBA.playTone(400, 0.05);
      render();
      NBA.requestSaveProgress();
    }

    function undo() {
      if (over) return NBA.showToast('本題已結束，請撳「換牌」玩下一題');
      if (history.length <= 1) return NBA.showToast('已經係最開頭嗰副牌');
      history.pop(); selIdx = null; selOp = null;
      NBA.playTone(360, 0.05);
      render();
      NBA.requestSaveProgress();
    }

    function finishWin(emoji, title, sub, isNoSol = false) {
      over = true;
      render();
      NBA.requestSaveProgress(true);

      const alreadyDailyDone = isDailyMode && DailyTracker.isDone(ID);
      if (alreadyDailyDone) {
        NBA.showVictory(emoji, title, sub + '（今日挑戰練習模式）', [
          [`${NBA.stats.g24.streak} 局`, '目前連贏'],
          [`${NBA.stats.g24.wins} 局`, '總過關數']
        ], () => newGame(false));
        return;
      }

      if (isDailyMode) DailyTracker.markDone(ID);
      NBA.recordResult(ID, true, { noSol: isNoSol && !hintUsed, noStreak: hintUsed });
      const extraNote = hintUsed ? '（使用過提示，不計連勝）' : (isDailyMode ? ' · ✅ 今日挑戰完成！' : '');
      NBA.showVictory(emoji, title, sub + extraNote, [
        [`${NBA.stats.g24.streak} 局`, '目前連贏'],
        [`${NBA.stats.g24.wins} 局`, '總過關數']
      ], () => newGame(false));
    }

    function selectCard(idx) {
      if (over) return;
      const curr = history[history.length - 1];
      if (selIdx === null) { selIdx = idx; NBA.playTone(520, 0.04); }
      else if (selIdx === idx) { selIdx = null; selOp = null; NBA.playTone(380, 0.04); }
      else if (selOp === null) { selIdx = idx; NBA.playTone(520, 0.04); }
      else {
        const a = curr[selIdx], b = curr[idx];
        let resF = null;
        const opSym = { '+': '+', '-': '−', '*': '×', '/': '÷' }[selOp];
        if (selOp === '+') resF = a.f.add(b.f);
        if (selOp === '-') resF = a.f.sub(b.f);
        if (selOp === '*') resF = a.f.mul(b.f);
        if (selOp === '/') resF = a.f.div(b.f);
        if (!resF) return NBA.showToast('唔可以除以 0 喎！');
        const next = []; let newMergedIdx = 0;
        curr.forEach((c, i) => {
          if (i === selIdx) {
            newMergedIdx = next.length;
            next.push({ id: `${i}-${idx}-${history.length}`, f: resF, label: resF.str(), suit: '', red: false, merged: true, expr: `(${a.expr}${opSym}${b.expr})` });
          } else if (i !== idx) next.push(c);
        });
        history.push(next);
        selIdx = next.length > 1 ? newMergedIdx : null;
        selOp = null;
        NBA.playTone(660, 0.06);
        render();
        NBA.requestSaveProgress();
        if (next.length === 1) {
          if (next[0].f.eq(24)) {
            finishWin('🃏', '搞掂！成功計出 24！', `算式：${next[0].expr}`);
          } else {
            NBA.showToast(`計出嚟係 ${next[0].f.str()}，唔係 24，撳「返轉頭一步」再試！`);
          }
        }
        return;
      }
      render();
    }

    function selectOp(op) {
      if (over) return;
      if (selIdx === null) return NBA.showToast('請先撳第一張牌');
      selOp = selOp === op ? null : op;
      NBA.playTone(580, 0.04);
      render();
    }

    function hint() {
      if (over) return;
      hintUsed = true;
      const box = document.getElementById('g24-hint');
      box.style.display = 'block';
      box.textContent = !solution
        ? '💡 貼士：呢副牌點計都湊唔到 24，係無解題！'
        : `💡 參考計法：${solution.slice(1, -1)} = 24（已使用提示，本題不計連勝）`;
      NBA.requestSaveProgress();
    }

    function declareNoSol() {
      if (over) return NBA.showToast('本題已結束，請撳「換牌」玩下一題');
      if (!solution) {
        finishWin('🎯', '好眼力！呢鋪真係無解！', '呢 4 張牌點組合都計唔到 24 點', true);
      } else {
        over = true;
        const alreadyDailyDone = isDailyMode && DailyTracker.isDone(ID);
        if (!alreadyDailyDone) NBA.recordResult(ID, false);
        const box = document.getElementById('g24-hint');
        box.style.display = 'block';
        box.textContent = `❌ 睇漏眼啦！本題其實有解：${solution.slice(1, -1)} = 24（請撳「換牌」開始下一題）`;
        render();
        NBA.requestSaveProgress(true);
        NBA.showToast('誤判無解，已公布答案，請撳「換牌」再戰！');
        NBA.playTone(200, 0.2, 'sawtooth');
      }
    }

    function render() {
      document.getElementById('g24-streak').textContent = NBA.stats.g24.streak;
      const curr = history[history.length - 1] || [];
      const preview = document.getElementById('g24-preview');
      if (over) {
        preview.textContent = '本題已結束，請撳右上「換牌」開始下一題';
      } else if (selIdx === null) {
        preview.textContent = isDailyMode ? '📅 今日挑戰 · 撳第一張牌開始計' : '撳第一張牌開始計';
      } else {
        preview.textContent = `已揀：${curr[selIdx].f.str()}  ${selOp ? { '+': '+', '-': '−', '*': '×', '/': '÷' }[selOp] : '[直接撳加減乘除]'}  ${selOp ? '[請揀第二張牌]' : ''}`;
      }
      document.querySelectorAll('.op-btn').forEach((b) => {
        b.classList.toggle('active', !over && b.dataset.op === selOp);
        b.disabled = over;
      });
      document.getElementById('g24-cards').innerHTML = curr.map((c, idx) => `
        <div class="poker-card ${c.red ? 'red' : ''} ${c.merged ? 'merged' : ''} ${selIdx === idx ? 'selected' : ''} ${over ? 'locked' : ''}" onclick="Game24.selectCard(${idx})">
          ${!c.merged ? `<div class="card-corner">${c.label}<br>${c.suit}</div>` : ''}
          <div class="card-main-val">${c.f.str()}</div>
          <div class="card-sub-val">${c.merged ? c.expr : `點數 ${c.f.n}`}</div>
        </div>
      `).join('');
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '撲克 24 點',
      shortTitle: '🃏 24點',
      cat: 'poker',
      icon: '24',
      iconBg: 'rgba(56,189,248,0.16)',
      iconColor: 'var(--accent-cyan-hi)',
      desc: '經典數學益智牌戲，運用四則運算湊出 24',
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, streak: 0, maxStreak: 0, noSolWins: 0 },
      statRows: (s) => [{ name: '🃏 撲克 24 點', m: [[s.played, '題數'], [s.wins, '答中'], [NBA.pctStr(s), '答中率'], [s.maxStreak, '最長連勝']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>運用 <code>+ − × ÷</code> 將 4 張撲克牌合併計算，最終得出 <strong>24</strong> 即勝。</li>
        <li><strong>點數規定：</strong>A 當 1，2～10 按牌面計，<strong>J、Q、K 全部當 10</strong>，完整支援分數運算（例如 <code>8 ÷ (3 − 8 ÷ 3) = 24</code>）。</li>
        <li><strong>無解判定與公平連勝：</strong>約兩成牌局無解，確認計唔到可撳「🚫 呢鋪無解」同樣算贏！使用提示或重玩已完成嘅今日挑戰唔會重複計連勝。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>連贏：<strong id="g24-streak" style="color:var(--accent-cyan-hi);">0</strong></span>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-secondary btn-sm" id="g24-daily-btn" onclick="Game24.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Game24.newGame(false)">換牌</button>
          </div>
        </div>
        <div class="expr-preview" id="g24-preview">撳第一張牌開始計</div>
        <div class="cards-grid-24" id="g24-cards"></div>
        <div class="ops-row">
          <button class="op-btn" data-op="+" onclick="Game24.selectOp('+')">+</button>
          <button class="op-btn" data-op="-" onclick="Game24.selectOp('-')">−</button>
          <button class="op-btn" data-op="*" onclick="Game24.selectOp('*')">×</button>
          <button class="op-btn" data-op="/" onclick="Game24.selectOp('/')">÷</button>
        </div>
        <div class="actions-row-24">
          <button class="btn btn-secondary" onclick="Game24.undo()">↩ 返轉頭一步</button>
          <button class="btn btn-secondary" onclick="Game24.reset()">🔄 由頭計過</button>
          <button class="btn btn-secondary" onclick="Game24.hint()">💡 睇下點計</button>
          <button class="btn btn-danger" onclick="Game24.declareNoSol()">🚫 呢鋪無解</button>
        </div>
        <div class="hint-box" id="g24-hint"></div>`,
      init() { newGame(false); },
      newGame,
      serialize() {
        return (!over && history.length > 1)
          ? {
              initial: initial.map((c) => ({ ...c, fn: c.f.n, fd: c.f.d })),
              history: history.map((st) => st.map((c) => ({ ...c, fn: c.f.n, fd: c.f.d }))),
              hintUsed, isDailyMode
            }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        initial = d.initial.map((c) => ({ ...c, f: new Frac(c.fn, c.fd) }));
        history = d.history.map((st) => st.map((c) => ({ ...c, f: new Frac(c.fn, c.fd) })));
        solution = solve24(initial.map((c) => c.f.n));
        hintUsed = Boolean(d.hintUsed);
        isDailyMode = Boolean(d.isDailyMode);
        over = false; selIdx = null; selOp = null;
        render();
      }
    });

    return { newGame, reset, undo, selectCard, selectOp, hint, declareNoSol };
  })();

  /* ============================================================================
     6. PYRAMID SOLITAIRE (金字塔接龍 - NEW!)
  ============================================================================ */
  const Pyramid = (() => {
    const ID = 'gpyr';
    let pyr = []; // 7 rows: pyr[r][c] = card | null
    let stock = [], waste = [], passesLeft = 2;
    let sel = null, hintPair = [], moves = 0, counted = false, over = false, isDailyMode = false;
    let undoStack = [];

    const val = (c) => c.rank + 1; // A=1 .. K=13

    function pushUndo() {
      undoStack.push(JSON.stringify({ pyr, stock, waste, passesLeft, moves }));
      if (undoStack.length > 40) undoStack.shift();
    }

    function undo() {
      if (over) return NBA.showToast('本局已經完成，撳「新局」再玩！');
      if (!undoStack.length) return NBA.showToast('無得再返轉頭啦');
      const p = JSON.parse(undoStack.pop());
      pyr = p.pyr; stock = p.stock; waste = p.waste; passesLeft = p.passesLeft; moves = p.moves;
      sel = null; hintPair = [];
      NBA.playTone(360, 0.04);
      render();
      NBA.requestSaveProgress();
    }

    function newGame(isDaily = false) {
      isDailyMode = Boolean(isDaily);
      const rng = isDailyMode ? NBA.getDailyRng('gpyr') : Math.random;
      const deck = NBA.makeShuffledDeck(rng);
      pyr = [];
      let ptr = 0;
      for (let r = 0; r < 7; r++) {
        const row = [];
        for (let c = 0; c <= r; c++) row.push(deck[ptr++]);
        pyr.push(row);
      }
      stock = deck.slice(ptr);
      waste = [];
      passesLeft = 2;
      sel = null; hintPair = []; moves = 0; counted = false; over = false; undoStack = [];
      render();
      NBA.requestSaveProgress();
      if (isDailyMode) {
        NBA.showToast(DailyTracker.isDone(ID) ? '✅ 今日挑戰已完成（練習模式）' : '📅 已載入今日金字塔挑戰！');
      }
    }

    function markStarted() {
      if (!counted) { counted = true; NBA.stats.gpyr.played++; NBA.saveStats(); }
    }

    function isExposed(r, c) {
      if (!pyr[r][c]) return false;
      if (r === 6) return true;
      return !pyr[r + 1][c] && !pyr[r + 1][c + 1];
    }

    function getCardAt(loc) {
      if (!loc) return null;
      if (loc.zone === 'pyr') return pyr[loc.r][loc.c];
      if (loc.zone === 'waste') return waste.length ? waste[waste.length - 1] : null;
      if (loc.zone === 'stock') return stock.length ? stock[stock.length - 1] : null;
      return null;
    }

    function removeLoc(loc) {
      if (loc.zone === 'pyr') pyr[loc.r][loc.c] = null;
      else if (loc.zone === 'waste') waste.pop();
      else if (loc.zone === 'stock') stock.pop();
    }

    function sameLoc(a, b) {
      return a && b && a.zone === b.zone && a.r === b.r && a.c === b.c;
    }

    function countRemaining() {
      let n = 0;
      for (let r = 0; r < 7; r++) for (let c = 0; c <= r; c++) if (pyr[r][c]) n++;
      return n;
    }

    function clickCard(zone, r = -1, c = -1) {
      if (over) return;
      if (zone === 'pyr' && !isExposed(r, c)) return NBA.showToast('呢張牌仲俾下層壓住！');
      const loc = { zone, r, c };
      const card = getCardAt(loc);
      if (!card) return;
      hintPair = [];
      markStarted();

      // K = 13 clears immediately with 1 click!
      if (val(card) === 13) {
        pushUndo();
        removeLoc(loc);
        sel = null;
        moves++;
        NBA.playTone(680, 0.06);
        render();
        NBA.requestSaveProgress();
        checkWin();
        return;
      }

      if (!sel) {
        sel = loc;
        NBA.playTone(500, 0.04);
        render();
        return;
      }

      if (sameLoc(sel, loc)) {
        sel = null;
        NBA.playTone(380, 0.03);
        render();
        return;
      }

      const prevCard = getCardAt(sel);
      if (prevCard && val(prevCard) + val(card) === 13) {
        pushUndo();
        removeLoc(sel);
        removeLoc(loc);
        sel = null;
        moves++;
        NBA.playTone(680, 0.07);
        render();
        NBA.requestSaveProgress();
        checkWin();
      } else {
        sel = loc;
        NBA.playTone(460, 0.04);
        render();
      }
    }

    function drawStock() {
      if (over) return;
      hintPair = [];
      if (stock.length > 0) {
        pushUndo();
        markStarted();
        waste.push(stock.pop());
        sel = null;
        moves++;
        NBA.playTone(440, 0.04);
        render();
        NBA.requestSaveProgress();
      } else if (waste.length > 0 && passesLeft > 0) {
        pushUndo();
        stock = waste.reverse();
        waste = [];
        passesLeft--;
        sel = null;
        moves++;
        NBA.playTone(480, 0.05);
        NBA.showToast(`已重翻牌庫（剩餘翻庫次數：${passesLeft}）`);
        render();
        NBA.requestSaveProgress();
      } else {
        NBA.showToast('牌庫已經用晒啦！可以撤銷或開新局');
      }
    }

    function hint() {
      if (over) return;
      const avail = [];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c <= r; c++) {
          if (isExposed(r, c)) avail.push({ zone: 'pyr', r, c, card: pyr[r][c] });
        }
      }
      if (waste.length) avail.push({ zone: 'waste', r: -1, c: -1, card: waste[waste.length - 1] });

      // Look for K first
      const king = avail.find((a) => val(a.card) === 13);
      if (king) {
        hintPair = [king];
        NBA.playTone(580, 0.05);
        render();
        return NBA.showToast('💡 K (13點) 可以單擊直接消除！');
      }
      // Look for any pair summing to 13 (prefer pyramid-pyramid)
      for (let i = 0; i < avail.length; i++) {
        for (let j = i + 1; j < avail.length; j++) {
          if (val(avail[i].card) + val(avail[j].card) === 13) {
            hintPair = [avail[i], avail[j]];
            NBA.playTone(580, 0.05);
            render();
            return NBA.showToast(`💡 可配對：${STD_RANKS[avail[i].card.rank]} + ${STD_RANKS[avail[j].card.rank]} = 13`);
          }
        }
      }
      if (stock.length > 0 || (waste.length > 0 && passesLeft > 0)) {
        NBA.showToast('💡 牌面暫無 13 點組合，請翻開下方牌庫！');
      } else {
        NBA.showToast('💡 已經無合法配對，建議按「↩ 撤銷」或「新局」');
      }
    }

    function checkWin() {
      if (over) return;
      if (countRemaining() === 0) {
        over = true;
        NBA.requestSaveProgress(true);
        const alreadyDaily = isDailyMode && DailyTracker.isDone(ID);
        if (!alreadyDaily) {
          if (isDailyMode) DailyTracker.markDone(ID);
          if (counted) NBA.stats.gpyr.played--;
          NBA.recordResult(ID, true, { moves });
        }
        NBA.showVictory('🔺', '金字塔清空晒！', isDailyMode && !alreadyDaily ? '今日金字塔挑戰大成功！' : '所有 28 張金字塔牌已成功配對消除！', [
          [`${moves} 步`, '本局步數'],
          [`${NBA.stats.gpyr.wins} 局`, '金字塔過關數']
        ], () => newGame(false));
      }
    }

    function isHinted(zone, r = -1, c = -1) {
      return hintPair.some((h) => h.zone === zone && h.r === r && h.c === c);
    }

    function render() {
      document.getElementById('pyr-rem').textContent = countRemaining();
      document.getElementById('pyr-moves').textContent = moves;
      const board = document.getElementById('pyr-board');
      board.innerHTML = pyr.map((row, r) => `
        <div class="pyr-row" style="z-index:${r + 1};">
          ${row.map((card, c) => {
            if (!card) return `<div class="pyr-card empty"></div>`;
            const exp = isExposed(r, c);
            const isSel = sel && sel.zone === 'pyr' && sel.r === r && sel.c === c;
            const isH = isHinted('pyr', r, c);
            return `
              <div class="pyr-card ${card.red ? 'red' : ''} ${exp ? 'exposed' : 'covered'} ${isSel ? 'selected' : ''} ${isH ? 'hint-glow' : ''}" onclick="Pyramid.clickCard('pyr',${r},${c})">
                <span class="val-dot">${val(card)}</span>
                <div class="rk">${STD_RANKS[card.rank]}</div>
                <div class="st">${CARD_SUITS[card.suit]}</div>
              </div>
            `;
          }).join('')}
        </div>
      `).join('');

      const stockEl = document.getElementById('pyr-stock');
      const wasteEl = document.getElementById('pyr-waste');
      document.getElementById('pyr-stock-lbl').textContent = `牌庫 (${stock.length} · 翻${passesLeft}次)`;
      stockEl.innerHTML = stock.length
        ? `<div class="sol-card back"></div>`
        : (waste.length && passesLeft > 0 ? '↻' : '空');

      if (waste.length) {
        const w = waste[waste.length - 1];
        const isSel = sel && sel.zone === 'waste';
        const isH = isHinted('waste');
        wasteEl.innerHTML = `
          <div class="pyr-card exposed ${w.red ? 'red' : ''} ${isSel ? 'selected' : ''} ${isH ? 'hint-glow' : ''}" onclick="Pyramid.clickCard('waste')">
            <span class="val-dot">${val(w)}</span>
            <div class="rk">${STD_RANKS[w.rank]}</div>
            <div class="st">${CARD_SUITS[w.suit]}</div>
          </div>
        `;
      } else {
        wasteEl.innerHTML = '棄牌';
      }
    }

    NBA.GameRegistry.register({
      id: ID,
      title: '金字塔接龍',
      shortTitle: '🔺 金字塔',
      cat: 'poker',
      icon: '🔺',
      iconBg: 'rgba(245,158,11,0.16)',
      iconColor: 'var(--accent-amber)',
      desc: '湊合兩張牌相加 13 點消除，逐層清空 28 張金字塔牌山',
      isNew: true,
      hasDaily: true,
      defaultStats: { played: 0, wins: 0, totalMoves: 0, bestMoves: null },
      statRows: (s) => [{ name: '🔺 金字塔接龍', m: [[s.played, '開局數'], [s.wins, '過關數'], [NBA.avgStr(s.totalMoves, s.wins, '步'), '平均步數'], [s.bestMoves !== null ? s.bestMoves + '步' : '--', '最少步數']] }],
      rules: `<ul class="rule-list">
        <li><strong>過關目標：</strong>將 7 層共 28 張金字塔牌山全部消除即勝。</li>
        <li><strong>湊 13 消除規則：</strong>點選兩張<strong>未被下層壓住</strong>嘅牌（包括棄牌頂牌），只要點數相加等於 <strong>13</strong> 即可消除（<code>A=1, J=11, Q=12, K=13</code>）。</li>
        <li><strong>K 單擊秒消：</strong>任何露出嘅 <strong>K（13 點）</strong>只需按一下就會直接消除。</li>
        <li><strong>翻牌庫：</strong>點擊牌庫翻出新牌配對，牌庫用完可重翻最多 2 次。</li>
      </ul>`,
      panelHtml: `
        <div class="status-strip">
          <span>牌山剩：<strong id="pyr-rem" style="color:var(--accent-amber);">28</strong> · <strong id="pyr-moves">0</strong>步</span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-secondary btn-sm" id="gpyr-daily-btn" onclick="Pyramid.newGame(true)">📅 今日</button>
            <button class="btn btn-secondary btn-sm" onclick="Pyramid.newGame(false)">新局</button>
          </div>
        </div>
        <div class="pyr-board" id="pyr-board"></div>
        <div class="pyr-dock">
          <div class="pyr-pile-wrap">
            <div class="pyr-pile" id="pyr-stock" onclick="Pyramid.drawStock()"></div>
            <div class="pyr-pile-lbl" id="pyr-stock-lbl">牌庫</div>
          </div>
          <div class="pyr-pile-wrap">
            <div class="pyr-pile" id="pyr-waste"></div>
            <div class="pyr-pile-lbl">棄牌頂</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <button class="btn btn-secondary btn-sm" onclick="Pyramid.hint()">💡 提示配對</button>
            <button class="btn btn-secondary btn-sm" onclick="Pyramid.undo()">↩ 撤銷一步</button>
          </div>
        </div>
        <p class="helper-tip">A=1, J=11, Q=12, K=13（單擊 K 直接消除；其餘兩張湊 13 消除）</p>`,
      init() { newGame(false); },
      newGame,
      serialize() {
        return (!over && moves > 0 && countRemaining() > 0)
          ? { pyr, stock, waste, passesLeft, moves, counted, isDailyMode }
          : null;
      },
      deserialize(d) {
        if (!d) return;
        pyr = d.pyr; stock = d.stock; waste = d.waste; passesLeft = d.passesLeft;
        moves = d.moves; counted = d.counted; isDailyMode = Boolean(d.isDailyMode);
        sel = null; hintPair = []; over = false; undoStack = [];
        render();
      }
    });

    return { newGame, undo, clickCard, drawStock, hint };
  })();

  global.Big2 = Big2;
  global.Hearts = Hearts;
  global.Solitaire = Solitaire;
  global.Fishing = Fishing;
  global.Game24 = Game24;
  global.Pyramid = Pyramid;
})(window);
