/* ==================== CORE ENGINE: REGISTRY, TIMERS, STORAGE, STATS, DAILY, AUDIO ==================== */
(function (global) {
  'use strict';

  /* ---------- Safe Storage ---------- */
  const memStore = Object.create(null);
  function safeGet(k, def) {
    try {
      const v = localStorage.getItem(k);
      return v !== null ? JSON.parse(v) : def;
    } catch (e) {
      return k in memStore ? memStore[k] : def;
    }
  }
  function safeSet(k, v) {
    memStore[k] = v;
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }

  /* ---------- HTML Escaping ---------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------- Centralized Timer Manager ---------- */
  const TimerManager = {
    _timeouts: Object.create(null),
    _intervals: Object.create(null),

    setTimeout(gameId, fn, ms) {
      const id = window.setTimeout(() => {
        if (this._timeouts[gameId]) this._timeouts[gameId].delete(id);
        fn();
      }, ms);
      if (!this._timeouts[gameId]) this._timeouts[gameId] = new Set();
      this._timeouts[gameId].add(id);
      return id;
    },

    setInterval(gameId, fn, ms) {
      const id = window.setInterval(fn, ms);
      if (!this._intervals[gameId]) this._intervals[gameId] = new Set();
      this._intervals[gameId].add(id);
      return id;
    },

    clearTimeouts(gameId) {
      if (this._timeouts[gameId]) {
        this._timeouts[gameId].forEach((id) => window.clearTimeout(id));
        this._timeouts[gameId].clear();
      }
    },

    clearIntervals(gameId) {
      if (this._intervals[gameId]) {
        this._intervals[gameId].forEach((id) => window.clearInterval(id));
        this._intervals[gameId].clear();
      }
    },

    clear(gameId) {
      this.clearTimeouts(gameId);
      this.clearIntervals(gameId);
    }
  };

  /* ---------- Game Registry ---------- */
  const GameRegistry = {
    _list: [],
    _map: Object.create(null),

    register(def) {
      if (!def || !def.id) throw new Error('GameRegistry.register requires an id');
      if (this._map[def.id]) return def;
      this._list.push(def);
      this._map[def.id] = def;
      return def;
    },

    get(id) { return this._map[id] || null; },
    all() { return this._list; },
    byCategory(cat) {
      return cat === 'all' ? this._list : this._list.filter((g) => g.cat === cat);
    }
  };

  /* ---------- Shared RNG & Deck Helpers ---------- */
  const CARD_SUITS = ['♦', '♣', '♥', '♠'];
  const BIG2_RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const STD_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const SEAT_NAMES = ['你', '下家 (電腦B)', '對家 (電腦C)', '上家 (電腦D)'];

  function getTodayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function getDailyRng(saltStr) {
    const key = `${getTodayKey()}-${saltStr}`;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h += 0x6D2B79F5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleArr(arr, rng = Math.random) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeShuffledDeck(rng = Math.random) {
    const d = [];
    for (let s = 0; s < 4; s++) {
      for (let r = 0; r < 13; r++) {
        d.push({ suit: s, rank: r, red: s === 0 || s === 2 });
      }
    }
    return shuffleArr(d, rng);
  }

  /* ---------- Daily Challenge Tracker ---------- */
  const DAILY_KEY = 'nba_daily_hk_v1';
  let dailyStore = safeGet(DAILY_KEY, { days: {}, totalCompleted: 0 });
  if (!dailyStore || typeof dailyStore !== 'object' || !dailyStore.days) {
    dailyStore = { days: {}, totalCompleted: 0 };
  }

  const DailyTracker = {
    isDone(gameId) {
      const t = getTodayKey();
      return Boolean(dailyStore.days[t] && dailyStore.days[t][gameId]);
    },

    markDone(gameId) {
      const t = getTodayKey();
      if (!dailyStore.days[t]) dailyStore.days[t] = {};
      if (dailyStore.days[t][gameId]) return false;
      dailyStore.days[t][gameId] = true;
      dailyStore.totalCompleted = (dailyStore.totalCompleted || 0) + 1;
      // Keep only last 45 days to avoid unbounded storage growth
      const keys = Object.keys(dailyStore.days).sort();
      while (keys.length > 45) {
        delete dailyStore.days[keys.shift()];
      }
      safeSet(DAILY_KEY, dailyStore);
      this.refreshUI();
      checkNewAchievements();
      return true;
    },

    todayCount() {
      const t = getTodayKey();
      const map = dailyStore.days[t] || {};
      return GameRegistry.all().filter((g) => g.hasDaily && map[g.id]).length;
    },

    totalDailyGames() {
      return GameRegistry.all().filter((g) => g.hasDaily).length;
    },

    totalAllTime() {
      return dailyStore.totalCompleted || 0;
    },

    exportData() {
      return dailyStore;
    },

    importData(raw) {
      if (!raw || typeof raw !== 'object') return;
      const cleanDays = {};
      if (raw.days && typeof raw.days === 'object') {
        Object.keys(raw.days).slice(-45).forEach((day) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(day) && raw.days[day] && typeof raw.days[day] === 'object') {
            cleanDays[day] = {};
            Object.keys(raw.days[day]).forEach((gid) => {
              if (GameRegistry.get(gid) && raw.days[day][gid] === true) {
                cleanDays[day][gid] = true;
              }
            });
          }
        });
      }
      const total = Number.isFinite(raw.totalCompleted) && raw.totalCompleted >= 0 ? Math.floor(raw.totalCompleted) : 0;
      dailyStore = { days: cleanDays, totalCompleted: total };
      safeSet(DAILY_KEY, dailyStore);
      this.refreshUI();
    },

    reset() {
      dailyStore = { days: {}, totalCompleted: 0 };
      safeSet(DAILY_KEY, dailyStore);
      this.refreshUI();
    },

    refreshUI() {
      const done = this.todayCount();
      const total = this.totalDailyGames();
      const pill = document.getElementById('dailySummaryPill');
      if (pill) {
        pill.textContent = done >= total && total > 0 ? `🎉 今日全清 (${done}/${total})` : `今日完成 ${done} / ${total}`;
        pill.classList.toggle('all-done', done >= total && total > 0);
      }
      GameRegistry.all().forEach((g) => {
        if (!g.hasDaily) return;
        const isDone = this.isDone(g.id);
        const badge = document.getElementById('daily-badge-' + g.id);
        if (badge) {
          badge.classList.toggle('done', isDone);
          badge.textContent = isDone ? '✅ 今日已清' : '📅 今日挑戰';
        }
        const btn = document.getElementById(g.id + '-daily-btn');
        if (btn) {
          btn.textContent = isDone ? '✅ 今日已清' : '📅 今日';
          btn.classList.toggle('btn-daily-done', isDone);
        }
      });
    }
  };

  /* ---------- Stats & 60 Achievements Engine ---------- */
  const STATS_KEY = 'nba_stats_hk_v5';
  const LEGACY_STATS_KEY = 'nba_stats_hk_v4';
  const UNLOCKED_KEY = 'nba_ach_seen_v5';

  function createDefaultStats() {
    const obj = {};
    GameRegistry.all().forEach((g) => {
      obj[g.id] = { ...g.defaultStats };
    });
    return obj;
  }

  let stats = {};
  let seenUnlocked = new Set();

  function initStats() {
    const def = createDefaultStats();
    const savedV5 = safeGet(STATS_KEY, null);
    const legacyV4 = savedV5 ? null : safeGet(LEGACY_STATS_KEY, null);
    const source = savedV5 || legacyV4 || {};
    stats = {};
    Object.keys(def).forEach((k) => {
      stats[k] = sanitizeGameStats(def[k], source[k]);
    });
    safeSet(STATS_KEY, stats);

    // Initialize seen achievements silently on first boot if migrating
    const storedSeen = safeGet(UNLOCKED_KEY, null);
    if (Array.isArray(storedSeen)) {
      seenUnlocked = new Set(storedSeen);
    } else {
      seenUnlocked = new Set(ACHIEVEMENTS.filter((a) => a.check(stats)).map((a) => a.id));
      safeSet(UNLOCKED_KEY, [...seenUnlocked]);
    }
  }

  function sanitizeGameStats(schema, incoming) {
    const out = { ...schema };
    if (!incoming || typeof incoming !== 'object') return out;
    Object.keys(schema).forEach((field) => {
      if (!(field in incoming)) return;
      const expected = schema[field];
      const val = incoming[field];
      if (typeof expected === 'boolean') {
        out[field] = Boolean(val);
      } else if (expected === null) {
        out[field] = (typeof val === 'number' && Number.isFinite(val)) ? val : null;
      } else if (typeof expected === 'number') {
        out[field] = (typeof val === 'number' && Number.isFinite(val) && val >= 0) ? val : expected;
      }
    });
    return out;
  }

  function saveStats() {
    safeSet(STATS_KEY, stats);
    checkNewAchievements();
  }

  const ACHIEVEMENTS = [
    // Original 40 achievements (preserved)
    { id: 'first_win', icon: '🌱', title: '初試啼聲', desc: '贏出任意 1 局遊戲', check: (s) => Object.values(s).some((g) => g.wins >= 1) },
    { id: 'all_rounder', icon: '👑', title: '全能玩家', desc: '經典 10 款遊戲全部至少贏過 1 次', check: (s) => ['gbig2','ghearts','gsol','gfish','g24','gmine','gmm','gsdk','gpz','ggb'].every((k) => s[k] && s[k].wins >= 1) },
    { id: 'veteran_50', icon: '🔥', title: '身經百戰', desc: '全館累計遊玩滿 50 局', check: (s) => Object.values(s).reduce((a, g) => a + g.played, 0) >= 50 },
    { id: 'big2_master', icon: '♦️', title: '鋤大D 雀聖', desc: '鋤大D 累計贏出 5 局', check: (s) => s.gbig2.wins >= 5 },
    { id: 'hearts_clean', icon: '🌙', title: '傷心小棧高手', desc: '贏出傷心小棧或成功豬羊變色', check: (s) => s.ghearts.wins >= 1 || s.ghearts.moonShots >= 1 },
    { id: 'sol_draw3', icon: '♠️', title: '接龍大師', desc: '完成「翻 3 張」模式紙牌接龍', check: (s) => s.gsol.draw3Wins >= 1 },
    { id: 'fish_52', icon: '🐋', title: '超強記憶王', desc: '完成 52 張全副撲克釣魚', check: (s) => s.gfish.win52 },
    { id: 'g24_streak5', icon: '⚡', title: '24 點神算子', desc: '撲克 24 點達成 5 連勝', check: (s) => s.g24.maxStreak >= 5 },
    { id: 'g24_nosol3', icon: '🦅', title: '火眼金睛', desc: '成功識破 3 鋪「無解」24 點', check: (s) => s.g24.noSolWins >= 3 },
    { id: 'mine_med', icon: '💣', title: '拆彈專家', desc: '完成中級或以上踩地雷', check: (s) => s.gmine.medWins >= 1 },
    { id: 'mm_4steps', icon: '🔐', title: '密碼破譯者', desc: '4 步或以內估中四位密碼', check: (s) => s.gmm.bestSteps !== null && s.gmm.bestSteps <= 4 },
    { id: 'pz_fast', icon: '🚀', title: '神速華容道', desc: '70 步內還原數字華容道', check: (s) => s.gpz.bestMoves !== null && s.gpz.bestMoves <= 70 },
    { id: 'big2_bomb', icon: '🧨', title: '大牌轟炸機', desc: '喺鋤大D 打出過四條或同花順', check: (s) => s.gbig2.special5Wins >= 1 },
    { id: 'hearts_zero', icon: '🕊️', title: '片葉不沾身', desc: '傷心小棧單局 0 分完美過關', check: (s) => s.ghearts.zeroRound },
    { id: 'sol_5wins', icon: '🃏', title: '接龍老手', desc: '紙牌接龍累計過關 5 次', check: (s) => s.gsol.wins >= 5 },
    { id: 'g24_streak10', icon: '🧠', title: '人間計算機', desc: '撲克 24 點達成 10 連勝', check: (s) => s.g24.maxStreak >= 10 },
    { id: 'sdk_hard3', icon: '🔢', title: '數獨達人', desc: '完成 3 局「燒腦版」6×6 數獨', check: (s) => s.gsdk.hardWins >= 3 },
    { id: 'ggb_hard3', icon: '⭕', title: '吞噬棋宗師', desc: '擊敗「高手 AI」累計 3 次', check: (s) => s.ggb.hardWins >= 3 },
    { id: 'pz_30s', icon: '⏱️', title: '閃電摩打手', desc: '30 秒內還原數字華容道', check: (s) => s.gpz.bestSec !== null && s.gpz.bestSec <= 30 },
    { id: 'legend_150', icon: '🏆', title: '霓虹館傳奇', desc: '全館累計遊玩滿 150 局', check: (s) => Object.values(s).reduce((a, g) => a + g.played, 0) >= 150 },
    { id: 'poker_all', icon: '🎰', title: '撲克全滿貫', desc: '全部 6 款撲克牌桌遊戲都贏過', check: (s) => ['gbig2','ghearts','gsol','gfish','g24','gpyr'].every((k) => s[k] && s[k].wins >= 1) },
    { id: 'logic_all', icon: '🧩', title: '邏輯全滿貫', desc: '全部 6 款邏輯益智遊戲都贏過', check: (s) => ['gmine','gmm','gsdk','gpz','gnono','gword'].every((k) => s[k] && s[k].wins >= 1) },
    { id: 'wins_25', icon: '🥉', title: '銅牌常勝軍', desc: '全館累計總勝場達 25 場', check: (s) => Object.values(s).reduce((a, g) => a + g.wins, 0) >= 25 },
    { id: 'wins_100', icon: '🥇', title: '金牌大滿貫', desc: '全館累計總勝場達 100 場', check: (s) => Object.values(s).reduce((a, g) => a + g.wins, 0) >= 100 },
    { id: 'big2_streak3', icon: '🔥', title: '鋤大D 三連霸', desc: '鋤大D 達成 3 連勝', check: (s) => s.gbig2.maxStreak >= 3 },
    { id: 'big2_20wins', icon: '👑', title: '牌桌霸主', desc: '鋤大D 累計贏出 20 局', check: (s) => s.gbig2.wins >= 20 },
    { id: 'hearts_moon', icon: '🌕', title: '豬羊變色傳說', desc: '喺傷心小棧成功達成豬羊變色', check: (s) => s.ghearts.moonShots >= 1 },
    { id: 'hearts_5wins', icon: '💖', title: '避分大師', desc: '傷心小棧累計贏出 5 場總冠軍', check: (s) => s.ghearts.wins >= 5 },
    { id: 'sol_fast', icon: '⚡', title: '極速接龍', desc: '110 步內完成一局紙牌接龍', check: (s) => s.gsol.bestMoves !== null && s.gsol.bestMoves <= 110 },
    { id: 'fish_nopeek', icon: '👁️', title: '過目不忘', desc: '唔用偷瞄功能完成一局撲克釣魚', check: (s) => s.gfish.noPeekWin },
    { id: 'fish_10wins', icon: '🎣', title: '深海釣魚王', desc: '撲克釣魚累計過關 10 次', check: (s) => s.gfish.wins >= 10 },
    { id: 'g24_nosol10', icon: '🔮', title: '無解先知', desc: '成功識破 10 鋪「無解」24 點', check: (s) => s.g24.noSolWins >= 10 },
    { id: 'mine_streak5', icon: '🛡️', title: '零失誤工兵', desc: '踩地雷達成 5 連勝', check: (s) => s.gmine.maxStreak >= 5 },
    { id: 'mm_pure5', icon: '🕵️', title: '純推理神探', desc: '純推理模式下累計破譯 5 次密碼', check: (s) => s.gmm.pureWins >= 5 },
    { id: 'sdk_15wins', icon: '📐', title: '六宮格宗師', desc: '迷你 6×6 數獨累計完成 15 局', check: (s) => s.gsdk.wins >= 15 },
    { id: 'ggb_streak5', icon: '🌀', title: '吞噬無敵手', desc: '吞噬井字棋達成 5 連勝', check: (s) => s.ggb.maxStreak >= 5 },
    { id: 'mm_norm3', icon: '🎯', title: '標準破譯手', desc: '「標準 (9次)」難度累計破譯 3 次', check: (s) => s.gmm.normWins >= 3 },
    { id: 'mm_hell1', icon: '😈', title: '地獄生還者', desc: '「地獄 (6次)」難度成功破譯 1 次', check: (s) => s.gmm.hellWins >= 1 },
    { id: 'mm_hell_noadd', icon: '💎', title: '零續命地獄神', desc: '「地獄 (6次)」唔用多3步及提示直接破譯', check: (s) => s.gmm.noAdd3HellWin },
    { id: 'mm_10wins', icon: '🔑', title: '萬能解碼師', desc: '四位密碼破譯累計成功 10 次', check: (s) => s.gmm.wins >= 10 },

    // 20 New Achievements for the 6 New Games + Daily Challenges (Total 60)
    { id: 'arcade_all', icon: '🕹️', title: '棋藝街機王', desc: '全部 4 款棋藝／街機遊戲都贏過', check: (s) => ['ggb','gblk','grev','gc4'].every((k) => s[k] && s[k].wins >= 1) },
    { id: 'grand_16', icon: '🌟', title: '十六冠大滿貫', desc: '全館 16 款遊戲全部至少贏過 1 次', check: (s) => GameRegistry.all().every((g) => s[g.id] && s[g.id].wins >= 1) },
    { id: 'daily_first', icon: '📅', title: '每日打卡', desc: '完成任意 1 關「今日挑戰」', check: () => DailyTracker.totalAllTime() >= 1 },
    { id: 'daily_10', icon: '🗓️', title: '打卡達人', desc: '累計完成 10 次「今日挑戰」', check: () => DailyTracker.totalAllTime() >= 10 },
    { id: 'daily_all_day', icon: '☀️', title: '今日大滿貫', desc: '同一日清晒全部今日挑戰', check: () => DailyTracker.totalDailyGames() > 0 && DailyTracker.todayCount() >= DailyTracker.totalDailyGames() },
    { id: 'pyr_win1', icon: '🔺', title: '法老探險家', desc: '成功清空 1 局金字塔接龍', check: (s) => s.gpyr.wins >= 1 },
    { id: 'pyr_win5', icon: '🏺', title: '金字塔大師', desc: '金字塔接龍累計過關 5 次', check: (s) => s.gpyr.wins >= 5 },
    { id: 'pyr_fast', icon: '⚡', title: '速算十三點', desc: '40 步內清空金字塔接龍', check: (s) => s.gpyr.bestMoves !== null && s.gpyr.bestMoves <= 40 },
    { id: 'nono_win1', icon: '🎨', title: '像素小畫家', desc: '完成第 1 幅數織繪圖', check: (s) => s.gnono.wins >= 1 },
    { id: 'nono_8x8', icon: '🖼️', title: '進階像素師', desc: '完成 1 局 8×8 進階數織', check: (s) => s.gnono.hardWins >= 1 },
    { id: 'nono_win10', icon: '🏛️', title: '數織藝術館', desc: '數織繪圖累計完成 10 幅', check: (s) => s.gnono.wins >= 10 },
    { id: 'word_win1', icon: '📝', title: '字裏行間', desc: '成功猜中 1 題成語或粵語詞', check: (s) => s.gword.wins >= 1 },
    { id: 'word_canto', icon: '🏙️', title: '地道香港通', desc: '喺粵語詞庫猜中 3 題', check: (s) => s.gword.cantoWins >= 3 },
    { id: 'word_3steps', icon: '✨', title: '三步成詩', desc: '3 次以內估中四字詞破譯', check: (s) => s.gword.bestSteps !== null && s.gword.bestSteps <= 3 },
    { id: 'blk_1000', icon: '🧱', title: '霓虹消除師', desc: '10×10 方塊消消樂單局突破 1,000 分', check: (s) => s.gblk.bestScore >= 1000 },
    { id: 'blk_3000', icon: '💥', title: '方塊爆破王', desc: '10×10 方塊消消樂單局突破 3,000 分', check: (s) => s.gblk.bestScore >= 3000 },
    { id: 'rev_win1', icon: '⚫', title: '黑白初陣', desc: '喺黑白棋擊敗電腦 AI', check: (s) => s.grev.wins >= 1 },
    { id: 'rev_hard3', icon: '♟️', title: '反轉大師', desc: '黑白棋擊敗「高手 AI」3 次', check: (s) => s.grev.hardWins >= 3 },
    { id: 'c4_win1', icon: '🔴', title: '四子連珠', desc: '喺四子棋擊敗電腦 AI', check: (s) => s.gc4.wins >= 1 },
    { id: 'c4_hard3', icon: '🟡', title: '連線霸主', desc: '四子棋擊敗「高手 AI」3 次', check: (s) => s.gc4.hardWins >= 3 }
  ];

  /* ---------- Achievement Unlock Live Banner Queue ---------- */
  const achBannerQueue = [];
  let achBannerBusy = false;

  function checkNewAchievements() {
    if (!stats || !Object.keys(stats).length) return;
    let changed = false;
    ACHIEVEMENTS.forEach((a) => {
      if (!seenUnlocked.has(a.id) && a.check(stats)) {
        seenUnlocked.add(a.id);
        changed = true;
        achBannerQueue.push(a);
      }
    });
    if (changed) {
      safeSet(UNLOCKED_KEY, [...seenUnlocked]);
      pumpAchBanner();
    }
  }

  function pumpAchBanner() {
    if (achBannerBusy || achBannerQueue.length === 0) return;
    achBannerBusy = true;
    const ach = achBannerQueue.shift();
    const banner = document.getElementById('achBanner');
    if (!banner) { achBannerBusy = false; return; }
    document.getElementById('achBannerIcon').textContent = ach.icon;
    document.getElementById('achBannerTitle').textContent = ach.title;
    document.getElementById('achBannerDesc').textContent = ach.desc;
    banner.classList.add('show');
    playAchSound();
    window.setTimeout(() => {
      banner.classList.remove('show');
      window.setTimeout(() => {
        achBannerBusy = false;
        pumpAchBanner();
      }, 360);
    }, 3100);
  }

  function recordResult(gameId, won, extra = {}) {
    const s = stats[gameId];
    if (!s) return;
    s.played++;
    if (won) {
      s.wins++;
      if ('streak' in s) {
        if (!extra.noStreak) {
          s.streak++;
          if (s.streak > s.maxStreak) s.maxStreak = s.streak;
        }
      }
      if (extra.moves !== undefined) {
        s.totalMoves = (s.totalMoves || 0) + extra.moves;
        if (s.bestMoves === null || extra.moves < s.bestMoves) s.bestMoves = extra.moves;
      }
      if (extra.steps !== undefined) {
        s.totalSteps = (s.totalSteps || 0) + extra.steps;
        if (s.bestSteps === null || extra.steps < s.bestSteps) s.bestSteps = extra.steps;
      }
      if (extra.sec !== undefined) {
        if (s.bestSec === null || extra.sec < s.bestSec) s.bestSec = extra.sec;
      }
      if (extra.noSol) s.noSolWins++;
      if (extra.draw3) s.draw3Wins++;
      if (extra.win52) s.win52 = true;
      if (extra.medMine) s.medWins++;
      if (extra.hardWin && 'hardWins' in s) s.hardWins++;
      if (extra.cantoWin && 'cantoWins' in s) s.cantoWins++;
    } else {
      if ('streak' in s) s.streak = 0;
    }
    if (extra.zeroRound && 'zeroRound' in s) s.zeroRound = true;
    if (extra.heartScore !== undefined) {
      s.totalScore += extra.heartScore;
      if (s.bestScore === null || extra.heartScore < s.bestScore) s.bestScore = extra.heartScore;
    }
    if (extra.score !== undefined && 'bestScore' in s) {
      if (extra.score > s.bestScore) s.bestScore = extra.score;
    }
    if (extra.lines !== undefined && 'totalLines' in s) {
      s.totalLines += extra.lines;
    }
    if (extra.moon) s.moonShots++;
    saveStats();
  }

  /* ---------- Safe Backup Export / Import (TextEncoder + Type Whitelist) ---------- */
  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromBase64Utf8(b64) {
    const bin = atob(b64.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function exportStatsBackup() {
    try {
      const bundle = { v: 5, stats, daily: DailyTracker.exportData() };
      const payload = toBase64Utf8(JSON.stringify(bundle));
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(payload)
          .then(() => showToast('✅ 已複製戰績與每日挑戰備份碼！'))
          .catch(() => prompt('請手動全選複製以下備份碼：', payload));
      } else {
        prompt('請手動全選複製以下備份碼：', payload);
      }
    } catch (e) {
      showToast('❌ 匯出失敗');
    }
  }

  function importStatsBackup() {
    const raw = prompt('請貼上之前複製嘅戰績備份碼（相容舊版備份碼）：');
    if (!raw) return;
    try {
      const parsed = JSON.parse(fromBase64Utf8(raw));
      if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
      const incomingStats = parsed.v === 5 && parsed.stats ? parsed.stats : parsed;
      const def = createDefaultStats();
      Object.keys(def).forEach((k) => {
        stats[k] = sanitizeGameStats(def[k], incomingStats[k]);
      });
      if (parsed.v === 5 && parsed.daily) {
        DailyTracker.importData(parsed.daily);
      }
      seenUnlocked = new Set(ACHIEVEMENTS.filter((a) => a.check(stats)).map((a) => a.id));
      safeSet(UNLOCKED_KEY, [...seenUnlocked]);
      safeSet(STATS_KEY, stats);
      renderStatsView();
      showToast('🎉 戰績、成就與每日進度已安全還原！');
    } catch (e) {
      showToast('❌ 備份碼格式唔啱，還原失敗');
    }
  }

  function confirmResetStats() {
    if (confirm(`確定要清零晒所有 ${GameRegistry.all().length} 款遊戲嘅統計數據、成就同每日挑戰紀錄？`)) {
      stats = createDefaultStats();
      seenUnlocked = new Set();
      safeSet(STATS_KEY, stats);
      safeSet(UNLOCKED_KEY, []);
      DailyTracker.reset();
      renderStatsView();
      showToast('已經清零晒所有戰績與成就');
    }
  }

  function renderStatsView() {
    let totalPlayed = 0, totalWins = 0;
    Object.values(stats).forEach((g) => { totalPlayed += g.played; totalWins += g.wins; });
    const winRate = totalPlayed > 0 ? Math.round((totalWins / totalPlayed) * 100) : 0;
    const unlockedCount = ACHIEVEMENTS.filter((a) => a.check(stats)).length;

    document.getElementById('statsOverallGrid').innerHTML = `
      <div class="sum-box"><div class="sum-val">${totalPlayed}</div><div class="sum-lbl">總遊玩局數</div></div>
      <div class="sum-box"><div class="sum-val" style="color:var(--accent-emerald);">${totalWins}</div><div class="sum-lbl">總勝場 / 過關</div></div>
      <div class="sum-box"><div class="sum-val" style="color:var(--accent-teal);">${winRate}%</div><div class="sum-lbl">全館綜合勝率</div></div>
      <div class="sum-box"><div class="sum-val" style="color:var(--accent-amber);">${unlockedCount} / ${ACHIEVEMENTS.length}</div><div class="sum-lbl">已解鎖成就</div></div>
    `;

    document.getElementById('achTabCount').textContent = `${unlockedCount}/${ACHIEVEMENTS.length}`;
    document.getElementById('achGrid').innerHTML = ACHIEVEMENTS.map((a) => {
      const ok = a.check(stats);
      return `
        <div class="ach-card ${ok ? 'unlocked' : ''}">
          <div class="ach-top">
            <span class="ach-icon">${a.icon}</span>
            <span class="ach-status">${ok ? '已解鎖' : '未解鎖'}</span>
          </div>
          <div class="ach-title">${escapeHtml(a.title)}</div>
          <div class="ach-desc">${escapeHtml(a.desc)}</div>
        </div>
      `;
    }).join('');

    const rows = [];
    GameRegistry.all().forEach((g) => {
      const gs = stats[g.id];
      if (!gs || !g.statRows) return;
      g.statRows(gs).forEach((r) => rows.push(r));
    });

    document.getElementById('gameStatList').innerHTML = rows.map((r) => `
      <div class="gs-row-card">
        <div class="gs-row-head"><span>${escapeHtml(r.name)}</span></div>
        <div class="gs-metrics">
          ${r.m.map((x) => `<div class="gs-m-item"><div class="gs-m-val">${escapeHtml(x[0])}</div><div class="gs-m-lbl">${escapeHtml(x[1])}</div></div>`).join('')}
        </div>
      </div>
    `).join('');
  }

  /* ---------- Theme & Audio ---------- */
  let currentTheme = safeGet('nba_theme', window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  let soundOn = safeGet('nba_sound', true);
  let audioCtx = null;

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const bg = currentTheme === 'dark' ? '#090f1d' : '#eef2f7';
    document.documentElement.style.backgroundColor = bg;
    const themeBtn = document.getElementById('themeBtn');
    if (themeBtn) themeBtn.textContent = currentTheme === 'dark' ? '🌙' : '☀️';
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.setAttribute('content', bg);
    const sb = document.getElementById('appleStatusBar');
    if (sb) sb.setAttribute('content', currentTheme === 'dark' ? 'black' : 'default');
  }

  function toggleTheme() {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    safeSet('nba_theme', currentTheme);
    applyTheme();
    playTone(520, 0.06);
  }

  function toggleSound() {
    soundOn = !soundOn;
    safeSet('nba_sound', soundOn);
    const btn = document.getElementById('soundBtn');
    if (btn) btn.textContent = soundOn ? '🔊' : '🔇';
    if (soundOn) playTone(600, 0.06);
  }

  function playTone(freq = 440, dur = 0.06, type = 'sine', vib = 8) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.07, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
    if (vib > 0 && navigator.vibrate) {
      try { navigator.vibrate(vib); } catch (e) {}
    }
  }

  function playWinSound() {
    [523, 659, 784, 1046].forEach((f, i) => window.setTimeout(() => playTone(f, 0.12, 'triangle', i === 3 ? 16 : 0), i * 80));
  }

  function playAchSound() {
    [587, 880, 1175].forEach((f, i) => window.setTimeout(() => playTone(f, 0.11, 'sine', i === 2 ? 12 : 0), i * 75));
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    window.clearTimeout(t._timer);
    t._timer = window.setTimeout(() => t.classList.remove('show'), 2500);
  }

  /* ---------- Modals ---------- */
  function openRules() {
    const g = GameRegistry.get(global.NBA.activeGame);
    if (!g) return;
    document.getElementById('rulesTitle').textContent = g.title + ' · 玩法說明';
    document.getElementById('rulesBody').innerHTML = g.rules;
    document.getElementById('rulesModal').classList.add('show');
  }

  function closeRules() {
    document.getElementById('rulesModal').classList.remove('show');
  }

  function showVictory(emoji, title, sub, statPairs, nextCallback, nextLabel = '玩下一局') {
    playWinSound();
    document.getElementById('vicEmoji').textContent = emoji;
    document.getElementById('vicTitle').textContent = title;
    document.getElementById('vicSub').textContent = sub;
    document.getElementById('vicStats').innerHTML = statPairs.map((s) => `
      <div class="v-stat-box"><div class="v-stat-val">${escapeHtml(s[0])}</div><div class="v-stat-lbl">${escapeHtml(s[1])}</div></div>
    `).join('');
    const btn = document.getElementById('vicNextBtn');
    btn.textContent = nextLabel;
    btn.onclick = () => { closeVictory(); nextCallback(); };
    document.getElementById('victoryModal').classList.add('show');
  }

  function closeVictory() {
    document.getElementById('victoryModal').classList.remove('show');
  }

  /* ---------- Debounced Auto-Save Engine (Boot-Safe) ---------- */
  const SAVE_KEY = 'nba_autosave_v11';
  let isBooting = true;
  let saveTimer = null;

  function saveAllProgressNow() {
    if (isBooting) return;
    window.clearTimeout(saveTimer);
    saveTimer = null;
    try {
      const payload = { activeGame: global.NBA.activeGame };
      GameRegistry.all().forEach((g) => {
        try {
          payload[g.id] = g.serialize ? g.serialize() : null;
        } catch (e) {
          payload[g.id] = null;
        }
      });
      safeSet(SAVE_KEY, payload);
      updateInProgressBadges(payload);
    } catch (e) {}
  }

  function requestSaveProgress(immediate = false) {
    if (isBooting) return;
    if (immediate) {
      saveAllProgressNow();
      return;
    }
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveAllProgressNow, 220);
  }

  function updateInProgressBadges(saved) {
    const data = saved || safeGet(SAVE_KEY, {});
    GameRegistry.all().forEach((g) => {
      const el = document.getElementById('prog-' + g.id);
      if (el) el.classList.toggle('show', Boolean(data && data[g.id]));
    });
  }

  function setBooting(flag) {
    isBooting = flag;
  }

  function pctStr(g) {
    return g.played > 0 ? Math.round((g.wins / g.played) * 100) + '%' : '--';
  }
  function avgStr(sum, cnt, unit = '') {
    return cnt > 0 ? (sum / cnt).toFixed(1) + unit : '--';
  }

  global.NBA = {
    activeGame: null,
    SAVE_KEY,
    CARD_SUITS,
    BIG2_RANKS,
    STD_RANKS,
    SEAT_NAMES,
    safeGet,
    safeSet,
    escapeHtml,
    TimerManager,
    GameRegistry,
    DailyTracker,
    ACHIEVEMENTS,
    get stats() { return stats; },
    initStats,
    saveStats,
    recordResult,
    checkNewAchievements,
    renderStatsView,
    exportStatsBackup,
    importStatsBackup,
    confirmResetStats,
    getTodayKey,
    getDailyRng,
    shuffleArr,
    makeShuffledDeck,
    applyTheme,
    toggleTheme,
    toggleSound,
    get soundOn() { return soundOn; },
    playTone,
    playWinSound,
    showToast,
    openRules,
    closeRules,
    showVictory,
    closeVictory,
    requestSaveProgress,
    saveAllProgressNow,
    updateInProgressBadges,
    setBooting,
    pctStr,
    avgStr
  };
})(window);
