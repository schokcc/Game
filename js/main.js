/* ==================== APP SHELL, NAVIGATION, BOOT & SW ==================== */
(function (global) {
  'use strict';
  const NBA = global.NBA;
  const { GameRegistry, DailyTracker } = NBA;

  let currentCat = 'all';

  function mountShellFromRegistry() {
    const allGames = GameRegistry.all();
    const counts = {
      all: allGames.length,
      poker: GameRegistry.byCategory('poker').length,
      logic: GameRegistry.byCategory('logic').length,
      arcade: GameRegistry.byCategory('arcade').length
    };

    const filterTabs = document.getElementById('filterTabs');
    filterTabs.innerHTML = `
      <button class="filter-tab active" data-cat="all" onclick="App.filterHub('all')">全部 (${counts.all})</button>
      <button class="filter-tab" data-cat="poker" onclick="App.filterHub('poker')">🃏 撲克 (${counts.poker})</button>
      <button class="filter-tab" data-cat="logic" onclick="App.filterHub('logic')">🧠 邏輯 (${counts.logic})</button>
      <button class="filter-tab" data-cat="arcade" onclick="App.filterHub('arcade')">♟️ 棋藝 (${counts.arcade})</button>
    `;

    const hubGrid = document.getElementById('hubGrid');
    hubGrid.innerHTML = allGames.map((g) => `
      <button type="button" class="hub-card" data-cat="${g.cat}" onclick="App.launchGame('${g.id}')">
        <div>
          <div class="hub-card-top-row">
            <div class="hub-card-head">
              <div class="hub-icon" style="background:${g.iconBg}; color:${g.iconColor};">${g.icon}</div>
              <h2>${NBA.escapeHtml(g.title)}</h2>
            </div>
            ${g.isNew ? '<span class="new-tag">NEW</span>' : ''}
          </div>
          <p>${NBA.escapeHtml(g.desc)}</p>
        </div>
        <div class="hub-badges">
          <span class="in-progress-dot" id="prog-${g.id}">進行中</span>
          ${g.hasDaily ? `<span class="daily-badge" id="daily-badge-${g.id}">📅 今日挑戰</span>` : ''}
        </div>
      </button>
    `).join('');

    const qs = document.getElementById('quickSwitcher');
    qs.innerHTML = allGames.map((g) => `
      <button type="button" class="qs-pill" data-game="${g.id}" onclick="App.launchGame('${g.id}')">${NBA.escapeHtml(g.shortTitle)}</button>
    `).join('');

    const panelsHost = document.getElementById('gamePanelsHost');
    panelsHost.innerHTML = allGames.map((g) => `
      <div class="game-panel" id="panel-${g.id}">${g.panelHtml}</div>
    `).join('');
  }

  function leaveCurrentGame() {
    if (!NBA.activeGame) return;
    const prev = GameRegistry.get(NBA.activeGame);
    if (prev && prev.onLeave) prev.onLeave();
    NBA.activeGame = null;
  }

  function filterHub(cat) {
    currentCat = cat;
    document.querySelectorAll('#filterTabs .filter-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.cat === cat);
    });
    document.querySelectorAll('#hubGrid .hub-card').forEach((c) => {
      c.classList.toggle('hidden', cat !== 'all' && c.dataset.cat !== cat);
    });
    NBA.playTone(460, 0.04, 'sine', 0);
  }

  function goHome() {
    leaveCurrentGame();
    NBA.saveAllProgressNow();
    DailyTracker.refreshUI();
    document.getElementById('hubView').style.display = 'flex';
    document.getElementById('statsView').style.display = 'none';
    document.getElementById('gameView').style.display = 'none';
    document.getElementById('hubHeaderLeft').style.display = 'flex';
    document.getElementById('subHeaderLeft').style.display = 'none';
    document.getElementById('helpBtn').style.display = 'none';
    document.getElementById('statsBtn').style.display = 'inline-flex';
    document.getElementById('updateBtn').style.display = 'inline-flex';
    NBA.playTone(380, 0.05, 'sine', 0);
  }

  function switchStatsSubTab(tab) {
    const isAch = tab === 'ach';
    document.getElementById('subtab-ach-btn').classList.toggle('active', isAch);
    document.getElementById('subtab-data-btn').classList.toggle('active', !isAch);
    document.getElementById('statsSubAch').style.display = isAch ? 'flex' : 'none';
    document.getElementById('statsSubData').style.display = isAch ? 'none' : 'flex';
    NBA.playTone(460, 0.04, 'sine', 0);
  }

  function openStatsView() {
    leaveCurrentGame();
    NBA.saveAllProgressNow();
    NBA.renderStatsView();
    document.getElementById('hubView').style.display = 'none';
    document.getElementById('gameView').style.display = 'none';
    document.getElementById('statsView').style.display = 'flex';
    document.getElementById('hubHeaderLeft').style.display = 'none';
    document.getElementById('subHeaderLeft').style.display = 'flex';
    document.getElementById('currentSubTitle').textContent = '🏆 成就與統計';
    document.getElementById('helpBtn').style.display = 'none';
    document.getElementById('statsBtn').style.display = 'none';
    document.getElementById('updateBtn').style.display = 'none';
    NBA.playTone(520, 0.05, 'sine', 0);
  }

  function launchGame(id, silent = false) {
    const game = GameRegistry.get(id);
    if (!game) return;
    if (NBA.activeGame && NBA.activeGame !== id) {
      const prev = GameRegistry.get(NBA.activeGame);
      if (prev && prev.onLeave) prev.onLeave();
    }
    NBA.activeGame = id;

    document.getElementById('hubView').style.display = 'none';
    document.getElementById('statsView').style.display = 'none';
    document.getElementById('gameView').style.display = 'flex';
    document.getElementById('hubHeaderLeft').style.display = 'none';
    document.getElementById('subHeaderLeft').style.display = 'flex';
    document.getElementById('currentSubTitle').textContent = game.title;
    document.getElementById('helpBtn').style.display = 'inline-flex';
    document.getElementById('statsBtn').style.display = 'inline-flex';
    document.getElementById('updateBtn').style.display = 'none';

    document.querySelectorAll('.qs-pill').forEach((p) => {
      const match = p.dataset.game === id;
      p.classList.toggle('active', match);
      if (match) p.scrollIntoView({ behavior: silent ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    });
    document.querySelectorAll('.game-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'panel-' + id);
    });

    if (game.onEnter) game.onEnter();
    DailyTracker.refreshUI();
    NBA.requestSaveProgress();
    if (!silent) NBA.playTone(500, 0.05, 'sine', 0);
  }

  /* ---------- Keyboard Routing ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.key === 'Escape') {
      NBA.closeRules();
      return;
    }
    if (!NBA.activeGame) return;
    const g = GameRegistry.get(NBA.activeGame);
    if (g && g.onKeyDown) g.onKeyDown(e);
  });

  /* ---------- Safe Boot & Progress Restoration ---------- */
  function boot() {
    NBA.setBooting(true);
    NBA.applyTheme();
    document.getElementById('soundBtn').textContent = NBA.soundOn ? '🔊' : '🔇';

    // 1. Initialize stats & mount dynamic DOM shell
    NBA.initStats();
    mountShellFromRegistry();

    // 2. Snapshot saved progress BEFORE any game init runs! (Fixes auto-save overwrite bug!)
    const saved = NBA.safeGet(NBA.SAVE_KEY, null);

    // 3. Initialize all registered games cleanly (isBooting=true blocks save overwrites, activeGame=null blocks background AI)
    GameRegistry.all().forEach((g) => {
      try { if (g.init) g.init(); } catch (e) {}
    });

    // 4. Restore any previously in-progress games
    if (saved && typeof saved === 'object') {
      GameRegistry.all().forEach((g) => {
        if (saved[g.id] && g.deserialize) {
          try { g.deserialize(saved[g.id]); } catch (e) {}
        }
      });
    }

    // 5. Boot complete -> unlock auto-save & refresh UI badges
    NBA.setBooting(false);
    NBA.updateInProgressBadges(saved || {});
    DailyTracker.refreshUI();

    if (saved && saved.activeGame && GameRegistry.get(saved.activeGame)) {
      launchGame(saved.activeGame, true);
      if (saved[saved.activeGame]) {
        NBA.showToast('🔄 已自動恢復上次未完成進度');
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) NBA.saveAllProgressNow();
  });
  window.addEventListener('pagehide', () => NBA.saveAllProgressNow());

  /* ---------- Service Worker & Clean Update ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  async function forceUpdateApp() {
    NBA.saveAllProgressNow();
    if (!navigator.onLine) {
      NBA.showToast('目前無網絡，正使用本機離線版本');
      return;
    }
    NBA.showToast('正在檢查並更新至最新版本...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
      }
      window.setTimeout(() => location.reload(), 350);
    } catch (e) {
      location.reload();
    }
  }

  global.App = { filterHub, goHome, switchStatsSubTab, openStatsView, launchGame, forceUpdateApp };
  boot();
})(window);
