/**
 * Local storage persistence for live match autosave, preferences, and match history.
 */

const LIVE_KEY = 'shuttlescore_live_v2';
const HISTORY_KEY = 'shuttlescore_history_v2';
const PREFS_KEY = 'shuttlescore_prefs_v2';
const TOURNAMENT_KEY = 'shuttlescore_tournament_v1';
const ROSTERS_KEY = 'shuttlescore_rosters_v1';
const QUIZ_MISS_KEY = 'shuttlescore_quiz_misses_v1';
const COURTS_KEY = 'shuttlescore_courts_v1';

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function loadPrefs() {
  const raw = safeParse(localStorage.getItem(PREFS_KEY), {});
  return {
    theme: raw.theme === 'night' ? 'night' : 'sunlit',
    sound: raw.sound !== false,
    voice: Boolean(raw.voice),
    vibrate: raw.vibrate !== false,
    wakeLock: Boolean(raw.wakeLock),
    clicker: Boolean(raw.clicker),
    autoFreeze: Boolean(raw.autoFreeze),
    lang: ['en', 'hi', 'kn', 'ta', 'ms'].includes(raw.lang) ? raw.lang : 'en',
  };
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadLiveMatch() {
  const data = safeParse(localStorage.getItem(LIVE_KEY), null);
  if (!data || typeof data !== 'object' || !data.config || !Array.isArray(data.events)) {
    return null;
  }
  return {
    config: data.config,
    events: data.events,
    redoStack: Array.isArray(data.redoStack) ? data.redoStack : [],
    savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
    historySavedId: data.historySavedId ?? null,
    tournamentMatchId: data.tournamentMatchId ?? null,
  };
}

export function saveLiveMatch(payload) {
  try {
    localStorage.setItem(
      LIVE_KEY,
      JSON.stringify({
        config: payload.config,
        events: payload.events,
        redoStack: payload.redoStack || [],
        savedAt: Date.now(),
        historySavedId: payload.historySavedId ?? null,
        tournamentMatchId: payload.tournamentMatchId ?? null,
      })
    );
  } catch {
    // Ignore quota errors
  }
}

export function loadTournament() {
  const data = safeParse(localStorage.getItem(TOURNAMENT_KEY), null);
  if (!data || typeof data !== 'object' || !Array.isArray(data.players) || !Array.isArray(data.matches)) {
    return null;
  }
  return data;
}

export function saveTournament(tournament) {
  try {
    localStorage.setItem(TOURNAMENT_KEY, JSON.stringify(tournament));
  } catch {
    // Ignore quota errors
  }
}

export function clearTournament() {
  try {
    localStorage.removeItem(TOURNAMENT_KEY);
  } catch {
    // Ignore
  }
}

export function loadRosters() {
  const data = safeParse(localStorage.getItem(ROSTERS_KEY), {});
  return data && typeof data === 'object' ? data : {};
}

export function saveRosters(rosters) {
  try {
    localStorage.setItem(ROSTERS_KEY, JSON.stringify(rosters));
  } catch {
    // Ignore
  }
}

export function loadQuizMisses() {
  const data = safeParse(localStorage.getItem(QUIZ_MISS_KEY), {});
  return data && typeof data === 'object' ? data : {};
}

export function saveQuizMisses(misses) {
  try {
    localStorage.setItem(QUIZ_MISS_KEY, JSON.stringify(misses));
  } catch {
    // Ignore
  }
}

export function clearLiveMatch() {
  try {
    localStorage.removeItem(LIVE_KEY);
  } catch {
    // Ignore
  }
}

export function loadCourtsState() {
  const data = safeParse(localStorage.getItem(COURTS_KEY), null);
  if (data && typeof data === 'object' && Array.isArray(data.courts) && data.courts.length > 0) {
    const courts = data.courts.filter(
      (c) => c && typeof c.id === 'string' && c.config && Array.isArray(c.events)
    );
    if (courts.length > 0) {
      const activeId = courts.some((c) => c.id === data.activeId) ? data.activeId : courts[0].id;
      return { activeId, courts };
    }
  }
  // Migrate legacy single live match seamlessly into Court 1
  const legacy = loadLiveMatch();
  return {
    activeId: 'court-1',
    courts: [
      {
        id: 'court-1',
        label: 'Court 1',
        config: legacy ? legacy.config : null,
        events: legacy ? legacy.events : [],
        redoStack: legacy ? legacy.redoStack : [],
        historySavedId: legacy ? legacy.historySavedId : null,
        tournamentMatchId: legacy ? legacy.tournamentMatchId : null,
      },
    ],
  };
}

export function saveCourtsState(activeId, courts) {
  try {
    localStorage.setItem(
      COURTS_KEY,
      JSON.stringify({
        activeId,
        courts,
        savedAt: Date.now(),
      })
    );
  } catch {
    // Ignore quota errors
  }
}

export function loadHistory() {
  const list = safeParse(localStorage.getItem(HISTORY_KEY), []);
  return Array.isArray(list) ? list.filter(validateHistoryEntry) : [];
}

export function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function validateHistoryEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (typeof entry.id !== 'string' && typeof entry.id !== 'number') return false;
  if (typeof entry.date !== 'string') return false;
  if (entry.mode !== 'singles' && entry.mode !== 'doubles') return false;
  if (typeof entry.format !== 'string') return false;
  if (typeof entry.nameA !== 'string' || typeof entry.nameB !== 'string') return false;
  if (entry.winner !== 'A' && entry.winner !== 'B') return false;
  if (!Array.isArray(entry.completedGames)) return false;
  const gamesValid = entry.completedGames.every(
    (g) => g && typeof g.A === 'number' && typeof g.B === 'number' && (g.winner === 'A' || g.winner === 'B')
  );
  if (!gamesValid) return false;
  return true;
}

export function exportHistoryJSON(list) {
  return JSON.stringify(
    {
      app: 'ShuttleScore',
      version: 2,
      exportedAt: new Date().toISOString(),
      matches: list,
    },
    null,
    2
  );
}

function escapeCsvCell(value) {
  let s = String(value ?? '');
  // Guard against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

/**
 * Export match history as RFC-4180 CSV with formula-injection neutralization.
 */
export function exportHistoryCSV(list = []) {
  const header = ['Date', 'Mode', 'Format', 'Side A', 'Side B', 'Games A', 'Games B', 'Winner', 'Game Scores', 'Duration (s)'];
  const rows = [header.join(',')];
  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    const games = Array.isArray(m.completedGames)
      ? m.completedGames.map((g) => `${g.A}-${g.B}`).join(' | ')
      : '';
    const winnerName = m.winner === 'A' ? m.nameA : m.winner === 'B' ? m.nameB : '';
    const cells = [
      m.date || '',
      m.mode || '',
      m.format || '',
      m.nameA || '',
      m.nameB || '',
      Number.isFinite(m.gamesWonA) ? m.gamesWonA : '',
      Number.isFinite(m.gamesWonB) ? m.gamesWonB : '',
      winnerName,
      games,
      Number.isFinite(m.durationSeconds) ? m.durationSeconds : 0,
    ];
    rows.push(cells.map(escapeCsvCell).join(','));
  }
  return rows.join('\n');
}

/**
 * Validate and parse imported JSON history text.
 * Returns { ok: true, matches } or { ok: false, error }.
 */
export function parseImportedHistory(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'File is empty.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  const list = Array.isArray(parsed) ? parsed : parsed?.matches;
  if (!Array.isArray(list)) {
    return { ok: false, error: 'Expected a ShuttleScore export object with a "matches" array.' };
  }
  const valid = list.filter(validateHistoryEntry).map((m) => ({
    id: String(m.id),
    date: m.date.slice(0, 64),
    mode: m.mode,
    format: m.format.slice(0, 24),
    nameA: m.nameA.slice(0, 72),
    nameB: m.nameB.slice(0, 72),
    gamesWonA: Number.isFinite(m.gamesWonA) ? m.gamesWonA : m.completedGames.filter((g) => g.winner === 'A').length,
    gamesWonB: Number.isFinite(m.gamesWonB) ? m.gamesWonB : m.completedGames.filter((g) => g.winner === 'B').length,
    winner: m.winner,
    completedGames: m.completedGames.map((g) => ({ A: g.A, B: g.B, winner: g.winner })),
    durationSeconds: Number.isFinite(m.durationSeconds) ? m.durationSeconds : 0,
  }));
  if (valid.length === 0 && list.length > 0) {
    return { ok: false, error: 'No valid match records found in file.' };
  }
  return { ok: true, matches: valid, skipped: list.length - valid.length };
}

/**
 * Build a complete JSON backup covering history, rosters, tournament, prefs, quiz progress, and courts.
 */
export function exportFullBackup({ history = [], rosters = {}, tournament = null, prefs = {}, quizMisses = {}, courtsState = null } = {}) {
  return JSON.stringify(
    {
      app: 'ShuttleScore',
      kind: 'full-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      history,
      rosters,
      tournament,
      prefs,
      quizMisses,
      courtsState,
    },
    null,
    2
  );
}

/**
 * Strictly validate and parse a ShuttleScore full backup file.
 */
export function parseFullBackup(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'ShuttleScore' || parsed.kind !== 'full-backup') {
    return { ok: false, error: 'Not a valid ShuttleScore full backup file.' };
  }
  const history = Array.isArray(parsed.history) ? parsed.history.filter(validateHistoryEntry) : [];
  const rosters = {};
  if (parsed.rosters && typeof parsed.rosters === 'object' && !Array.isArray(parsed.rosters)) {
    for (const [k, v] of Object.entries(parsed.rosters)) {
      if (typeof k === 'string' && Array.isArray(v) && v.every((n) => typeof n === 'string')) {
        rosters[k.slice(0, 40)] = v.map((n) => n.slice(0, 32));
      }
    }
  }
  const tournament =
    parsed.tournament &&
    typeof parsed.tournament === 'object' &&
    Array.isArray(parsed.tournament.players) &&
    Array.isArray(parsed.tournament.matches)
      ? parsed.tournament
      : null;
  const prefs =
    parsed.prefs && typeof parsed.prefs === 'object' && !Array.isArray(parsed.prefs)
      ? {
          theme: parsed.prefs.theme === 'night' ? 'night' : 'sunlit',
          sound: parsed.prefs.sound !== false,
          voice: Boolean(parsed.prefs.voice),
          vibrate: parsed.prefs.vibrate !== false,
          wakeLock: Boolean(parsed.prefs.wakeLock),
        }
      : null;
  const quizMisses = {};
  if (parsed.quizMisses && typeof parsed.quizMisses === 'object' && !Array.isArray(parsed.quizMisses)) {
    for (const [k, v] of Object.entries(parsed.quizMisses)) {
      if (typeof k === 'string' && Number.isFinite(Number(v)) && Number(v) >= 0) {
        quizMisses[k.slice(0, 40)] = Math.floor(Number(v));
      }
    }
  }
  const courtsState =
    parsed.courtsState &&
    typeof parsed.courtsState === 'object' &&
    Array.isArray(parsed.courtsState.courts) &&
    parsed.courtsState.courts.length > 0
      ? {
          activeId: String(parsed.courtsState.activeId || parsed.courtsState.courts[0].id),
          courts: parsed.courtsState.courts.filter(
            (c) => c && typeof c.id === 'string' && c.config && Array.isArray(c.events)
          ),
        }
      : null;
  return {
    ok: true,
    backup: { history, rosters, tournament, prefs, quizMisses, courtsState },
  };
}
