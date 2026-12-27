/**
 * Pure courtside intelligence helpers (zero DOM / storage dependencies):
 *  - Voice command parser (for hands-free Web Speech API scoring)
 *  - Post-match coaching insights from rally log & momentum
 *  - Elo rating calculator from match history (for fair tournament seeding)
 */

/**
 * Parse a spoken phrase into a scoreboard command.
 * Returns { cmd: 'POINT_A'|'POINT_B'|'UNDO'|'REDO'|'LET'|'FAULT'|'SWAP', raw } or null.
 */
export function parseVoiceCommand(transcript, nameA = '', nameB = '') {
  const t = String(transcript || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return null;

  if (/\b(undo|go back|oops|cancel)\b/.test(t)) return { cmd: 'UNDO', raw: t };
  if (/\bredo\b/.test(t)) return { cmd: 'REDO', raw: t };
  if (/\b(let|replay|repeat)\b/.test(t)) return { cmd: 'LET', raw: t };
  if (/\b(service fault|fault|foot fault)\b/.test(t)) return { cmd: 'FAULT', raw: t };
  if (/\b(swap|change ends|switch sides)\b/.test(t)) return { cmd: 'SWAP', raw: t };

  // Dynamic first-name matching (when names are meaningful >= 2 chars)
  const firstA = String(nameA).trim().toLowerCase().split(/[\s/]+/)[0];
  const firstB = String(nameB).trim().toLowerCase().split(/[\s/]+/)[0];
  if (firstA && firstA.length >= 2 && firstA !== 'player' && new RegExp(`\\b${escapeRegExp(firstA)}\\b`).test(t)) {
    return { cmd: 'POINT_A', raw: t };
  }
  if (firstB && firstB.length >= 2 && firstB !== 'player' && new RegExp(`\\b${escapeRegExp(firstB)}\\b`).test(t)) {
    return { cmd: 'POINT_B', raw: t };
  }

  if (/\b(point a|side a|team a|score a|alpha|one|1)\b/.test(t) || t === 'a') {
    return { cmd: 'POINT_A', raw: t };
  }
  if (/\b(point b|side b|team b|score b|bravo|two|2)\b/.test(t) || t === 'b') {
    return { cmd: 'POINT_B', raw: t };
  }
  return null;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generate short, actionable coaching takeaways from a replayed match state.
 */
export function generateCoachingInsights(state) {
  const tips = [];
  const ins = state?.insights;
  if (!ins || ins.totalRallies === 0) {
    return ['Play a few rallies to unlock live serve-hold and momentum insights.'];
  }

  const nameA = state.config.names.A[0];
  const nameB = state.config.names.B[0];

  const pctA = ins.pointsServed.A ? Math.round((ins.pointsWonOnServe.A / ins.pointsServed.A) * 100) : null;
  const pctB = ins.pointsServed.B ? Math.round((ins.pointsWonOnServe.B / ins.pointsServed.B) * 100) : null;

  if (pctA !== null && pctB !== null && ins.pointsServed.A >= 3 && ins.pointsServed.B >= 3) {
    if (pctA - pctB >= 15) {
      tips.push(`${nameA} is dominating on serve (${pctA}% hold vs ${pctB}%). Keep pressuring returns.`);
    } else if (pctB - pctA >= 15) {
      tips.push(`${nameB} holds serve much better (${pctB}% vs ${pctA}%). Focus on tighter third-shot defense.`);
    } else {
      tips.push(`Serve battle is tight (${nameA} ${pctA}% vs ${nameB} ${pctB}%). Clean returns will decide it.`);
    }
  }

  if (ins.longestRun.count >= 4) {
    const runner = ins.longestRun.side === 'A' ? nameA : nameB;
    tips.push(`Biggest surge: ${runner} strung together ${ins.longestRun.count} straight points — watch for fatigue dips.`);
  }

  // Recent 6-point momentum shift
  const recent = state.allPoints.slice(-6);
  if (recent.length >= 6) {
    const recA = recent.filter((p) => p.side === 'A').length;
    const recB = 6 - recA;
    if (recA >= 5) {
      tips.push(`Hot streak: ${nameA} won ${recA} of the last 6 rallies.`);
    } else if (recB >= 5) {
      tips.push(`Hot streak: ${nameB} won ${recB} of the last 6 rallies.`);
    }
  }

  if (state.isDeuce) {
    tips.push('Deuce pressure: aim for safe margins and force the opponent to lift.');
  }

  if (tips.length === 0) {
    tips.push(`${ins.totalRallies} rallies logged — keep building clean serve & return patterns.`);
  }
  return tips;
}

/**
 * Compute simple Elo ratings (base 1200, K=32) from saved History entries.
 * Returns a Map<lowercasedName, { name, rating, matches }>.
 */
export function computeEloRatings(history = [], base = 1200, k = 32) {
  const ratings = new Map();
  const ensure = (rawName) => {
    const clean = String(rawName || '').trim();
    const key = clean.toLowerCase();
    if (!key) return null;
    if (!ratings.has(key)) {
      ratings.set(key, { name: clean, rating: base, matches: 0 });
    }
    return ratings.get(key);
  };

  // Process oldest -> newest
  const chronological = history.slice().reverse();
  for (const m of chronological) {
    if (!m || (m.winner !== 'A' && m.winner !== 'B')) continue;
    const teamA = String(m.nameA || '')
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    const teamB = String(m.nameB || '')
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    if (teamA.length === 0 || teamB.length === 0) continue;

    const recsA = teamA.map(ensure).filter(Boolean);
    const recsB = teamB.map(ensure).filter(Boolean);
    const avgA = recsA.reduce((acc, r) => acc + r.rating, 0) / recsA.length;
    const avgB = recsB.reduce((acc, r) => acc + r.rating, 0) / recsB.length;

    const expA = 1 / (1 + Math.pow(10, (avgB - avgA) / 400));
    const scoreA = m.winner === 'A' ? 1 : 0;
    const deltaA = k * (scoreA - expA);

    recsA.forEach((r) => {
      r.rating = Math.round(r.rating + deltaA);
      r.matches += 1;
    });
    recsB.forEach((r) => {
      r.rating = Math.round(r.rating - deltaA);
      r.matches += 1;
    });
  }

  return ratings;
}

/**
 * Sort player names by Elo rating (descending) for fair tournament seeding.
 */
export function sortPlayersByElo(players, history = []) {
  const ratings = computeEloRatings(history);
  return players
    .slice()
    .sort((a, b) => {
      const rA = ratings.get(a.toLowerCase())?.rating ?? 1200;
      const rB = ratings.get(b.toLowerCase())?.rating ?? 1200;
      return rB - rA || a.localeCompare(b);
    });
}

/**
 * Compute detailed player profile & head-to-head breakdown from match history.
 */
export function computePlayerStats(playerName, history = []) {
  const key = String(playerName || '').trim().toLowerCase();
  const eloMap = computeEloRatings(history);
  const elo = eloMap.get(key)?.rating ?? 1200;
  let wins = 0;
  let losses = 0;
  const h2h = new Map(); // opponent -> { name, won, lost }

  const addOpp = (oppName, didWin) => {
    const ok = oppName.toLowerCase();
    if (!h2h.has(ok)) h2h.set(ok, { name: oppName, won: 0, lost: 0 });
    const rec = h2h.get(ok);
    if (didWin) rec.won += 1;
    else rec.lost += 1;
  };

  for (const m of history) {
    const tA = String(m.nameA || '').split('/').map((s) => s.trim()).filter(Boolean);
    const tB = String(m.nameB || '').split('/').map((s) => s.trim()).filter(Boolean);
    const inA = tA.some((n) => n.toLowerCase() === key);
    const inB = tB.some((n) => n.toLowerCase() === key);
    if (!inA && !inB) continue;

    const didWin = (inA && m.winner === 'A') || (inB && m.winner === 'B');
    if (didWin) wins += 1;
    else losses += 1;

    const opps = inA ? tB : tA;
    opps.forEach((o) => addOpp(o, didWin));
  }

  const total = wins + losses;
  return {
    name: playerName,
    elo,
    wins,
    losses,
    played: total,
    winPct: total ? Math.round((wins / total) * 100) : 0,
    headToHead: [...h2h.values()].sort((a, b) => b.won + b.lost - (a.won + a.lost)),
  };
}

/**
 * Return chronological Elo trajectory for `playerName` starting at `base` (1200).
 * Each entry: { index, rating, delta, opponent, won, date }.
 */
export function computeEloHistory(playerName, history = [], base = 1200, k = 32) {
  const targetKey = String(playerName || '').trim().toLowerCase();
  const points = [{ index: 0, rating: base, delta: 0, opponent: 'Start', won: null, date: '' }];
  if (!targetKey) return points;

  const ratings = new Map();
  const getRating = (name) => {
    const key = name.toLowerCase();
    if (!ratings.has(key)) ratings.set(key, base);
    return ratings.get(key);
  };

  const chronological = history.slice().reverse();
  for (const m of chronological) {
    if (!m || (m.winner !== 'A' && m.winner !== 'B')) continue;
    const teamA = String(m.nameA || '').split('/').map((s) => s.trim()).filter(Boolean);
    const teamB = String(m.nameB || '').split('/').map((s) => s.trim()).filter(Boolean);
    if (teamA.length === 0 || teamB.length === 0) continue;

    const avgA = teamA.reduce((acc, n) => acc + getRating(n), 0) / teamA.length;
    const avgB = teamB.reduce((acc, n) => acc + getRating(n), 0) / teamB.length;
    const expA = 1 / (1 + Math.pow(10, (avgB - avgA) / 400));
    const deltaA = k * ((m.winner === 'A' ? 1 : 0) - expA);

    const inA = teamA.some((n) => n.toLowerCase() === targetKey);
    const inB = teamB.some((n) => n.toLowerCase() === targetKey);
    const prevTarget = ratings.get(targetKey) ?? base;

    teamA.forEach((n) => ratings.set(n.toLowerCase(), Math.round(getRating(n) + deltaA)));
    teamB.forEach((n) => ratings.set(n.toLowerCase(), Math.round(getRating(n) - deltaA)));

    if (inA || inB) {
      const nextTarget = ratings.get(targetKey) ?? base;
      points.push({
        index: points.length,
        rating: nextTarget,
        delta: nextTarget - prevTarget,
        opponent: (inA ? teamB : teamA).join(' / '),
        won: (inA && m.winner === 'A') || (inB && m.winner === 'B'),
        date: String(m.date || ''),
      });
    }
  }
  return points;
}

/**
 * Return club leaderboard sorted by Elo rating (desc), then matches played.
 */
export function getClubLeaderboard(history = [], base = 1200, k = 32) {
  const eloMap = computeEloRatings(history, base, k);
  return [...eloMap.values()]
    .map((entry) => {
      const st = computePlayerStats(entry.name, history);
      return {
        name: entry.name,
        rating: entry.rating,
        matches: entry.matches,
        wins: st.wins,
        losses: st.losses,
        winPct: st.winPct,
      };
    })
    .sort((a, b) => b.rating - a.rating || b.wins - a.wins || a.name.localeCompare(b.name));
}
