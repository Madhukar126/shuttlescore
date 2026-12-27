import {
  DEFAULT_CONFIG,
  FORMATS,
  normalizeConfig,
  replayMatch,
  removeLastPointInCurrentGame,
  getUmpireAnnouncement,
  getDisplayTeamName,
} from './engine.js';
import {
  loadPrefs,
  savePrefs,
  loadLiveMatch,
  saveLiveMatch,
  loadCourtsState,
  saveCourtsState,
  loadHistory,
  saveHistory,
  exportHistoryJSON,
  exportHistoryCSV,
  parseImportedHistory,
  exportFullBackup,
  parseFullBackup,
  loadTournament,
  saveTournament,
  clearTournament,
  loadRosters,
  saveRosters,
  loadQuizMisses,
  saveQuizMisses,
} from './storage.js';
import {
  parseAndValidateNames,
  generateSchedule,
  computeStandings,
  generateKnockoutBracket,
  advanceKnockoutBracket,
  getKnockoutChampion,
} from './tournament.js';
import { playChime, speakAnnouncement, vibrate, setWakeLock } from './audio.js';
import { RULE_CATEGORIES, RULES_DATA, searchRulesByScenario } from './rules.js';
import { getLang } from './i18n.js';
import { CAMERA_PRESETS, CLIPS_3D as DEMO_CLIPS, render3DScene } from './demos3d.js';
import {
  parseVoiceCommand,
  generateCoachingInsights,
  computeEloRatings,
  sortPlayersByElo,
  computePlayerStats,
  computeEloHistory,
  getClubLeaderboard,
} from './insights.js';

(() => {
  'use strict';

  // ---- App State (Multi-Court aware) ----
  const prefs = loadPrefs();
  const initialCourts = loadCourtsState();
  let courts = initialCourts.courts.map((c) => ({
    ...c,
    config: normalizeConfig(c.config || DEFAULT_CONFIG),
    events: Array.isArray(c.events) ? c.events : [],
    redoStack: Array.isArray(c.redoStack) ? c.redoStack : [],
    historySavedId: c.historySavedId ?? null,
    tournamentMatchId: c.tournamentMatchId ?? null,
  }));
  let activeCourtId = initialCourts.activeId;
  let activeCourt = courts.find((c) => c.id === activeCourtId) || courts[0];

  let config = normalizeConfig(activeCourt.config);
  let events = activeCourt.events;
  let redoStack = activeCourt.redoStack;
  let historySavedId = activeCourt.historySavedId;
  let activeTournamentMatchId = activeCourt.tournamentMatchId;
  let tournament = loadTournament();
  let editingTournamentMatchId = null;
  let history = loadHistory();
  let currentState = replayMatch(config, events);

  // Double-tap guard (400 ms)
  const lastTapAt = { A: 0, B: 0 };

  // Interval countdown timer
  let intervalTimer = null;
  let intervalRemaining = 0;

  // Match duration ticker
  let durationTicker = null;

  // Rules & Video Theater state
  let activeRuleCat = 'All';
  let theaterMode = 'watch'; // 'watch' | 'quiz'
  let clipIndex = 0;
  let clipVariant = 'legal';
  let vidPlaying = false;
  let vidProgress = 0;
  let vidLastTs = null;
  let vidRaf = null;
  let quizScore = 0;
  let quizTotal = 0;
  let quizAnswered = false;
  let quizAnswer = 'LEGAL';
  let quizMisses = loadQuizMisses();
  let savedRosters = loadRosters();
  let activeCam = { ...CAMERA_PRESETS.umpire };
  let activeCamPreset = 'umpire';
  let dragOrbit = null;
  let speechRec = null;
  let voiceListening = false;
  let clockPaused = false;
  let pausedElapsedSec = 0;
  let lastResumeTs = null;
  let autoFreezeFired = false;
  let intervalAlerted10 = false;
  let quizStreak = Number(localStorage.getItem('shuttlescore_quiz_streak_v1') || 0);

  // Service worker update handling
  let waitingWorker = null;

  const $ = (id) => document.getElementById(id);

  function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    $('btn-theme-toggle').textContent = prefs.theme === 'night' ? '☀ Sunlit' : '🌙 Night';
  }

  function applyLanguage() {
    const t = getLang(prefs.lang);
    const navs = document.querySelectorAll('.nav-btn');
    if (navs[0]) navs[0].textContent = t.navScorer;
    if (navs[1]) navs[1].textContent = t.navRules;
    if (navs[2]) {
      const count = $('history-count').textContent;
      navs[2].textContent = `${t.navHistory} `;
      const span = document.createElement('span');
      span.id = 'history-count';
      span.className = 'badge-pill';
      span.textContent = count;
      navs[2].appendChild(span);
    }
    if (navs[3]) navs[3].textContent = t.navTournament;
    $('serve-badge-A').textContent = t.serving;
    $('serve-badge-B').textContent = t.serving;
    $('btn-undo').textContent = t.undo;
    $('btn-redo').textContent = t.redo;
    $('btn-let').textContent = t.letCall;
    $('btn-fault').textContent = t.faultCall;
    $('btn-swap-ends').textContent = t.swapEnds;
    $('btn-new-match').textContent = t.newMatch;
    $('pref-lang').value = prefs.lang;
  }

  function getActiveDurationSeconds() {
    if (currentState.matchOver) return currentState.insights.durationSeconds;
    const base = pausedElapsedSec;
    if (clockPaused || !lastResumeTs) return base;
    return base + Math.max(0, Math.round((Date.now() - lastResumeTs) / 1000));
  }

  function syncActiveCourtSlot() {
    const slot = courts.find((c) => c.id === activeCourtId);
    if (!slot) return;
    slot.config = config;
    slot.events = events;
    slot.redoStack = redoStack;
    slot.historySavedId = historySavedId;
    slot.tournamentMatchId = activeTournamentMatchId;
  }

  function persistLive() {
    syncActiveCourtSlot();
    saveCourtsState(activeCourtId, courts);
    // Keep legacy key mirrored for backwards safety
    saveLiveMatch({ config, events, redoStack, historySavedId, tournamentMatchId: activeTournamentMatchId });
    renderCourtSwitcher();
  }

  function syncNameInputsFromConfig() {
    $('name-A1').value = config.names.A[0];
    $('name-A2').value = config.names.A[1];
    $('name-B1').value = config.names.B[0];
    $('name-B2').value = config.names.B[1];
  }

  function switchCourt(courtId) {
    if (courtId === activeCourtId) return;
    syncActiveCourtSlot();
    const target = courts.find((c) => c.id === courtId);
    if (!target) return;
    activeCourtId = target.id;
    config = normalizeConfig(target.config);
    events = target.events;
    redoStack = target.redoStack;
    historySavedId = target.historySavedId;
    activeTournamentMatchId = target.tournamentMatchId;
    stopIntervalCountdown();
    currentState = replayMatch(config, events);
    saveCourtsState(activeCourtId, courts);
    syncNameInputsFromConfig();
    renderScoreboard();
    renderCourtSwitcher();
  }

  function addCourt() {
    if (courts.length >= 4) return;
    syncActiveCourtSlot();
    const nextNum = Math.max(0, ...courts.map((c) => Number(c.id.replace('court-', '')) || 0)) + 1;
    const newId = `court-${nextNum}`;
    const fresh = {
      id: newId,
      label: `Court ${courts.length + 1}`,
      config: normalizeConfig({
        ...DEFAULT_CONFIG,
        format: config.format,
        mode: config.mode,
      }),
      events: [],
      redoStack: [],
      historySavedId: null,
      tournamentMatchId: null,
    };
    courts.push(fresh);
    switchCourt(newId);
  }

  function removeCourt(courtId) {
    if (courts.length <= 1) return;
    const target = courts.find((c) => c.id === courtId);
    if (!target) return;
    if (target.events.length > 0 && !window.confirm(`Close ${target.label} and clear its active score?`)) return;
    courts = courts.filter((c) => c.id !== courtId);
    courts.forEach((c, idx) => { c.label = `Court ${idx + 1}`; });
    if (activeCourtId === courtId) {
      activeCourtId = courts[0].id;
      const next = courts[0];
      config = normalizeConfig(next.config);
      events = next.events;
      redoStack = next.redoStack;
      historySavedId = next.historySavedId;
      activeTournamentMatchId = next.tournamentMatchId;
      stopIntervalCountdown();
      currentState = replayMatch(config, events);
      syncNameInputsFromConfig();
    }
    saveCourtsState(activeCourtId, courts);
    renderScoreboard();
    renderCourtSwitcher();
  }

  function renderCourtSwitcher() {
    const bar = $('court-switcher');
    if (!bar) return;
    bar.textContent = '';
    courts.forEach((c) => {
      const wrap = document.createElement('div');
      wrap.className = `court-tab-wrap ${c.id === activeCourtId ? 'active' : ''}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'court-tab-btn';
      btn.setAttribute('aria-selected', c.id === activeCourtId ? 'true' : 'false');
      const snap = c.id === activeCourtId ? currentState : replayMatch(c.config, c.events);
      btn.textContent = `${c.label} · ${snap.scores.A}–${snap.scores.B}`;
      btn.addEventListener('click', () => switchCourt(c.id));
      wrap.appendChild(btn);

      if (courts.length > 1) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'court-tab-close';
        closeBtn.setAttribute('aria-label', `Close ${c.label}`);
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removeCourt(c.id);
        });
        wrap.appendChild(closeBtn);
      }
      bar.appendChild(wrap);
    });

    if (courts.length < 4) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'court-add-btn';
      addBtn.textContent = '+ Court';
      addBtn.addEventListener('click', addCourt);
      bar.appendChild(addBtn);
    }
  }

  function commitEvent(ev, opts = {}) {
    const prevServer = currentState.serverSide;
    const wasDeuce = currentState.isDeuce;
    if (!config.startedAt) config.startedAt = Date.now();
    events.push({ ...ev, ts: Date.now() });
    redoStack = [];
    currentState = replayMatch(config, events);
    persistLive();

    const info = currentState.lastEventInfo;
    if (info?.kind === 'match_win') {
      playChime('win', prefs.sound);
      vibrate([40, 30, 60], prefs.vibrate);
      saveCompletedMatch();
      stopIntervalCountdown();
      showBroadcastToast(`${getDisplayTeamName(config, currentState.winner)} WINS!`, currentState.winner === 'B' ? 'tone-amber' : '');
      launchConfettiBurst(115, currentState.winner);
    } else if (info?.kind === 'game_win') {
      playChime('win', prefs.sound);
      vibrate([40, 40, 40], prefs.vibrate);
      startIntervalCountdown(info.intervalSeconds);
      showBroadcastToast(`GAME ${currentState.gameNumber - 1} · ${info.gameWinner}`, info.gameWinner === 'B' ? 'tone-amber' : '');
      launchConfettiBurst(48, info.gameWinner);
    } else if (info?.kind === 'interval') {
      playChime('win', prefs.sound);
      vibrate([50, 40], prefs.vibrate);
      startIntervalCountdown(info.intervalSeconds);
      showBroadcastToast(info.changeEnds ? 'INTERVAL · CHANGE ENDS' : 'INTERVAL · 60s', 'tone-gold');
    } else if (info?.kind === 'let') {
      playChime('let', prefs.sound);
      vibrate(25, prefs.vibrate);
      flashCard('A', 'flash-let');
      flashCard('B', 'flash-let');
      showBroadcastToast('LET · REPLAY', 'tone-gold');
    } else if (ev.type === 'POINT') {
      playChime(ev.fault ? 'fault' : 'point', prefs.sound);
      vibrate(18, prefs.vibrate);
      if (ev.fault) {
        flashCard(prevServer, 'flash-fault');
        showBroadcastToast('SERVICE FAULT', 'tone-danger');
      } else if (currentState.matchPoint.A || currentState.matchPoint.B) {
        showBroadcastToast('MATCH POINT', 'tone-danger');
      } else if (currentState.gamePoint.A || currentState.gamePoint.B) {
        showBroadcastToast('GAME POINT', 'tone-amber');
      } else if (currentState.isDeuce && !wasDeuce) {
        showBroadcastToast('DEUCE!', 'tone-gold');
      } else if (info?.serviceOver) {
        showBroadcastToast('SERVICE OVER', currentState.serverSide === 'B' ? 'tone-amber' : '');
      }
    }

    if (ev.type === 'POINT' || ev.type === 'LET') {
      speakAnnouncement(getUmpireAnnouncement(currentState), prefs.voice, getLang(prefs.lang).speechLang);
    }

    renderScoreboard();
    if (opts.flipSide) {
      animateScoreFlip(opts.flipSide);
      if (!ev.fault) flashCard(opts.flipSide, opts.flipSide === 'A' ? 'flash-point-a' : 'flash-point-b');
    }
    if (ev.type === 'POINT' && prevServer !== currentState.serverSide && !currentState.matchOver) {
      flyShuttleArc(prevServer, currentState.serverSide);
    }
  }

  function scorePoint(side, fault = false, pointerEvent = null) {
    if (currentState.matchOver) return;
    const now = Date.now();
    if (!fault && now - lastTapAt[side] < 400) return; // 400 ms accidental double-tap guard
    lastTapAt[side] = now;
    if (!fault) spawnTapFX(side, pointerEvent);
    commitEvent({ type: 'POINT', side, fault }, { flipSide: side });
  }

  function undo() {
    if (events.length === 0) return;
    redoStack.push(events.pop());
    currentState = replayMatch(config, events);
    stopIntervalCountdown();
    persistLive();
    renderScoreboard();
  }

  function redo() {
    if (redoStack.length === 0) return;
    events.push(redoStack.pop());
    currentState = replayMatch(config, events);
    persistLive();
    renderScoreboard();
  }

  function removeLastPoint(side) {
    if (currentState.matchOver) return;
    const next = removeLastPointInCurrentGame(config, events, side);
    if (next.length === events.length) return;
    events = next;
    redoStack = [];
    currentState = replayMatch(config, events);
    persistLive();
    renderScoreboard();
  }

  function newMatch(skipConfirm = false) {
    if (!skipConfirm && events.length > 0 && !currentState.matchOver) {
      if (!window.confirm('Start a new match and clear the current live score?')) return;
    }
    config = normalizeConfig({ ...config, startedAt: null });
    events = [];
    redoStack = [];
    historySavedId = null;
    activeTournamentMatchId = null;
    stopIntervalCountdown();
    currentState = replayMatch(config, events);
    persistLive();
    renderScoreboard();
  }

  function saveCompletedMatch() {
    if (historySavedId) return;
    const id = String(Date.now());
    historySavedId = id;
    const entry = {
      id,
      date: new Date().toLocaleString(),
      mode: config.mode,
      format: config.format,
      nameA: getDisplayTeamName(config, 'A'),
      nameB: getDisplayTeamName(config, 'B'),
      gamesWonA: currentState.gamesWon.A,
      gamesWonB: currentState.gamesWon.B,
      winner: currentState.winner,
      completedGames: currentState.completedGames.map((g) => ({ A: g.A, B: g.B, winner: g.winner })),
      durationSeconds: currentState.insights.durationSeconds,
    };
    history.unshift(entry);
    saveHistory(history);

    // If this match belongs to the active tournament (round-robin or knockout), save its result back
    if (activeTournamentMatchId && tournament) {
      const m =
        tournament.matches.find((item) => item.id === activeTournamentMatchId) ||
        tournament.knockout?.matches?.find((item) => item.id === activeTournamentMatchId);
      if (m) {
        m.status = 'completed';
        m.result = {
          winner: currentState.winner,
          games: currentState.completedGames.map((g) => ({ A: g.A, B: g.B, winner: g.winner })),
        };
        if (tournament.knockout) advanceKnockoutBracket(tournament.knockout);
        saveTournament(tournament);
        renderTournament();
      }
      activeTournamentMatchId = null;
    }

    persistLive();
    renderHistory();
  }

  function isReducedMotion() {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }

  function animateScoreFlip(side) {
    const el = $(`score-${side}`);
    if (!el) return;
    el.classList.remove('flip');
    void el.offsetWidth;
    el.classList.add('flip');
  }

  function flashCard(side, cls) {
    if (isReducedMotion()) return;
    const card = $(`card-${side}`);
    if (!card) return;
    card.classList.remove('flash-point-a', 'flash-point-b', 'flash-fault', 'flash-let');
    void card.offsetWidth;
    card.classList.add(cls);
    setTimeout(() => card.classList.remove(cls), 520);
  }

  function spawnTapFX(side, pointerEvent) {
    if (isReducedMotion()) return;
    const pad = $(`score-btn-${side}`);
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const x = pointerEvent && pointerEvent.clientX ? pointerEvent.clientX - rect.left : rect.width * 0.5;
    const y = pointerEvent && pointerEvent.clientY ? pointerEvent.clientY - rect.top : rect.height * 0.5;
    const size = Math.max(rect.width, rect.height) * 0.85;

    const ripple = document.createElement('span');
    ripple.className = 'tap-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    pad.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });

    const burst = document.createElement('span');
    burst.className = 'plus-one-burst';
    burst.textContent = '+1';
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    pad.appendChild(burst);
    burst.addEventListener('animationend', () => burst.remove(), { once: true });
  }

  let toastTimer = null;
  function showBroadcastToast(text, toneClass = '') {
    if (isReducedMotion() || !text) return;
    const el = $('broadcast-toast');
    if (!el) return;
    if (toastTimer) clearTimeout(toastTimer);
    el.className = `broadcast-toast ${toneClass}`.trim();
    el.textContent = text;
    void el.offsetWidth;
    el.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 1260);
  }

  function flyShuttleArc(fromSide, toSide) {
    if (isReducedMotion()) return;
    const layer = $('shuttle-arc-layer');
    const aEl = $(`card-${fromSide}`);
    const bEl = $(`card-${toSide}`);
    if (!layer || !aEl || !bEl) return;
    const rA = aEl.getBoundingClientRect();
    const rB = bEl.getBoundingClientRect();
    const x0 = rA.left + rA.width * 0.5;
    const y0 = rA.top + 28;
    const x1 = rB.left + rB.width * 0.5;
    const y1 = rB.top + 28;
    const peakY = Math.min(y0, y1) - 72;

    const sprite = document.createElement('div');
    sprite.className = 'flying-shuttle';
    sprite.innerHTML = `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><polygon points="15,16 3,7 3,25" fill="#fff" stroke="#1e293b" stroke-width="1.4"/><circle cx="19" cy="16" r="5.5" fill="#e5c690" stroke="#7c5320" stroke-width="1.4"/></svg>`;
    layer.appendChild(sprite);

    const start = performance.now();
    const duration = 430;
    const dirAngle = x1 >= x0 ? 0 : 180;
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const inv = 1 - t;
      const cx = (x0 + x1) * 0.5;
      const x = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
      const y = inv * inv * y0 + 2 * inv * t * peakY + t * t * y1;
      const rot = dirAngle + (x1 >= x0 ? -24 + t * 52 : 24 - t * 52);
      const scale = 0.9 + Math.sin(t * Math.PI) * 0.42;
      sprite.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(2)})`;
      sprite.style.opacity = t > 0.82 ? String((1 - t) / 0.18) : '1';
      if (t < 1) requestAnimationFrame(step);
      else sprite.remove();
    }
    requestAnimationFrame(step);
  }

  let confettiRaf = null;
  function launchConfettiBurst(count = 90, winnerSide = 'A') {
    if (isReducedMotion()) return;
    const canvas = $('celebration-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette =
      winnerSide === 'B'
        ? ['#f59e0b', '#fbbf24', '#fef08a', '#ffffff', '#1b6b4d']
        : ['#1b6b4d', '#34d399', '#facc15', '#ffffff', '#0f766e'];
    const particles = Array.from({ length: count }, () => ({
      x: window.innerWidth * (0.25 + Math.random() * 0.5),
      y: window.innerHeight * 0.28,
      vx: (Math.random() - 0.5) * 11,
      vy: -6 - Math.random() * 9,
      w: 6 + Math.random() * 7,
      h: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.28,
      color: palette[Math.floor(Math.random() * palette.length)],
    }));

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    const start = performance.now();
    const maxMs = 2600;
    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const fade = elapsed > maxMs - 600 ? Math.max(0, (maxMs - elapsed) / 600) : 1;
      for (const p of particles) {
        p.vy += 0.28; // gravity
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (elapsed < maxMs) confettiRaf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
    confettiRaf = requestAnimationFrame(frame);
  }

  // ---- Interval Countdown ----
  function startIntervalCountdown(seconds) {
    stopIntervalCountdown();
    intervalRemaining = seconds;
    const cdEl = $('interval-countdown');
    const skipBtn = $('btn-skip-interval');
    cdEl.classList.remove('hidden');
    skipBtn.classList.remove('hidden');
    cdEl.textContent = fmtMMSS(intervalRemaining);
    intervalTimer = setInterval(() => {
      intervalRemaining -= 1;
      if (intervalRemaining === 10 && !intervalAlerted10) {
        intervalAlerted10 = true;
        playChime('let', prefs.sound);
        speakAnnouncement('Ten seconds', prefs.voice, getLang(prefs.lang).speechLang);
      }
      if (intervalRemaining <= 0) {
        stopIntervalCountdown();
        playChime('win', prefs.sound);
        vibrate([80, 40, 80], prefs.vibrate);
        speakAnnouncement('Play', prefs.voice, getLang(prefs.lang).speechLang);
      } else {
        cdEl.textContent = fmtMMSS(intervalRemaining);
      }
    }, 1000);
  }

  function stopIntervalCountdown() {
    if (intervalTimer) {
      clearInterval(intervalTimer);
      intervalTimer = null;
    }
    intervalAlerted10 = false;
    $('interval-countdown').classList.add('hidden');
    $('btn-skip-interval').classList.add('hidden');
  }

  // ---- Render Scoreboard ----
  function renderScoreboard() {
    const s = currentState;
    const grid = $('scoreboard-grid');
    grid.classList.toggle('swapped', s.endsSwapped);

    // Sync top pills
    $('mode-singles').classList.toggle('active', config.mode === 'singles');
    $('mode-doubles').classList.toggle('active', config.mode === 'doubles');
    document.querySelectorAll('.format-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.format === config.format);
    });
    $('setup-format').value = config.format;
    $('setup-first-server').value = config.firstServer;
    document.querySelectorAll('.doubles-field').forEach((el) => {
      el.classList.toggle('hidden', config.mode !== 'doubles');
    });

    // Safe textContent for player names
    $('team-name-A').textContent = getDisplayTeamName(config, 'A');
    $('team-name-B').textContent = getDisplayTeamName(config, 'B');
    $('score-A').textContent = String(s.scores.A);
    $('score-B').textContent = String(s.scores.B);
    $('games-A').textContent = String(s.gamesWon.A);
    $('games-B').textContent = String(s.gamesWon.B);
    $('current-game').textContent = String(s.gameNumber);
    $('games-target').textContent = `of ${s.format.totalGames}`;
    $('format-summary').textContent = s.format.fullLabel;

    // Serve & point badges
    $('card-A').classList.toggle('is-serving', !s.matchOver && s.serverSide === 'A');
    $('card-B').classList.toggle('is-serving', !s.matchOver && s.serverSide === 'B');
    $('serve-badge-A').classList.toggle('hidden', s.matchOver || s.serverSide !== 'A');
    $('serve-badge-B').classList.toggle('hidden', s.matchOver || s.serverSide !== 'B');

    const gpA = s.gamePoint.A;
    const gpB = s.gamePoint.B;
    $('point-badge-A').classList.toggle('hidden', !gpA);
    $('point-badge-A').textContent = s.matchPoint.A ? 'MATCH POINT' : 'GAME POINT';
    $('point-badge-B').classList.toggle('hidden', !gpB);
    $('point-badge-B').textContent = s.matchPoint.B ? 'MATCH POINT' : 'GAME POINT';

    $('court-side-A').textContent = s.scores.A % 2 === 0 ? 'Right (Even)' : 'Left (Odd)';
    $('court-side-B').textContent = s.scores.B % 2 === 0 ? 'Right (Even)' : 'Left (Odd)';

    // Mini court naming server and receiver
    const boxes = ['mc-left-top', 'mc-left-bot', 'mc-right-top', 'mc-right-bot'];
    boxes.forEach((id) => {
      const el = $(id);
      el.classList.remove('active-server', 'active-receiver');
      el.textContent = '';
    });
    const isEven = s.serverCourt === 'right';
    const serverOnLeft = (s.serverSide === 'A' && !s.endsSwapped) || (s.serverSide === 'B' && s.endsSwapped);
    const sBox = serverOnLeft ? (isEven ? $('mc-left-bot') : $('mc-left-top')) : isEven ? $('mc-right-top') : $('mc-right-bot');
    const rBox = serverOnLeft ? (isEven ? $('mc-right-top') : $('mc-right-bot')) : isEven ? $('mc-left-bot') : $('mc-left-top');
    sBox.classList.add('active-server');
    sBox.textContent = s.serverPlayerName;
    rBox.classList.add('active-receiver');
    rBox.textContent = s.receiverPlayerName;

    $('serve-instruction').textContent = s.matchOver
      ? 'Match complete.'
      : `${s.serverPlayerName} (${s.serverCourt}) → ${s.receiverPlayerName}`;

    // Completed games chips (safe DOM)
    const cg = $('completed-games');
    cg.textContent = '';
    if (s.completedGames.length === 0) {
      const span = document.createElement('span');
      span.className = 'muted-text';
      span.textContent = '—';
      cg.appendChild(span);
    } else {
      s.completedGames.forEach((g) => {
        const chip = document.createElement('span');
        chip.className = 'set-chip';
        chip.textContent = `G${g.game}: ${g.A}–${g.B}`;
        cg.appendChild(chip);
      });
    }

    // Status banner
    const banner = $('status-banner');
    const info = s.lastEventInfo;
    if (info && (s.matchOver || info.kind === 'interval' || info.kind === 'game_win' || info.kind === 'let' || info.kind === 'card' || info.fault)) {
      banner.classList.remove('hidden');
      banner.classList.toggle('win', s.matchOver);
      $('status-text').textContent = s.matchOver
        ? `🏆 ${getDisplayTeamName(config, s.winner)} wins ${s.gamesWon.A}–${s.gamesWon.B}`
        : info.text;
      $('btn-share-result').classList.toggle('hidden', !s.matchOver);
      $('btn-rematch').classList.toggle('hidden', !s.matchOver);
      $('btn-copy-result-link').classList.toggle('hidden', !s.matchOver);
    } else {
      banner.classList.add('hidden');
      $('btn-share-result').classList.add('hidden');
      $('btn-rematch').classList.add('hidden');
      $('btn-copy-result-link').classList.add('hidden');
    }

    // Doubles per-game server/receiver prompt
    const dBanner = $('doubles-serve-banner');
    if (s.needsGameServeChoice) {
      dBanner.classList.remove('hidden');
      const sSel = $('next-server-player');
      const rSel = $('next-receiver-player');
      const sSide = s.serverSide;
      const rSide = s.receiverSide;
      sSel.textContent = '';
      rSel.textContent = '';
      [0, 1].forEach((idx) => {
        const o1 = document.createElement('option');
        o1.value = String(idx);
        o1.textContent = `Server: ${config.names[sSide][idx]}`;
        sSel.appendChild(o1);
        const o2 = document.createElement('option');
        o2.value = String(idx);
        o2.textContent = `Receiver: ${config.names[rSide][idx]}`;
        rSel.appendChild(o2);
      });
    } else {
      dBanner.classList.add('hidden');
    }

    // Buttons state
    $('score-btn-A').disabled = s.matchOver;
    $('score-btn-B').disabled = s.matchOver;
    $('btn-undo').disabled = events.length === 0;
    $('btn-redo').disabled = redoStack.length === 0;
    $('btn-let').disabled = s.matchOver;
    $('btn-fault').disabled = s.matchOver;
    $('btn-sound-toggle').textContent = prefs.sound ? '🔊 On' : '🔇 Off';

    // Rally Log (safe DOM)
    const rl = $('rally-log');
    rl.textContent = '';
    if (s.currentRallies.length === 0) {
      const m = document.createElement('span');
      m.className = 'muted-text';
      m.textContent = 'Tap a court pad to score.';
      rl.appendChild(m);
    } else {
      s.currentRallies.slice(-24).forEach((r) => {
        const chip = document.createElement('span');
        if (r.type === 'CARD') {
          chip.className = `rally-chip card-${r.card}`;
          chip.textContent = `${r.card.toUpperCase()} ${r.side}`;
        } else if (r.type === 'LET') {
          chip.className = 'rally-chip let';
          chip.textContent = `LET (${r.scoreA}–${r.scoreB})`;
        } else {
          chip.className = `rally-chip side-${r.side.toLowerCase()}`;
          chip.textContent = `${r.side}: ${r.scoreA}–${r.scoreB}`;
        }
        rl.appendChild(chip);
      });
    }

    renderInsights();
  }

  function renderInsights() {
    const ins = currentState.insights;
    const pctA = ins.pointsServed.A ? Math.round((ins.pointsWonOnServe.A / ins.pointsServed.A) * 100) : 0;
    const pctB = ins.pointsServed.B ? Math.round((ins.pointsWonOnServe.B / ins.pointsServed.B) * 100) : 0;
    $('stat-serve-a').textContent = `${pctA}%`;
    $('stat-serve-b').textContent = `${pctB}%`;
    $('stat-run').textContent = ins.longestRun.side ? `${ins.longestRun.side} ×${ins.longestRun.count}` : '—';
    const liveDur = config.startedAt ? Math.round((Date.now() - config.startedAt) / 1000) : ins.durationSeconds;
    const durText = fmtMMSS(currentState.matchOver ? ins.durationSeconds : liveDur);
    $('stat-duration').textContent = durText;
    $('match-timer').textContent = durText;

    // Two-tone filled Momentum SVG chart
    const svg = $('momentum-svg');
    const data = ins.momentum;
    if (data.length === 0) {
      svg.innerHTML = `<line x1="0" y1="36" x2="360" y2="36" stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="4 4"/>`;
    } else {
      const maxAbs = Math.max(4, ...data.map((v) => Math.abs(v)));
      const pts = data.map((v, i) => {
        const x = data.length === 1 ? 180 : (i / (data.length - 1)) * 350 + 5;
        const y = 36 - (v / maxAbs) * 28;
        return [x, y];
      });
      const lineStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const firstX = pts[0][0].toFixed(1);
      const lastX = pts[pts.length - 1][0].toFixed(1);
      const areaPath = `M ${firstX},36 L ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')} L ${lastX},36 Z`;
      const lastVal = data[data.length - 1];
      const accentCol = lastVal >= 0 ? 'var(--court)' : 'var(--amber)';
      svg.innerHTML = `
        <line x1="0" y1="36" x2="360" y2="36" stroke="currentColor" stroke-opacity="0.25" stroke-dasharray="4 4"/>
        <path d="${areaPath}" fill="${accentCol}" fill-opacity="0.18"/>
        <polyline fill="none" stroke="${accentCol}" stroke-width="2.5" stroke-linejoin="round" points="${lineStr}"/>
        <circle cx="${lastX}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="3.5" fill="${accentCol}"/>`;
    }

    // Live Coach Insights
    const tipsEl = $('coach-tips');
    tipsEl.textContent = '';
    generateCoachingInsights(currentState).forEach((tip) => {
      const li = document.createElement('li');
      li.textContent = tip;
      tipsEl.appendChild(li);
    });
  }

  // ---- Share Result as PNG Image ----
  async function shareResultImage() {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b6b4d';
    ctx.fillRect(0, 0, 720, 420);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 672, 372);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('ShuttleScore Match Result', 48, 76);
    ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(`${getDisplayTeamName(config, 'A')}  ${currentState.gamesWon.A} – ${currentState.gamesWon.B}  ${getDisplayTeamName(config, 'B')}`, 48, 165);
    ctx.font = '24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`Winner: ${getDisplayTeamName(config, currentState.winner)}`, 48, 220);
    ctx.fillStyle = '#e6f2ec';
    const sets = currentState.completedGames.map((g) => `G${g.game}: ${g.A}–${g.B}`).join('   ');
    ctx.fillText(sets, 48, 285);
    ctx.font = '18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(`${currentState.format.fullLabel}  ·  ${fmtMMSS(currentState.insights.durationSeconds)}`, 48, 345);

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'shuttlescore-result.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'ShuttleScore Match Result' });
          return;
        } catch {
          // Fall through to download
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shuttlescore-result.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }

  // ---- Rules Guide ----
  function renderRuleCategories() {
    const el = $('rules-category-pills');
    el.textContent = '';
    RULE_CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-pill ${cat === activeRuleCat ? 'active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        activeRuleCat = cat;
        renderRuleCategories();
        renderRules();
      });
      el.appendChild(btn);
    });
  }

  function renderRules() {
    const q = $('rules-search').value.trim().toLowerCase();
    const container = $('rules-container');
    container.textContent = '';
    const filtered = RULES_DATA.filter((r) => {
      if (activeRuleCat !== 'All' && r.category !== activeRuleCat) return false;
      if (!q) return true;
      return `${r.category} ${r.title} ${r.is2027 ? '2027' : ''} ${r.items.join(' ')}`.toLowerCase().includes(q);
    });
    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'No rules match that search.';
      container.appendChild(empty);
      return;
    }
    filtered.forEach((r) => {
      const card = document.createElement('article');
      card.className = 'rule-card';

      const hdr = document.createElement('div');
      hdr.className = 'rule-card-header';
      const cat = document.createElement('span');
      cat.className = 'rule-card-cat';
      cat.textContent = r.category;
      hdr.appendChild(cat);

      if (r.is2027) {
        const b = document.createElement('span');
        b.className = 'badge-2027';
        b.textContent = 'New 4 Jan 2027';
        cat.appendChild(b);
      }

      if (r.demoId) {
        const demoBtn = document.createElement('button');
        demoBtn.type = 'button';
        demoBtn.className = 'watch-demo-btn';
        demoBtn.textContent = '▶ Watch demo';
        demoBtn.addEventListener('click', () => {
          theaterMode = 'watch';
          const idx = DEMO_CLIPS.findIndex((c) => c.id === r.demoId);
          if (idx >= 0) selectClip(idx, 'legal', true);
          $('video-theater').scrollIntoView({ behavior: 'smooth' });
        });
        hdr.appendChild(demoBtn);
      }

      const h3 = document.createElement('h3');
      h3.textContent = r.title;
      const ul = document.createElement('ul');
      r.items.forEach((txt) => {
        const li = document.createElement('li');
        li.textContent = txt;
        ul.appendChild(li);
      });
      card.append(hdr, h3, ul);
      container.appendChild(card);
    });
  }

  // ---- Video Theater & Spot the Fault ----
  function renderPlaylist() {
    const el = $('video-playlist-items');
    el.textContent = '';
    DEMO_CLIPS.forEach((clip, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `playlist-item ${idx === clipIndex ? 'active' : ''}`;
      const t = document.createElement('span');
      t.className = 'playlist-item-title';
      t.textContent = clip.title;
      const s = document.createElement('span');
      s.className = 'playlist-item-sub';
      s.textContent = `${clip.category} · ${clip.duration}s`;
      btn.append(t, s);
      btn.addEventListener('click', () => selectClip(idx, clipVariant, true));
      el.appendChild(btn);
    });
  }

  function updateTheaterFrame() {
    const clip = DEMO_CLIPS[clipIndex];
    const hideVerdict = theaterMode === 'quiz' && !quizAnswered;
    const canvas = $('demo-stage-3d');
    const { caption } = render3DScene(canvas, clip, clipVariant, vidProgress, activeCam, { hideVerdict });
    $('video-caption-bar').textContent = caption;
    $('vid-scrubber').value = String(Math.round(vidProgress * 100));
    $('vid-time').textContent = `${(vidProgress * clip.duration).toFixed(1)}s`;
    $('vid-play-btn').textContent = vidPlaying ? '❚❚ Pause' : '▶ Play';

    document.querySelectorAll('.cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === activeCamPreset);
    });

    const vData = clip.variants[clipVariant];
    const badge = $('video-verdict-badge');
    if (hideVerdict) {
      badge.textContent = 'QUIZ ?';
      badge.className = 'verdict-badge let';
      $('video-explanation').textContent = '';
    } else {
      badge.textContent = vData.verdict;
      badge.className = `verdict-badge ${vData.verdict.toLowerCase()}`;
      $('video-explanation').textContent = vData.explanation;
    }
    $('vid-compare-btn').textContent = clipVariant === 'legal' ? 'Compare Fault/Let' : 'Compare Legal';
    $('vid-compare-btn').classList.toggle('hidden', theaterMode === 'quiz');
    $('quiz-box').classList.toggle('hidden', theaterMode !== 'quiz');
    $('demo-mode-watch').classList.toggle('active', theaterMode === 'watch');
    $('demo-mode-quiz').classList.toggle('active', theaterMode === 'quiz');
  }

  function selectClip(idx, variant = 'legal', autoPlay = false) {
    clipIndex = idx;
    clipVariant = variant;
    vidProgress = 0;
    vidLastTs = null;
    autoFreezeFired = false;
    const presetKey = DEMO_CLIPS[idx].defaultCam || 'broadcast';
    activeCamPreset = presetKey;
    activeCam = { ...CAMERA_PRESETS[presetKey] };
    renderPlaylist();
    updateTheaterFrame();
    if (autoPlay) startVid();
    else pauseVid();
  }

  function startQuizRound() {
    theaterMode = 'quiz';
    quizAnswered = false;
    $('quiz-feedback').textContent = '';
    $('btn-next-quiz').classList.add('hidden');
    // Adaptive weighting: prioritize clips missed before
    const pool = [];
    DEMO_CLIPS.forEach((clip, i) => {
      const weight = 1 + Math.min(4, Number(quizMisses[clip.id] || 0));
      for (let w = 0; w < weight; w += 1) pool.push(i);
    });
    const idx = pool[Math.floor(Math.random() * pool.length)];
    const variant = Math.random() < 0.5 ? 'legal' : 'fault';
    quizAnswer = DEMO_CLIPS[idx].variants[variant].verdict;
    selectClip(idx, variant, true);
  }

  function vidTick(ts) {
    if (!vidPlaying) return;
    if (vidLastTs === null) vidLastTs = ts;
    const dt = (ts - vidLastTs) / 1000;
    vidLastTs = ts;
    const clip = DEMO_CLIPS[clipIndex];
    const speed = Number($('vid-speed').value) || 1;
    const prevP = vidProgress;
    vidProgress += (dt * speed) / clip.duration;
    // Optional Auto-Freeze at the key ruling moment so user can orbit in 3D
    if (prefs.autoFreeze && !autoFreezeFired && prevP < clip.freezeAt && vidProgress >= clip.freezeAt) {
      vidProgress = clip.freezeAt;
      autoFreezeFired = true;
      vidPlaying = false;
    }
    if (vidProgress >= 1) {
      vidProgress = 1;
      vidPlaying = false;
    }
    updateTheaterFrame();
    if (vidPlaying) vidRaf = requestAnimationFrame(vidTick);
  }

  function startVid() {
    if (vidProgress >= 1) vidProgress = 0;
    vidPlaying = true;
    vidLastTs = null;
    if (vidRaf) cancelAnimationFrame(vidRaf);
    vidRaf = requestAnimationFrame(vidTick);
    updateTheaterFrame();
  }

  function pauseVid() {
    vidPlaying = false;
    if (vidRaf) cancelAnimationFrame(vidRaf);
    vidRaf = null;
    updateTheaterFrame();
  }

  // ---- History ----
  function renderClubLeaderboard() {
    const card = $('club-leaderboard-card');
    const el = $('club-leaderboard');
    const board = getClubLeaderboard(history);
    if (board.length === 0) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    el.textContent = '';
    board.slice(0, 12).forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lb-pill';
      const rank = document.createElement('span');
      rank.className = 'lb-rank';
      rank.textContent = `#${idx + 1}`;
      const label = document.createTextNode(` ${p.name} · ${p.rating}`);
      btn.append(rank, label);
      btn.addEventListener('click', () => openPlayerModal(p.name));
      el.appendChild(btn);
    });
  }

  function renderHistory() {
    renderClubLeaderboard();
    $('history-count').textContent = String(history.length);
    const q = $('history-search').value.trim().toLowerCase();
    const modeFilter = $('history-mode-filter').value;
    const list = $('history-list');
    list.textContent = '';

    // Rivalry card: most frequently played matchup
    const pairCounts = new Map();
    history.forEach((h) => {
      const k = [h.nameA, h.nameB].sort().join(' vs ');
      pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
    });
    const topRival = [...pairCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    $('rivalry-card').textContent = topRival && topRival[1] >= 2 ? `🔥 Top Rivalry: ${topRival[0]} (${topRival[1]} matches)` : '';

    const filtered = history.filter((h) => {
      if (modeFilter !== 'all' && h.mode !== modeFilter) return false;
      if (!q) return true;
      return `${h.nameA} ${h.nameB} ${h.format} ${h.mode}`.toLowerCase().includes(q);
    });
    if (filtered.length === 0) {
      const p = document.createElement('p');
      p.className = 'muted-text';
      p.textContent = history.length === 0 ? 'No saved matches yet.' : 'No matches found for that search.';
      list.appendChild(p);
      return;
    }
    filtered.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'history-item';

      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `${h.nameA} vs ${h.nameB}`;
      const meta = document.createElement('div');
      meta.className = 'muted-text';
      const wName = h.winner === 'A' ? h.nameA : h.nameB;
      meta.textContent = `Winner: ${wName} (${h.gamesWonA}–${h.gamesWonB}) · ${h.mode} · ${h.format} · ${fmtMMSS(h.durationSeconds || 0)} · ${h.date}`;
      info.append(title, meta);

      const right = document.createElement('div');
      const chip = document.createElement('span');
      chip.className = 'set-chip';
      chip.textContent = h.completedGames.map((g) => `${g.A}–${g.B}`).join(', ');
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-sm btn-danger-outline';
      del.textContent = 'Delete';
      del.addEventListener('click', () => {
        history = history.filter((item) => item.id !== h.id);
        saveHistory(history);
        renderHistory();
      });
      right.append(chip, del);
      row.append(info, right);
      list.appendChild(row);
    });
  }

  // ---- Tournament ----
  function switchTab(tabName) {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
  }

  function formatTeam(team) {
    return team.join(' + ');
  }

  function openTournamentMatch(match) {
    if (!tournament) return;
    config = normalizeConfig({
      mode: tournament.mode === 'singles' ? 'singles' : 'doubles',
      format: tournament.format,
      firstServer: 'A',
      firstServerPlayer: 0,
      firstReceiverPlayer: 0,
      names: {
        A: [match.teamA[0] || 'Player A1', match.teamA[1] || 'Player A2'],
        B: [match.teamB[0] || 'Player B1', match.teamB[1] || 'Player B2'],
      },
      startedAt: null,
    });
    events = [];
    redoStack = [];
    historySavedId = null;
    activeTournamentMatchId = match.id;
    stopIntervalCountdown();
    currentState = replayMatch(config, events);
    persistLive();

    $('name-A1').value = config.names.A[0];
    $('name-A2').value = config.names.A[1];
    $('name-B1').value = config.names.B[0];
    $('name-B2').value = config.names.B[1];
    renderScoreboard();
    switchTab('scorer');
  }

  function openEditResultModal(match) {
    editingTournamentMatchId = match.id;
    const tA = formatTeam(match.teamA);
    const tB = formatTeam(match.teamB);
    $('t-edit-teams').textContent = `${tA} vs ${tB}`;
    $('t-edit-label-a').textContent = `Game 1 — ${tA}`;
    $('t-edit-label-b').textContent = `Game 1 — ${tB}`;
    const games = match.result?.games || [];
    $('t-edit-score-a').value = String(games[0] ? games[0].A : 15);
    $('t-edit-score-b').value = String(games[0] ? games[0].B : 10);
    $('t-edit-g2-a').value = games[1] ? String(games[1].A) : '';
    $('t-edit-g2-b').value = games[1] ? String(games[1].B) : '';
    $('t-edit-g3-a').value = games[2] ? String(games[2].A) : '';
    $('t-edit-g3-b').value = games[2] ? String(games[2].B) : '';
    $('t-edit-modal').classList.remove('hidden');
  }

  function renderTournament() {
    const activeView = $('t-active-view');
    const resetBtn = $('btn-t-reset');
    const winnerBanner = $('t-winner-banner');

    if (!tournament) {
      activeView.classList.add('hidden');
      resetBtn.classList.add('hidden');
      winnerBanner.classList.add('hidden');
      $('t-progress-bar-wrap').classList.add('hidden');
      $('t-knockout-card').classList.add('hidden');
      return;
    }

    activeView.classList.remove('hidden');
    resetBtn.classList.remove('hidden');
    $('t-progress-bar-wrap').classList.remove('hidden');
    $('t-names-input').value = tournament.players.join('\n');
    $('t-mode').value = tournament.mode;
    $('t-format').value = tournament.format;

    const doneCount = tournament.matches.filter((m) => m.status === 'completed').length;
    const totalCount = tournament.matches.length;
    $('t-progress-label').textContent = `${doneCount} / ${totalCount} completed`;
    $('t-tie-note').textContent =
      tournament.mode === 'singles' ? 'Wins → H2H (2-way) → GD → PD' : 'Individual: Wins → GD → PD';

    const standings = computeStandings(tournament.players, tournament.mode, tournament.matches);
    const nextPending = tournament.matches.find((m) => m.status === 'pending') || null;
    const pctDone = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
    $('t-progress-fill').style.width = `${pctDone}%`;
    const playNextBtn = $('btn-t-play-next');
    if (nextPending) {
      $('t-next-summary').textContent = `${pctDone}% complete · Next: ${formatTeam(nextPending.teamA)} vs ${formatTeam(nextPending.teamB)}`;
      playNextBtn.classList.remove('hidden');
      playNextBtn.onclick = () => openTournamentMatch(nextPending);
    } else {
      $('t-next-summary').textContent = `100% complete — all ${totalCount} matches finished`;
      playNextBtn.classList.add('hidden');
    }

    // Winner banner & Knockout Finals CTA
    const startKoBtn = $('btn-t-start-ko');
    if (doneCount === totalCount && totalCount > 0 && standings.length > 0) {
      winnerBanner.classList.remove('hidden');
      winnerBanner.textContent = `🏆 Round-Robin Leader: ${standings[0].name} (${standings[0].won}W–${standings[0].lost}L, PD ${standings[0].pointDiff >= 0 ? '+' : ''}${standings[0].pointDiff})`;
      startKoBtn.classList.toggle('hidden', standings.length < 4 || Boolean(tournament.knockout));
    } else {
      winnerBanner.classList.add('hidden');
      startKoBtn.classList.add('hidden');
    }

    renderKnockoutBracket();

    // Schedule list (safe textContent)
    const listEl = $('t-schedule-list');
    listEl.textContent = '';
    tournament.matches.forEach((m, idx) => {
      const card = document.createElement('div');
      const isNext = nextPending && m.id === nextPending.id;
      card.className = `t-match-card ${isNext ? 'next-match' : ''} ${m.status === 'completed' ? 'completed' : ''}`;

      const main = document.createElement('div');
      main.className = 't-match-main';

      const teams = document.createElement('div');
      teams.className = 't-match-teams';
      if (isNext) {
        const badge = document.createElement('span');
        badge.className = 't-next-badge';
        badge.textContent = 'Next';
        teams.appendChild(badge);
      }
      const txt = document.createTextNode(`#${idx + 1}: ${formatTeam(m.teamA)} vs ${formatTeam(m.teamB)}`);
      teams.appendChild(txt);
      main.appendChild(teams);

      const meta = document.createElement('div');
      meta.className = 'muted-text';
      if (m.status === 'completed' && m.result) {
        const scoresStr = m.result.games.map((g) => `${g.A}–${g.B}`).join(', ');
        const wTeam = m.result.winner === 'A' ? formatTeam(m.teamA) : formatTeam(m.teamB);
        meta.textContent = `Winner: ${wTeam} (${scoresStr})`;
      } else {
        meta.textContent = 'Pending';
      }
      if (m.resting && m.resting.length > 0 && tournament.mode === 'doubles') {
        const rest = document.createElement('span');
        rest.className = 't-rest-pill';
        rest.textContent = `Rest: ${m.resting.join(', ')}`;
        meta.appendChild(rest);
      }
      main.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 't-btn-row';
      if (m.status === 'pending') {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = `btn btn-sm ${isNext ? 'btn-primary' : 'btn-ghost'}`;
        playBtn.textContent = 'Play';
        playBtn.addEventListener('click', () => openTournamentMatch(m));
        actions.appendChild(playBtn);
      } else {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-sm btn-ghost';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => openEditResultModal(m));
        actions.appendChild(editBtn);
      }

      card.append(main, actions);
      listEl.appendChild(card);
    });

    // Standings table (safe textContent) with Elo rating
    const eloMap = computeEloRatings(history);
    const tbody = $('t-standings-body');
    tbody.textContent = '';
    standings.forEach((r) => {
      const tr = document.createElement('tr');
      const elo = eloMap.get(r.name.toLowerCase())?.rating ?? 1200;
      const cells = [
        String(r.rank),
        r.name,
        String(elo),
        String(r.played),
        String(r.won),
        String(r.lost),
        `${r.gameDiff >= 0 ? '+' : ''}${r.gameDiff}`,
        `${r.pointDiff >= 0 ? '+' : ''}${r.pointDiff}`,
      ];
      cells.forEach((val, colIdx) => {
        const td = document.createElement('td');
        if (colIdx === 1) {
          const pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.className = 'player-link-btn';
          pBtn.textContent = val;
          pBtn.addEventListener('click', () => openPlayerModal(val));
          td.appendChild(pBtn);
        } else {
          td.textContent = val;
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  function renderKnockoutBracket() {
    const card = $('t-knockout-card');
    const ko = tournament?.knockout;
    if (!ko || !Array.isArray(ko.matches)) {
      card.classList.add('hidden');
      return;
    }
    advanceKnockoutBracket(ko);
    card.classList.remove('hidden');
    $('t-ko-subtitle').textContent =
      ko.mode === 'doubles'
        ? 'Balanced Final seeded from top 4 individuals (#1+#4 vs #2+#3).'
        : 'Top 4 seeded Semifinals (#1 vs #4, #2 vs #3) → 3rd Place & Grand Final.';

    const champ = getKnockoutChampion(ko);
    const champEl = $('t-ko-champion');
    if (champ) {
      champEl.classList.remove('hidden');
      champEl.textContent = `🥇 Knockout Champion: ${champ}`;
    } else {
      champEl.classList.add('hidden');
    }

    const grid = $('t-ko-bracket');
    grid.textContent = '';
    ko.matches.forEach((m) => {
      const box = document.createElement('div');
      box.className = `ko-card ${m.id === 'ko-final' ? 'ko-final' : ''} ${m.status === 'locked' ? 'ko-locked' : ''}`;

      const stage = document.createElement('span');
      stage.className = 'ko-stage';
      stage.textContent = m.stage;

      const teams = document.createElement('strong');
      teams.textContent = `${formatTeam(m.teamA)} vs ${formatTeam(m.teamB)}`;

      const status = document.createElement('span');
      status.className = 'muted-text';
      if (m.status === 'completed' && m.result) {
        const w = m.result.winner === 'A' ? formatTeam(m.teamA) : formatTeam(m.teamB);
        const sc = m.result.games.map((g) => `${g.A}–${g.B}`).join(', ');
        status.textContent = `Winner: ${w} (${sc})`;
      } else if (m.status === 'locked') {
        status.textContent = 'Finish semifinals to unlock';
      } else {
        status.textContent = 'Ready to play';
      }

      box.append(stage, teams, status);
      if (m.status === 'pending') {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'btn btn-sm btn-primary';
        playBtn.textContent = 'Play';
        playBtn.addEventListener('click', () => openTournamentMatch(m));
        box.appendChild(playBtn);
      } else if (m.status === 'completed') {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-sm btn-ghost';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => openEditResultModal(m));
        box.appendChild(editBtn);
      }
      grid.appendChild(box);
    });
  }

  function openPlayerModal(playerName) {
    const st = computePlayerStats(playerName, history);
    $('pm-title').textContent = st.name;
    $('pm-elo').textContent = String(st.elo);
    $('pm-wl').textContent = `${st.wins}–${st.losses}`;
    $('pm-pct').textContent = `${st.winPct}%`;
    $('pm-played').textContent = String(st.played);

    // Render Elo Trend SVG chart
    const eloPts = computeEloHistory(playerName, history);
    const lastDelta = eloPts[eloPts.length - 1].rating - 1200;
    $('pm-elo-delta').textContent = `${lastDelta >= 0 ? '+' : ''}${lastDelta} vs 1200 base`;
    const svg = $('pm-elo-svg');
    const vals = eloPts.map((p) => p.rating);
    const minV = Math.min(1180, ...vals) - 10;
    const maxV = Math.max(1220, ...vals) + 10;
    const span = Math.max(20, maxV - minV);
    const coords = eloPts.map((p, i) => {
      const x = eloPts.length === 1 ? 180 : 18 + (i / (eloPts.length - 1)) * 324;
      const y = 78 - ((p.rating - minV) / span) * 64;
      return [x, y, p.rating];
    });
    const baseY = (78 - ((1200 - minV) / span) * 64).toFixed(1);
    const strokeCol = lastDelta >= 0 ? 'var(--court)' : 'var(--amber)';
    const lineStr = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaStr = `M ${coords[0][0].toFixed(1)},${baseY} L ${coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')} L ${coords[coords.length - 1][0].toFixed(1)},${baseY} Z`;
    const dots = coords.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${strokeCol}"/>`).join('');
    svg.innerHTML = `
      <line x1="12" y1="${baseY}" x2="348" y2="${baseY}" stroke="currentColor" stroke-opacity="0.25" stroke-dasharray="4 4"/>
      <text x="12" y="13" fill="currentColor" fill-opacity="0.55" font-size="9">${Math.round(maxV)}</text>
      <text x="12" y="88" fill="currentColor" fill-opacity="0.55" font-size="9">${Math.round(minV)}</text>
      <path d="${areaStr}" fill="${strokeCol}" fill-opacity="0.14"/>
      <polyline fill="none" stroke="${strokeCol}" stroke-width="2.4" stroke-linejoin="round" points="${lineStr}"/>
      ${dots}`;

    const h2hEl = $('pm-h2h');
    h2hEl.textContent = '';
    if (st.headToHead.length === 0) {
      const p = document.createElement('p');
      p.className = 'muted-text';
      p.textContent = 'No saved matches yet for this player.';
      h2hEl.appendChild(p);
    } else {
      st.headToHead.forEach((opp) => {
        const row = document.createElement('div');
        row.className = 'history-item';
        const name = document.createElement('strong');
        name.textContent = `vs ${opp.name}`;
        const rec = document.createElement('span');
        rec.className = 'set-chip';
        rec.textContent = `${opp.won}W – ${opp.lost}L`;
        row.append(name, rec);
        h2hEl.appendChild(row);
      });
    }
    $('player-modal').classList.remove('hidden');
  }

  function renderRosterOptions() {
    const sel = $('t-roster-select');
    sel.textContent = '';
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = 'Load saved roster…';
    sel.appendChild(blank);
    Object.keys(savedRosters).sort().forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = `${name} (${savedRosters[name].length})`;
      sel.appendChild(opt);
    });
    $('btn-t-delete-roster').classList.toggle('hidden', !sel.value);
  }

  function createOrShuffleTournament(shuffle, useElo = false) {
    const rawMode = $('t-mode').value;
    const mode = rawMode === 'doubles' || rawMode === 'fixed-doubles' ? rawMode : 'singles';
    const format = $('t-format').value;
    const errEl = $('t-error');
    const validated = parseAndValidateNames($('t-names-input').value, mode === 'fixed-doubles' ? 'singles' : mode);
    if (!validated.ok) {
      errEl.textContent = validated.error;
      errEl.classList.remove('hidden');
      return;
    }
    errEl.classList.add('hidden');
    if (tournament && tournament.matches.some((m) => m.status === 'completed')) {
      if (!window.confirm('Generating a new schedule will clear completed tournament results. Continue?')) return;
    }
    const orderedPlayers = useElo && mode !== 'fixed-doubles' ? sortPlayersByElo(validated.players, history) : validated.players;
    const matches = generateSchedule(orderedPlayers, mode, { shuffle: shuffle && !useElo });
    if (matches.length === 0) {
      errEl.textContent = 'Need at least 2 fixed teams (e.g. "A + B", "C + D").';
      errEl.classList.remove('hidden');
      return;
    }
    const standingsPlayers = mode === 'fixed-doubles'
      ? [...new Set(matches.flatMap((m) => [...m.teamA, ...m.teamB]))]
      : orderedPlayers;
    tournament = {
      players: standingsPlayers,
      mode,
      format,
      matches,
      createdAt: Date.now(),
    };
    saveTournament(tournament);
    renderTournament();
  }

  // ---- Wire Events ----
  function initEvents() {
    // Tabs
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Scoring pads & actions
    $('score-btn-A').addEventListener('click', (e) => scorePoint('A', false, e));
    $('score-btn-B').addEventListener('click', (e) => scorePoint('B', false, e));
    document.querySelectorAll('.btn-sub-point').forEach((b) => {
      b.addEventListener('click', () => removeLastPoint(b.dataset.sub));
    });
    $('btn-undo').addEventListener('click', undo);
    $('btn-redo').addEventListener('click', redo);
    $('btn-let').addEventListener('click', () => commitEvent({ type: 'LET' }));
    $('btn-fault').addEventListener('click', () => {
      if (!currentState.matchOver) scorePoint(currentState.receiverSide, true);
    });
    $('btn-swap-ends').addEventListener('click', () => commitEvent({ type: 'SWAP_ENDS' }));
    $('btn-new-match').addEventListener('click', () => newMatch(false));
    $('btn-skip-interval').addEventListener('click', stopIntervalCountdown);
    $('btn-share-result').addEventListener('click', shareResultImage);
    $('btn-rematch').addEventListener('click', () => {
      config = normalizeConfig({
        ...config,
        firstServer: config.firstServer === 'A' ? 'B' : 'A',
        startedAt: null,
      });
      events = [];
      redoStack = [];
      historySavedId = null;
      activeTournamentMatchId = null;
      stopIntervalCountdown();
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
    });

    $('btn-confirm-game-serve').addEventListener('click', () => {
      commitEvent({
        type: 'SET_GAME_SERVE',
        game: currentState.gameNumber,
        serverSide: currentState.serverSide,
        serverPlayer: Number($('next-server-player').value),
        receiverPlayer: Number($('next-receiver-player').value),
      });
    });

    // Quick mode/format pills
    $('mode-singles').addEventListener('click', () => {
      config.mode = 'singles';
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
    });
    $('mode-doubles').addEventListener('click', () => {
      config.mode = 'doubles';
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
    });
    document.querySelectorAll('.format-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (events.length > 0 && !currentState.matchOver) {
          if (!window.confirm('Changing format will start a new match. Continue?')) return;
        }
        config.format = btn.dataset.format;
        newMatch(true);
      });
    });

    // Theme, Umpire Mode, Sound
    $('btn-theme-toggle').addEventListener('click', () => {
      prefs.theme = prefs.theme === 'night' ? 'sunlit' : 'night';
      savePrefs(prefs);
      applyTheme();
    });
    $('btn-sound-toggle').addEventListener('click', () => {
      prefs.sound = !prefs.sound;
      savePrefs(prefs);
      renderScoreboard();
    });
    $('btn-umpire-mode').addEventListener('click', () => {
      document.body.classList.add('umpire-mode');
      document.documentElement.requestFullscreen?.().catch(() => {});
    });
    $('btn-exit-umpire').addEventListener('click', () => {
      document.body.classList.remove('umpire-mode');
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    });

    // Setup Modal
    $('btn-open-setup').addEventListener('click', () => $('setup-modal').classList.remove('hidden'));
    $('btn-close-setup').addEventListener('click', () => $('setup-modal').classList.add('hidden'));
    $('setup-modal').addEventListener('click', (e) => {
      if (e.target === $('setup-modal')) $('setup-modal').classList.add('hidden');
    });
    $('setup-format').addEventListener('change', (e) => {
      config.format = e.target.value;
      newMatch(true);
    });
    $('setup-first-server').addEventListener('change', (e) => {
      config.firstServer = e.target.value;
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
    });
    ['name-A1', 'name-A2', 'name-B1', 'name-B2'].forEach((id) => {
      $(id).addEventListener('input', () => {
        config = normalizeConfig({
          ...config,
          names: {
            A: [$('name-A1').value, $('name-A2').value],
            B: [$('name-B1').value, $('name-B2').value],
          },
        });
        currentState = replayMatch(config, events);
        persistLive();
        renderScoreboard();
      });
    });
    $('pref-voice').addEventListener('change', (e) => {
      prefs.voice = e.target.checked;
      savePrefs(prefs);
    });
    $('pref-vibrate').addEventListener('change', (e) => {
      prefs.vibrate = e.target.checked;
      savePrefs(prefs);
    });
    $('pref-wakelock').addEventListener('change', async (e) => {
      prefs.wakeLock = e.target.checked;
      savePrefs(prefs);
      await setWakeLock(prefs.wakeLock);
    });

    // Rules & Video Theater
    $('rules-search').addEventListener('input', renderRules);
    $('court-view-singles').addEventListener('click', () => {
      $('court-view-singles').classList.add('active');
      $('court-view-doubles').classList.remove('active');
      $('singles-highlight').setAttribute('opacity', '1');
      $('doubles-highlight').setAttribute('opacity', '0');
      $('court-caption').textContent = 'Singles: inner side lines (5.18 m wide) and full length (13.4 m).';
    });
    $('court-view-doubles').addEventListener('click', () => {
      $('court-view-doubles').classList.add('active');
      $('court-view-singles').classList.remove('active');
      $('singles-highlight').setAttribute('opacity', '0');
      $('doubles-highlight').setAttribute('opacity', '1');
      $('court-caption').textContent = 'Doubles: outer side lines (6.10 m). Back 0.76 m strip applies ONLY to the serve.';
    });

    $('demo-mode-watch').addEventListener('click', () => {
      theaterMode = 'watch';
      updateTheaterFrame();
    });
    $('demo-mode-quiz').addEventListener('click', startQuizRound);
    $('vid-play-btn').addEventListener('click', () => (vidPlaying ? pauseVid() : startVid()));
    $('vid-restart-btn').addEventListener('click', () => {
      vidProgress = 0;
      startVid();
    });
    $('vid-compare-btn').addEventListener('click', () => {
      selectClip(clipIndex, clipVariant === 'legal' ? 'fault' : 'legal', true);
    });
    $('vid-scrubber').addEventListener('input', (e) => {
      pauseVid();
      vidProgress = Number(e.target.value) / 100;
      updateTheaterFrame();
    });

    // 3D Camera presets & drag-to-orbit
    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.cam;
        if (!CAMERA_PRESETS[key]) return;
        activeCamPreset = key;
        activeCam = { ...CAMERA_PRESETS[key] };
        updateTheaterFrame();
      });
    });

    const stageCanvas = $('demo-stage-3d');
    stageCanvas.addEventListener('pointerdown', (e) => {
      dragOrbit = { x: e.clientX, y: e.clientY, yaw: activeCam.yaw, pitch: activeCam.pitch };
      stageCanvas.setPointerCapture?.(e.pointerId);
    });
    stageCanvas.addEventListener('pointermove', (e) => {
      if (!dragOrbit) return;
      activeCamPreset = '';
      activeCam.yaw = dragOrbit.yaw - (e.clientX - dragOrbit.x) * 0.008;
      activeCam.pitch = Math.max(0.08, Math.min(1.45, dragOrbit.pitch + (e.clientY - dragOrbit.y) * 0.007));
      updateTheaterFrame();
    });
    ['pointerup', 'pointercancel'].forEach((ev) => {
      stageCanvas.addEventListener(ev, () => { dragOrbit = null; });
    });
    window.addEventListener('resize', () => updateTheaterFrame());
    document.querySelectorAll('.quiz-guess').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (quizAnswered) return;
        quizAnswered = true;
        quizTotal += 1;
        const guess = btn.dataset.guess;
        const correct = guess === quizAnswer;
        if (correct) {
          quizScore += 1;
          quizStreak += 1;
          localStorage.setItem('shuttlescore_quiz_streak_v1', String(quizStreak));
        } else {
          quizStreak = 0;
          localStorage.setItem('shuttlescore_quiz_streak_v1', '0');
          const cid = DEMO_CLIPS[clipIndex].id;
          quizMisses[cid] = (quizMisses[cid] || 0) + 1;
          saveQuizMisses(quizMisses);
        }
        $('quiz-streak').textContent = `Streak: ${quizStreak}`;
        $('quiz-score').textContent = `Score: ${quizScore} / ${quizTotal}`;
        $('quiz-feedback').textContent = `${correct ? '✓ Correct!' : `✕ Not quite — it is ${quizAnswer}.`} ${DEMO_CLIPS[clipIndex].variants[clipVariant].explanation}`;
        $('btn-next-quiz').classList.remove('hidden');
        updateTheaterFrame();
      });
    });
    $('btn-next-quiz').addEventListener('click', startQuizRound);
    $('btn-reset-quiz').addEventListener('click', () => {
      if (!window.confirm('Reset Spot the Fault score and missed-rule tracking?')) return;
      quizScore = 0;
      quizTotal = 0;
      quizStreak = 0;
      localStorage.setItem('shuttlescore_quiz_streak_v1', '0');
      quizMisses = {};
      saveQuizMisses(quizMisses);
      $('quiz-streak').textContent = 'Streak: 0';
      $('quiz-score').textContent = 'Score: 0 / 0';
      $('quiz-feedback').textContent = 'Quiz stats reset.';
    });

    // History
    $('history-search').addEventListener('input', renderHistory);
    $('btn-clear-history').addEventListener('click', () => {
      if (history.length === 0) return;
      if (!window.confirm('Delete ALL saved match history?')) return;
      history = [];
      saveHistory(history);
      renderHistory();
    });
    $('btn-export-csv').addEventListener('click', () => {
      const blob = new Blob([exportHistoryCSV(history)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shuttlescore-history.csv';
      a.click();
      URL.revokeObjectURL(url);
    });
    $('btn-export-history').addEventListener('click', () => {
      const blob = new Blob([exportHistoryJSON(history)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shuttlescore-history.json';
      a.click();
      URL.revokeObjectURL(url);
    });
    $('import-history-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const result = parseImportedHistory(text);
      if (!result.ok) {
        $('history-status').textContent = `Import error: ${result.error}`;
      } else {
        const existingIds = new Set(history.map((h) => String(h.id)));
        const added = result.matches.filter((m) => !existingIds.has(String(m.id)));
        history = [...added, ...history];
        saveHistory(history);
        renderHistory();
        $('history-status').textContent = `Imported ${added.length} match(es)${result.skipped ? `, skipped ${result.skipped} invalid` : ''}.`;
      }
      e.target.value = '';
    });

    // Full Backup & Restore Everything
    $('btn-backup-all').addEventListener('click', () => {
      syncActiveCourtSlot();
      const json = exportFullBackup({
        history,
        rosters: savedRosters,
        tournament,
        prefs,
        quizMisses,
        courtsState: { activeId: activeCourtId, courts },
      });
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shuttlescore-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      $('backup-status').textContent = `Backed up ${history.length} matches, ${Object.keys(savedRosters).length} roster(s), ${courts.length} court(s).`;
    });

    $('import-backup-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = parseFullBackup(text);
      if (!res.ok) {
        $('backup-status').textContent = `Restore error: ${res.error}`;
        e.target.value = '';
        return;
      }
      if (!window.confirm('Restore full backup and replace current History, Rosters, Tournament, Courts, and Preferences?')) {
        e.target.value = '';
        return;
      }
      const b = res.backup;
      history = b.history;
      saveHistory(history);
      savedRosters = b.rosters;
      saveRosters(savedRosters);
      tournament = b.tournament;
      if (tournament) saveTournament(tournament);
      else clearTournament();
      quizMisses = b.quizMisses;
      saveQuizMisses(quizMisses);
      if (b.prefs) {
        Object.assign(prefs, b.prefs);
        savePrefs(prefs);
        applyTheme();
        $('pref-voice').checked = prefs.voice;
        $('pref-vibrate').checked = prefs.vibrate;
        $('pref-wakelock').checked = prefs.wakeLock;
      }
      if (b.courtsState && b.courtsState.courts.length > 0) {
        courts = b.courtsState.courts.map((c) => ({
          ...c,
          config: normalizeConfig(c.config),
          events: Array.isArray(c.events) ? c.events : [],
          redoStack: Array.isArray(c.redoStack) ? c.redoStack : [],
          historySavedId: c.historySavedId ?? null,
          tournamentMatchId: c.tournamentMatchId ?? null,
        }));
        activeCourtId = courts.some((c) => c.id === b.courtsState.activeId) ? b.courtsState.activeId : courts[0].id;
        const active = courts.find((c) => c.id === activeCourtId) || courts[0];
        config = normalizeConfig(active.config);
        events = active.events;
        redoStack = active.redoStack;
        historySavedId = active.historySavedId;
        activeTournamentMatchId = active.tournamentMatchId;
        saveCourtsState(activeCourtId, courts);
        currentState = replayMatch(config, events);
        syncNameInputsFromConfig();
      }
      renderRosterOptions();
      renderTournament();
      renderHistory();
      renderScoreboard();
      renderCourtSwitcher();
      $('backup-status').textContent = `Restored ${history.length} matches, ${Object.keys(savedRosters).length} roster(s), ${courts.length} court(s).`;
      e.target.value = '';
    });

    // Keyboard shortcuts (Scoreboard + Rules 3D Theater)
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const rulesActive = $('tab-rules').classList.contains('active');
      const k = e.key.toLowerCase();
      if (rulesActive) {
        if (e.code === 'Space') {
          e.preventDefault();
          if (vidPlaying) pauseVid();
          else startVid();
        } else if (e.key === 'ArrowRight') {
          pauseVid();
          vidProgress = Math.min(1, vidProgress + 0.1);
          updateTheaterFrame();
        } else if (e.key === 'ArrowLeft') {
          pauseVid();
          vidProgress = Math.max(0, vidProgress - 0.1);
          updateTheaterFrame();
        } else if (k === 'c' && theaterMode === 'watch') {
          selectClip(clipIndex, clipVariant === 'legal' ? 'fault' : 'legal', true);
        }
        return;
      }
      if (prefs.clicker && ['PageUp', 'ArrowUp', 'AudioVolumeUp'].includes(e.key)) {
        e.preventDefault();
        scorePoint('A');
        return;
      }
      if (prefs.clicker && ['PageDown', 'ArrowDown', 'AudioVolumeDown'].includes(e.key)) {
        e.preventDefault();
        scorePoint('B');
        return;
      }
      if (k === 'a' || k === '1') scorePoint('A');
      else if (k === 'l' || k === '2') scorePoint('B');
      else if (k === 'z') undo();
      else if (k === 'y') redo();
      else if (k === 'f') {
        if (!currentState.matchOver) scorePoint(currentState.receiverSide, true);
      } else if (k === 'r') newMatch(false);
    });

    // Tournament controls
    $('btn-t-generate').addEventListener('click', () => createOrShuffleTournament(false, false));
    $('btn-t-elo').addEventListener('click', () => createOrShuffleTournament(false, true));
    $('btn-t-shuffle').addEventListener('click', () => createOrShuffleTournament(true, false));
    $('btn-t-start-ko').addEventListener('click', () => {
      if (!tournament) return;
      const standings = computeStandings(tournament.players, tournament.mode, tournament.matches);
      const ko = generateKnockoutBracket(standings, tournament.mode);
      if (!ko) return;
      tournament.knockout = ko;
      saveTournament(tournament);
      renderTournament();
      $('t-knockout-card').scrollIntoView({ behavior: 'smooth' });
    });
    $('btn-t-reset-ko').addEventListener('click', () => {
      if (!tournament) return;
      if (!window.confirm('Rebuild the Knockout Finals bracket from current standings?')) return;
      const standings = computeStandings(tournament.players, tournament.mode, tournament.matches);
      tournament.knockout = generateKnockoutBracket(standings, tournament.mode);
      saveTournament(tournament);
      renderTournament();
    });

    // Saved Club Rosters
    $('btn-t-save-roster').addEventListener('click', () => {
      const validated = parseAndValidateNames($('t-names-input').value, $('t-mode').value);
      if (!validated.ok) {
        $('t-error').textContent = validated.error;
        $('t-error').classList.remove('hidden');
        return;
      }
      const rosterName = window.prompt('Roster name (e.g. Friday Club):');
      if (!rosterName || !rosterName.trim()) return;
      savedRosters[rosterName.trim()] = validated.players;
      saveRosters(savedRosters);
      renderRosterOptions();
    });
    $('t-roster-select').addEventListener('change', (e) => {
      const name = e.target.value;
      const r = savedRosters[name];
      if (r) $('t-names-input').value = r.join('\n');
      $('btn-t-delete-roster').classList.toggle('hidden', !name);
    });
    $('btn-t-delete-roster').addEventListener('click', () => {
      const name = $('t-roster-select').value;
      if (!name || !savedRosters[name]) return;
      if (!window.confirm(`Delete saved roster "${name}"?`)) return;
      delete savedRosters[name];
      saveRosters(savedRosters);
      renderRosterOptions();
    });

    // Misconduct cards
    document.querySelectorAll('.card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (currentState.matchOver) return;
        commitEvent({ type: 'CARD', side: btn.dataset.side, card: btn.dataset.card });
        $('setup-modal').classList.add('hidden');
      });
    });

    // Player Profile modal close
    $('btn-close-pm').addEventListener('click', () => $('player-modal').classList.add('hidden'));
    $('player-modal').addEventListener('click', (e) => {
      if (e.target === $('player-modal')) $('player-modal').classList.add('hidden');
    });

    // Hands-free Voice Scoring (Web Speech API)
    function setVoiceUI(active, msg = '') {
      voiceListening = active;
      const btn = $('btn-voice-score');
      const statusEl = $('voice-status');
      btn.classList.toggle('btn-voice-active', active);
      btn.textContent = active ? '⏹ Listening' : '🎤 Voice';
      if (msg) {
        statusEl.textContent = msg;
        statusEl.classList.remove('hidden');
      } else if (!active) {
        statusEl.classList.add('hidden');
      }
    }

    $('btn-voice-score').addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        setVoiceUI(false, 'Voice scoring is not supported in this browser (try Chrome or Safari).');
        return;
      }
      if (voiceListening && speechRec) {
        speechRec.stop();
        setVoiceUI(false, '');
        return;
      }
      speechRec = new SR();
      speechRec.lang = 'en-US';
      speechRec.continuous = true;
      speechRec.interimResults = false;
      speechRec.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        const transcript = last?.[0]?.transcript || '';
        const parsed = parseVoiceCommand(transcript, config.names.A[0], config.names.B[0]);
        if (!parsed) {
          setVoiceUI(true, `Heard "${transcript.trim()}" — say "Point A", "Point B", "Undo", "Let", or "Fault".`);
          return;
        }
        if (parsed.cmd === 'POINT_A') scorePoint('A');
        else if (parsed.cmd === 'POINT_B') scorePoint('B');
        else if (parsed.cmd === 'UNDO') undo();
        else if (parsed.cmd === 'REDO') redo();
        else if (parsed.cmd === 'LET') commitEvent({ type: 'LET' });
        else if (parsed.cmd === 'FAULT' && !currentState.matchOver) scorePoint(currentState.receiverSide, true);
        else if (parsed.cmd === 'SWAP') commitEvent({ type: 'SWAP_ENDS' });
        setVoiceUI(true, `Executed: ${parsed.cmd} ("${transcript.trim()}")`);
      };
      speechRec.onerror = () => setVoiceUI(false, 'Microphone permission denied or voice unavailable.');
      speechRec.onend = () => {
        if (voiceListening) {
          try { speechRec.start(); } catch { setVoiceUI(false, ''); }
        }
      };
      try {
        speechRec.start();
        setVoiceUI(true, 'Listening — say "Point A", "Point B", "Undo", "Let", "Fault", or player name.');
      } catch {
        setVoiceUI(false, 'Could not start microphone.');
      }
    });
    $('btn-t-reset').addEventListener('click', () => {
      if (!window.confirm('Clear the current tournament and schedule?')) return;
      tournament = null;
      activeTournamentMatchId = null;
      clearTournament();
      persistLive();
      renderTournament();
    });
    $('btn-t-edit-cancel').addEventListener('click', () => {
      editingTournamentMatchId = null;
      $('t-edit-modal').classList.add('hidden');
    });
    $('btn-t-edit-save').addEventListener('click', () => {
      if (!tournament || !editingTournamentMatchId) return;
      const m =
        tournament.matches.find((item) => item.id === editingTournamentMatchId) ||
        tournament.knockout?.matches?.find((item) => item.id === editingTournamentMatchId);
      if (!m) return;
      const parsedGames = [];
      const pairs = [
        [$('t-edit-score-a').value, $('t-edit-score-b').value],
        [$('t-edit-g2-a').value, $('t-edit-g2-b').value],
        [$('t-edit-g3-a').value, $('t-edit-g3-b').value],
      ];
      for (const [ra, rb] of pairs) {
        if (ra === '' && rb === '') continue;
        const a = Math.max(0, Number(ra) || 0);
        const b = Math.max(0, Number(rb) || 0);
        if (a === b) {
          window.alert('Game scores cannot be tied.');
          return;
        }
        parsedGames.push({ A: a, B: b, winner: a > b ? 'A' : 'B' });
      }
      if (parsedGames.length === 0) return;
      const winsA = parsedGames.filter((g) => g.winner === 'A').length;
      const winsB = parsedGames.filter((g) => g.winner === 'B').length;
      if (winsA === winsB) {
        window.alert('Match games cannot be tied — enter a deciding game score.');
        return;
      }
      m.status = 'completed';
      m.result = { winner: winsA > winsB ? 'A' : 'B', games: parsedGames };
      if (tournament.knockout) advanceKnockoutBracket(tournament.knockout);
      saveTournament(tournament);
      editingTournamentMatchId = null;
      $('t-edit-modal').classList.add('hidden');
      renderTournament();
    });
    $('btn-t-edit-clear').addEventListener('click', () => {
      if (!tournament || !editingTournamentMatchId) return;
      const m =
        tournament.matches.find((item) => item.id === editingTournamentMatchId) ||
        tournament.knockout?.matches?.find((item) => item.id === editingTournamentMatchId);
      if (!m) return;
      m.status = 'pending';
      m.result = null;
      if (tournament.knockout) advanceKnockoutBracket(tournament.knockout);
      saveTournament(tournament);
      editingTournamentMatchId = null;
      $('t-edit-modal').classList.add('hidden');
      renderTournament();
    });

    // Service worker update button
    $('btn-sw-update').addEventListener('click', () => {
      if (waitingWorker) waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    });

    // Clock pause / resume
    $('btn-clock-toggle').addEventListener('click', () => {
      if (clockPaused) {
        clockPaused = false;
        lastResumeTs = Date.now();
        $('btn-clock-toggle').textContent = '⏸';
      } else {
        pausedElapsedSec = getActiveDurationSeconds();
        clockPaused = true;
        lastResumeTs = null;
        $('btn-clock-toggle').textContent = '▶';
      }
    });

    // TV Spectator mode
    $('btn-tv-mode').addEventListener('click', () => {
      document.body.classList.add('tv-mode');
      document.documentElement.requestFullscreen?.().catch(() => {});
    });
    $('btn-exit-umpire').addEventListener('click', () => {
      document.body.classList.remove('tv-mode');
    });

    // Virtual Toss modal
    $('btn-toss').addEventListener('click', () => {
      $('toss-disc').textContent = '?';
      $('toss-result-text').textContent = 'Spin to decide who chooses Serve/Receive or Ends.';
      $('btn-toss-serve-a').classList.add('hidden');
      $('btn-toss-serve-b').classList.add('hidden');
      $('toss-modal').classList.remove('hidden');
    });
    $('btn-close-toss').addEventListener('click', () => $('toss-modal').classList.add('hidden'));
    $('btn-spin-toss').addEventListener('click', () => {
      const disc = $('toss-disc');
      disc.classList.remove('spinning');
      void disc.offsetWidth;
      disc.classList.add('spinning');
      const winSide = Math.random() < 0.5 ? 'A' : 'B';
      setTimeout(() => {
        disc.textContent = winSide;
        $('toss-result-text').textContent = `${getDisplayTeamName(config, winSide)} wins the toss! Pick first server:`;
        $('btn-toss-serve-a').classList.remove('hidden');
        $('btn-toss-serve-b').classList.remove('hidden');
      }, 650);
    });
    $('btn-toss-serve-a').addEventListener('click', () => {
      config.firstServer = 'A';
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
      $('toss-modal').classList.add('hidden');
    });
    $('btn-toss-serve-b').addEventListener('click', () => {
      config.firstServer = 'B';
      currentState = replayMatch(config, events);
      persistLive();
      renderScoreboard();
      $('toss-modal').classList.add('hidden');
    });

    // Retire / Walkover buttons
    document.querySelectorAll('.retire-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (currentState.matchOver) return;
        const side = btn.dataset.side;
        const reason = btn.dataset.reason;
        if (!window.confirm(`End match as ${side} ${reason}?`)) return;
        commitEvent({ type: 'RETIRE', side, reason });
        $('setup-modal').classList.add('hidden');
      });
    });

    // Clicker, Auto-Freeze, Language preferences
    $('pref-clicker').addEventListener('change', (e) => {
      prefs.clicker = e.target.checked;
      savePrefs(prefs);
    });
    $('pref-lang').addEventListener('change', (e) => {
      prefs.lang = e.target.value;
      savePrefs(prefs);
      applyLanguage();
    });
    $('vid-autofreeze').addEventListener('change', (e) => {
      prefs.autoFreeze = e.target.checked;
      savePrefs(prefs);
    });

    // History Mode Filter & Shareable #result= link
    $('history-mode-filter').addEventListener('change', renderHistory);
    $('btn-copy-result-link').addEventListener('click', async () => {
      const payload = {
        a: getDisplayTeamName(config, 'A'),
        b: getDisplayTeamName(config, 'B'),
        w: currentState.winner,
        g: currentState.completedGames.map((g) => [g.A, g.B]),
        f: config.format,
      };
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      const url = `${window.location.origin}${window.location.pathname}#result=${encoded}`;
      try {
        await navigator.clipboard.writeText(url);
        showBroadcastToast('LINK COPIED!');
      } catch {
        window.prompt('Copy this shareable result link:', url);
      }
    });
    $('btn-close-sr').addEventListener('click', () => {
      $('shared-result-modal').classList.add('hidden');
      history.replaceState(null, '', window.location.pathname + window.location.search);
    });

    // Fuzzy Scenario Rule Q&A
    const runQa = () => {
      const q = $('rules-qa-input').value.trim();
      const box = $('rules-qa-results');
      box.textContent = '';
      if (!q) {
        box.classList.add('hidden');
        return;
      }
      const hits = searchRulesByScenario(q, 3);
      box.classList.remove('hidden');
      if (hits.length === 0) {
        const p = document.createElement('p');
        p.className = 'muted-text';
        p.textContent = 'No close rule match found — try keywords like "net", "serve", "1.15", "double", or "let".';
        box.appendChild(p);
        return;
      }
      hits.forEach((rule) => {
        const row = document.createElement('div');
        row.className = 'qa-hit';
        const title = document.createElement('strong');
        title.textContent = `${rule.title} (${rule.category})`;
        const body = document.createElement('span');
        body.className = 'muted-text';
        body.textContent = rule.items[0];
        row.append(title, body);
        if (rule.demoId) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'watch-demo-btn';
          btn.style.alignSelf = 'flex-start';
          btn.textContent = '▶ Watch 3D Clip';
          btn.addEventListener('click', () => {
            const idx = DEMO_CLIPS.findIndex((c) => c.id === rule.demoId);
            if (idx >= 0) {
              theaterMode = 'watch';
              selectClip(idx, 'legal', true);
              $('video-theater').scrollIntoView({ behavior: 'smooth' });
            }
          });
          row.appendChild(btn);
        }
        box.appendChild(row);
      });
    };
    $('btn-rules-qa').addEventListener('click', runQa);
    $('rules-qa-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runQa();
    });

    // Tournament Print, Share Standings PNG & Shuttle Cost Splitter
    $('btn-t-print').addEventListener('click', () => window.print());
    $('btn-t-share-img').addEventListener('click', () => {
      if (!tournament) return;
      const standings = computeStandings(tournament.players, tournament.mode, tournament.matches);
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = Math.max(360, 150 + standings.length * 40);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#1b6b4d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px -apple-system, sans-serif';
      ctx.fillText('ShuttleScore Standings', 36, 56);
      ctx.font = '18px -apple-system, sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('#   Player                  P    W    L    PD', 36, 102);
      ctx.fillStyle = '#ffffff';
      standings.forEach((r, idx) => {
        const y = 140 + idx * 36;
        const pd = `${r.pointDiff >= 0 ? '+' : ''}${r.pointDiff}`;
        ctx.fillText(`${r.rank}.  ${r.name.padEnd(20).slice(0, 20)}   ${String(r.played).padStart(2)}   ${String(r.won).padStart(2)}   ${String(r.lost).padStart(2)}   ${pd.padStart(4)}`, 36, y);
      });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], 'shuttlescore-standings.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'ShuttleScore Standings' }); return; } catch {}
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'shuttlescore-standings.png';
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    });

    const updateCost = () => {
      const sh = Math.max(0, Number($('cost-shuttles').value) || 0);
      const pr = Math.max(0, Number($('cost-unit').value) || 0);
      const pl = Math.max(1, Number($('cost-players').value) || 1);
      $('cost-per-player').textContent = `₹${Math.ceil((sh * pr) / pl)} / player`;
    };
    ['cost-shuttles', 'cost-unit', 'cost-players'].forEach((id) => $(id).addEventListener('input', updateCost));
    updateCost();
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          $('update-banner').classList.remove('hidden');
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = nw;
              $('update-banner').classList.remove('hidden');
            }
          });
        });
      })
      .catch(() => {});

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only reload automatically when user clicked Update (waitingWorker was triggered)
      if (waitingWorker) window.location.reload();
    });
  }

  // ---- Boot ----
  applyTheme();
  $('name-A1').value = config.names.A[0];
  $('name-A2').value = config.names.A[1];
  $('name-B1').value = config.names.B[0];
  $('name-B2').value = config.names.B[1];
  $('pref-voice').checked = prefs.voice;
  $('pref-vibrate').checked = prefs.vibrate;
  $('pref-wakelock').checked = prefs.wakeLock;
  $('pref-clicker').checked = prefs.clicker;
  $('vid-autofreeze').checked = prefs.autoFreeze;
  $('quiz-streak').textContent = `Streak: ${quizStreak}`;
  if (config.startedAt && !currentState.matchOver) {
    lastResumeTs = config.startedAt;
  }
  applyLanguage();
  if (prefs.wakeLock) setWakeLock(true);

  initEvents();
  renderRosterOptions();
  renderRuleCategories();
  renderRules();
  renderHistory();
  renderTournament();
  renderScoreboard();
  renderCourtSwitcher();
  selectClip(0, 'legal', false);

  // Respect PWA shortcut query param (?tab=scorer|rules|history|tournament)
  const startTab = new URLSearchParams(window.location.search).get('tab');
  if (['scorer', 'rules', 'history', 'tournament'].includes(startTab)) {
    switchTab(startTab);
  }

  // Open shared match result viewer if URL has #result=...
  if (window.location.hash.startsWith('#result=')) {
    try {
      const encoded = window.location.hash.slice('#result='.length);
      const data = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (data && data.a && data.b && Array.isArray(data.g)) {
        $('sr-teams').textContent = `${data.a} vs ${data.b}`;
        $('sr-winner').textContent = `Winner: ${data.w === 'B' ? data.b : data.a} (${data.f || ''})`;
        const gEl = $('sr-games');
        gEl.textContent = '';
        data.g.forEach((pair, i) => {
          const chip = document.createElement('span');
          chip.className = 'set-chip';
          chip.textContent = `G${i + 1}: ${pair[0]}–${pair[1]}`;
          gEl.appendChild(chip);
        });
        $('shared-result-modal').classList.remove('hidden');
      }
    } catch {
      // Ignore malformed hash
    }
  }

  durationTicker = setInterval(() => {
    if (config.startedAt && !currentState.matchOver && !clockPaused) {
      if (!lastResumeTs) lastResumeTs = config.startedAt;
      const d = fmtMMSS(getActiveDurationSeconds());
      $('match-timer').textContent = d;
      $('stat-duration').textContent = d;
    }
  }, 1000);
  registerSW();
})();
