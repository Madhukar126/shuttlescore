/**
 * Pure Tournament Scheduler & Standings Engine (Singles & Doubles).
 * Zero DOM or storage dependencies.
 */

export function parseAndValidateNames(rawInput, mode = 'singles') {
  const parts = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput || '')
        .split(/[\n,]+/)
        .map((s) => s.trim());

  const names = [];
  const seen = new Set();
  for (const part of parts) {
    const clean = String(part || '').trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) {
      return { ok: false, error: `Duplicate player name: "${clean}"` };
    }
    seen.add(key);
    names.push(clean);
  }

  const min = mode === 'doubles' ? 4 : 3;
  if (names.length < min) {
    return {
      ok: false,
      error: `${mode === 'doubles' ? 'Doubles' : 'Singles'} requires at least ${min} players.`,
    };
  }
  if (names.length > 12) {
    return { ok: false, error: 'Maximum 12 players allowed.' };
  }
  return { ok: true, players: names };
}

function defaultRng() {
  return Math.random();
}

function shuffleArray(arr, rng = defaultRng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sharesPlayer(m1, m2) {
  const p1 = new Set([...m1.teamA, ...m1.teamB]);
  return [...m2.teamA, ...m2.teamB].some((p) => p1.has(p));
}

function orderNoBackToBack(matches) {
  if (matches.length <= 2) return matches.slice();
  // Greedy backtracking ordering so no player plays twice in a row
  const remaining = matches.slice();
  const result = [];

  function backtrack() {
    if (remaining.length === 0) return true;
    const prev = result.length > 0 ? result[result.length - 1] : null;
    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      if (!prev || !sharesPlayer(prev, candidate)) {
        remaining.splice(i, 1);
        result.push(candidate);
        if (backtrack()) return true;
        result.pop();
        remaining.splice(i, 0, candidate);
      }
    }
    return false;
  }

  if (backtrack()) return result;
  return matches.slice();
}

/**
 * Generates a Singles round-robin schedule where every pair meets exactly once.
 * For 5+ players, guarantees NO player plays back-to-back matches.
 */
export function generateSinglesSchedule(players, options = {}) {
  const { shuffle = false, rng = defaultRng } = options;
  const list = shuffle ? shuffleArray(players, rng) : players.slice();
  const n = list.length;

  // Build all unique pairs using circle method so rounds are balanced
  const circle = list.slice();
  if (n % 2 === 1) circle.push(null); // BYE slot
  const total = circle.length;
  const rounds = total - 1;
  const half = total / 2;

  const rawMatches = [];
  for (let r = 0; r < rounds; r += 1) {
    for (let i = 0; i < half; i += 1) {
      const pA = circle[i];
      const pB = circle[total - 1 - i];
      if (pA !== null && pB !== null) {
        rawMatches.push({
          id: `m-${rawMatches.length + 1}`,
          round: r + 1,
          teamA: [pA],
          teamB: [pB],
          resting: list.filter((p) => p !== pA && p !== pB),
          status: 'pending',
          result: null, // { games: [{A, B, winner}], winner: 'A'|'B' }
        });
      }
    }
    // Rotate circle keeping index 0 fixed
    const last = circle.pop();
    circle.splice(1, 0, last);
  }

  // For n >= 5, guarantee zero back-to-back matches
  const ordered = n >= 5 ? orderNoBackToBack(rawMatches) : rawMatches;
  return ordered.map((m, idx) => ({ ...m, id: `m-${idx + 1}`, order: idx + 1 }));
}

function pairKey(a, b) {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

/**
 * Generates a rotating-partner Doubles schedule for 4..12 players.
 * - For n = 5, uses the exact cyclic construction: 5 matches, everyone partners
 *   everyone exactly once, resting one player per match in order.
 * - For other counts, rotates partners so everyone partners fresh teammates,
 *   keeping match counts within 1 of each other (max - min <= 1).
 */
export function generateDoublesSchedule(players, options = {}) {
  const { shuffle = false, rng = defaultRng } = options;
  const list = shuffle ? shuffleArray(players, rng) : players.slice();
  const n = list.length;
  const matches = [];

  if (n === 5) {
    for (let r = 0; r < 5; r += 1) {
      const rest = list[r];
      const p1 = list[(r + 1) % 5];
      const p2 = list[(r + 4) % 5];
      const p3 = list[(r + 2) % 5];
      const p4 = list[(r + 3) % 5];
      matches.push({
        id: `m-${r + 1}`,
        order: r + 1,
        round: r + 1,
        teamA: [p1, p2],
        teamB: [p3, p4],
        resting: [rest],
        status: 'pending',
        result: null,
      });
    }
    return matches;
  }

  // General rotating-partner scheduler for n = 4, 6..12
  const playedCount = new Map(list.map((p) => [p, 0]));
  const partnerUsed = new Map(); // pairKey -> count
  const oppUsed = new Map(); // pairKey -> count

  const totalUniquePairs = (n * (n - 1)) / 2;
  // Minimum matches needed so every player gets balanced games (within 1)
  // Aim to cover all unique partnerships while keeping plays balanced
  const targetMatches = Math.max(
    Math.ceil(n / 2),
    Math.ceil(totalUniquePairs / 2)
  );
  // Cap so tournaments remain practical for 10-12 players
  const maxMatches = n <= 6 ? targetMatches : Math.min(targetMatches, Math.ceil((n * (n - 1)) / 4));
  const numMatches = Math.max(n === 4 ? 3 : 5, maxMatches);

  for (let m = 0; m < numMatches; m += 1) {
    // Pick 4 players with lowest playedCount (tie-break: original order / shuffled)
    const sorted = list
      .slice()
      .sort((a, b) => playedCount.get(a) - playedCount.get(b) || list.indexOf(a) - list.indexOf(b));
    const chosen = sorted.slice(0, 4);

    // Evaluate all 3 possible ways to split 4 players into 2 teams
    const splits = [
      [[chosen[0], chosen[1]], [chosen[2], chosen[3]]],
      [[chosen[0], chosen[2]], [chosen[1], chosen[3]]],
      [[chosen[0], chosen[3]], [chosen[1], chosen[2]]],
    ];

    let bestSplit = splits[0];
    let bestScore = Infinity;
    for (const [tA, tB] of splits) {
      const pCost =
        (partnerUsed.get(pairKey(tA[0], tA[1])) || 0) * 100 +
        (partnerUsed.get(pairKey(tB[0], tB[1])) || 0) * 100;
      const oCost =
        (oppUsed.get(pairKey(tA[0], tB[0])) || 0) +
        (oppUsed.get(pairKey(tA[0], tB[1])) || 0) +
        (oppUsed.get(pairKey(tA[1], tB[0])) || 0) +
        (oppUsed.get(pairKey(tA[1], tB[1])) || 0);
      const totalCost = pCost + oCost;
      if (totalCost < bestScore) {
        bestScore = totalCost;
        bestSplit = [tA, tB];
      }
    }

    const [teamA, teamB] = bestSplit;
    chosen.forEach((p) => playedCount.set(p, playedCount.get(p) + 1));
    partnerUsed.set(pairKey(teamA[0], teamA[1]), (partnerUsed.get(pairKey(teamA[0], teamA[1])) || 0) + 1);
    partnerUsed.set(pairKey(teamB[0], teamB[1]), (partnerUsed.get(pairKey(teamB[0], teamB[1])) || 0) + 1);
    for (const a of teamA) {
      for (const b of teamB) {
        const k = pairKey(a, b);
        oppUsed.set(k, (oppUsed.get(k) || 0) + 1);
      }
    }

    matches.push({
      id: `m-${m + 1}`,
      order: m + 1,
      round: m + 1,
      teamA,
      teamB,
      resting: list.filter((p) => !chosen.includes(p)),
      status: 'pending',
      result: null,
    });
  }

  return matches;
}

export function generateSchedule(players, mode = 'singles', options = {}) {
  if (mode === 'fixed-doubles') {
    return generateFixedDoublesSchedule(players, options);
  }
  return mode === 'doubles'
    ? generateDoublesSchedule(players, options)
    : generateSinglesSchedule(players, options);
}

/**
 * Generates a Fixed-Team Doubles round-robin schedule.
 * Input teams can be strings like "Alice + Bob" / "Alice / Bob" or arrays of length 2.
 * Pairs consecutive players if given an even list of singles names (>=4).
 */
export function generateFixedDoublesSchedule(rawTeams, options = {}) {
  const { shuffle = false, rng = defaultRng } = options;
  const teams = [];
  for (let i = 0; i < rawTeams.length; i += 1) {
    const t = rawTeams[i];
    if (Array.isArray(t) && t.length >= 2) {
      teams.push([String(t[0]).trim(), String(t[1]).trim()]);
    } else if (typeof t === 'string' && /[+/&]/.test(t)) {
      const parts = t.split(/[+/&]/).map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) teams.push([parts[0], parts[1]]);
    } else if (i + 1 < rawTeams.length) {
      teams.push([String(rawTeams[i]).trim(), String(rawTeams[i + 1]).trim()]);
      i += 1;
    }
  }
  if (teams.length < 2) return [];
  const labels = teams.map((t) => `${t[0]} + ${t[1]}`);
  const teamMap = new Map(labels.map((lbl, idx) => [lbl, teams[idx]]));
  const base = generateSinglesSchedule(labels, { shuffle, rng });
  return base.map((m, idx) => ({
    ...m,
    id: `m-${idx + 1}`,
    order: idx + 1,
    teamA: teamMap.get(m.teamA[0]) || m.teamA,
    teamB: teamMap.get(m.teamB[0]) || m.teamB,
    resting: m.resting.flatMap((lbl) => teamMap.get(lbl) || [lbl]),
  }));
}

/**
 * Compute live tournament standings.
 * - Ranked by wins (desc).
 * - Two-way tie in Singles: head-to-head winner.
 * - Three+ way tie (or Doubles individual ranking): game diff, then point diff.
 */
export function computeStandings(players, mode, matches) {
  const table = new Map();
  players.forEach((name) => {
    table.set(name, {
      name,
      played: 0,
      won: 0,
      lost: 0,
      gamesWon: 0,
      gamesLost: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      gameDiff: 0,
      pointDiff: 0,
    });
  });

  // Track singles head-to-head results: "A\0B" -> winnerName
  const h2h = new Map();

  for (const m of matches) {
    if (m.status !== 'completed' || !m.result || !Array.isArray(m.result.games)) continue;
    const winnerSide = m.result.winner;
    if (winnerSide !== 'A' && winnerSide !== 'B') continue;

    let gA = 0;
    let gB = 0;
    let pA = 0;
    let pB = 0;
    for (const g of m.result.games) {
      pA += Number(g.A) || 0;
      pB += Number(g.B) || 0;
      if (g.winner === 'A') gA += 1;
      else if (g.winner === 'B') gB += 1;
    }

    for (const p of m.teamA) {
      const row = table.get(p);
      if (!row) continue;
      row.played += 1;
      if (winnerSide === 'A') row.won += 1;
      else row.lost += 1;
      row.gamesWon += gA;
      row.gamesLost += gB;
      row.pointsFor += pA;
      row.pointsAgainst += pB;
    }

    for (const p of m.teamB) {
      const row = table.get(p);
      if (!row) continue;
      row.played += 1;
      if (winnerSide === 'B') row.won += 1;
      else row.lost += 1;
      row.gamesWon += gB;
      row.gamesLost += gA;
      row.pointsFor += pB;
      row.pointsAgainst += pA;
    }

    if (mode === 'singles' && m.teamA.length === 1 && m.teamB.length === 1) {
      const a = m.teamA[0];
      const b = m.teamB[0];
      h2h.set(pairKey(a, b), winnerSide === 'A' ? a : b);
    }
  }

  const rows = [...table.values()].map((r) => ({
    ...r,
    gameDiff: r.gamesWon - r.gamesLost,
    pointDiff: r.pointsFor - r.pointsAgainst,
  }));

  // Group by wins so we can apply exact 2-way H2H vs 3+ gameDiff/pointDiff rule
  const byWins = new Map();
  for (const r of rows) {
    if (!byWins.has(r.won)) byWins.set(r.won, []);
    byWins.get(r.won).push(r);
  }

  const sortedWinKeys = [...byWins.keys()].sort((a, b) => b - a);
  const ranked = [];
  for (const w of sortedWinKeys) {
    const group = byWins.get(w);
    if (group.length === 2 && mode === 'singles') {
      const [x, y] = group;
      const headWinner = h2h.get(pairKey(x.name, y.name));
      if (headWinner === x.name) {
        ranked.push(x, y);
        continue;
      }
      if (headWinner === y.name) {
        ranked.push(y, x);
        continue;
      }
    }
    group.sort(
      (a, b) =>
        b.gameDiff - a.gameDiff ||
        b.pointDiff - a.pointDiff ||
        b.pointsFor - a.pointsFor ||
        a.name.localeCompare(b.name)
    );
    ranked.push(...group);
  }

  return ranked.map((r, i) => ({ ...r, rank: i + 1 }));
}

/**
 * Generate a Knockout Finals bracket from completed round-robin standings.
 * - Singles (4+ players): SF1 (#1 vs #4), SF2 (#2 vs #3), 3rd-place playoff, Grand Final.
 * - Doubles (4+ players): Balanced Grand Final (#1 + #4 vs #2 + #3).
 */
export function generateKnockoutBracket(standings, mode = 'singles') {
  if (!Array.isArray(standings) || standings.length < 4) return null;
  const top4 = standings.slice(0, 4).map((r) => r.name);

  if (mode === 'doubles') {
    return {
      mode: 'doubles',
      seeds: top4,
      matches: [
        {
          id: 'ko-final',
          stage: 'Grand Final',
          teamA: [top4[0], top4[3]],
          teamB: [top4[1], top4[2]],
          status: 'pending',
          result: null,
        },
      ],
    };
  }

  return {
    mode: 'singles',
    seeds: top4,
    matches: [
      {
        id: 'ko-sf1',
        stage: 'Semifinal 1',
        teamA: [top4[0]],
        teamB: [top4[3]],
        status: 'pending',
        result: null,
      },
      {
        id: 'ko-sf2',
        stage: 'Semifinal 2',
        teamA: [top4[1]],
        teamB: [top4[2]],
        status: 'pending',
        result: null,
      },
      {
        id: 'ko-3rd',
        stage: '3rd Place',
        teamA: ['TBD (SF1 Loser)'],
        teamB: ['TBD (SF2 Loser)'],
        status: 'locked',
        result: null,
      },
      {
        id: 'ko-final',
        stage: 'Grand Final',
        teamA: ['TBD (SF1 Winner)'],
        teamB: ['TBD (SF2 Winner)'],
        status: 'locked',
        result: null,
      },
    ],
  };
}

function getMatchWinnerAndLoser(match) {
  if (!match || match.status !== 'completed' || !match.result) return { winner: null, loser: null };
  if (match.result.winner === 'A') return { winner: match.teamA.slice(), loser: match.teamB.slice() };
  if (match.result.winner === 'B') return { winner: match.teamB.slice(), loser: match.teamA.slice() };
  return { winner: null, loser: null };
}

function teamsEqual(t1, t2) {
  return Array.isArray(t1) && Array.isArray(t2) && t1.length === t2.length && t1.every((v, i) => v === t2[i]);
}

/**
 * Recompute Grand Final and 3rd-Place slots from Semifinal results.
 * Clears stale downstream results whenever a semifinal team changes or is cleared.
 */
export function advanceKnockoutBracket(knockout) {
  if (!knockout || !Array.isArray(knockout.matches) || knockout.mode !== 'singles') return knockout;
  const sf1 = knockout.matches.find((m) => m.id === 'ko-sf1');
  const sf2 = knockout.matches.find((m) => m.id === 'ko-sf2');
  const third = knockout.matches.find((m) => m.id === 'ko-3rd');
  const final = knockout.matches.find((m) => m.id === 'ko-final');
  if (!sf1 || !sf2 || !third || !final) return knockout;

  const r1 = getMatchWinnerAndLoser(sf1);
  const r2 = getMatchWinnerAndLoser(sf2);
  const ready = Boolean(r1.winner && r2.winner);

  const nextFinalA = ready ? r1.winner : ['TBD (SF1 Winner)'];
  const nextFinalB = ready ? r2.winner : ['TBD (SF2 Winner)'];
  if (!teamsEqual(final.teamA, nextFinalA) || !teamsEqual(final.teamB, nextFinalB)) {
    final.teamA = nextFinalA;
    final.teamB = nextFinalB;
    final.result = null;
    final.status = ready ? 'pending' : 'locked';
  } else if (ready && final.status === 'locked') {
    final.status = 'pending';
  } else if (!ready) {
    final.status = 'locked';
  }

  const nextThirdA = ready ? r1.loser : ['TBD (SF1 Loser)'];
  const nextThirdB = ready ? r2.loser : ['TBD (SF2 Loser)'];
  if (!teamsEqual(third.teamA, nextThirdA) || !teamsEqual(third.teamB, nextThirdB)) {
    third.teamA = nextThirdA;
    third.teamB = nextThirdB;
    third.result = null;
    third.status = ready ? 'pending' : 'locked';
  } else if (ready && third.status === 'locked') {
    third.status = 'pending';
  } else if (!ready) {
    third.status = 'locked';
  }

  return knockout;
}

export function getKnockoutChampion(knockout) {
  if (!knockout || !Array.isArray(knockout.matches)) return null;
  const final = knockout.matches.find((m) => m.id === 'ko-final');
  const { winner } = getMatchWinnerAndLoser(final);
  return winner ? winner.join(' + ') : null;
}
