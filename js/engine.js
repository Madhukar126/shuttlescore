/**
 * ShuttleScore pure scoring engine (BWF Laws).
 * Zero DOM or storage dependencies.
 * Match state is deterministically rebuilt from (config, events).
 * Undo/redo operates strictly on the event log pointer (or array).
 */

export const FORMATS = {
  'bo3-15': {
    id: 'bo3-15',
    label: 'Bo3 · 15',
    fullLabel: 'Best of 3 to 15 (2027 BWF)',
    target: 15,
    cap: 21,
    gamesToWin: 2,
    totalGames: 3,
    intervalAt: 8,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 14,
  },
  'bo3-21': {
    id: 'bo3-21',
    label: 'Bo3 · 21',
    fullLabel: 'Classic Best of 3 to 21',
    target: 21,
    cap: 30,
    gamesToWin: 2,
    totalGames: 3,
    intervalAt: 11,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 20,
  },
  'single-15': {
    id: 'single-15',
    label: '1 × 15',
    fullLabel: 'Single Game to 15 (Tournament)',
    target: 15,
    cap: 21,
    gamesToWin: 1,
    totalGames: 1,
    intervalAt: 8,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 14,
  },
  'single-21': {
    id: 'single-21',
    label: '1 × 21',
    fullLabel: 'Single Game to 21',
    target: 21,
    cap: 30,
    gamesToWin: 1,
    totalGames: 1,
    intervalAt: 11,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 20,
  },
  'bo3-11': {
    id: 'bo3-11',
    label: 'Bo3 · 11',
    fullLabel: 'Best of 3 to 11 (cap 15)',
    target: 11,
    cap: 15,
    gamesToWin: 2,
    totalGames: 3,
    intervalAt: 6,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 10,
  },
  'bo5-21': {
    id: 'bo5-21',
    label: 'Bo5 · 21',
    fullLabel: 'Best of 5 to 21',
    target: 21,
    cap: 30,
    gamesToWin: 3,
    totalGames: 5,
    intervalAt: 11,
    intervalSeconds: 60,
    betweenGamesSeconds: 120,
    deuceAt: 20,
  },
};

export const DEFAULT_CONFIG = {
  mode: 'singles', // 'singles' | 'doubles'
  format: 'bo3-15',
  firstServer: 'A', // 'A' | 'B'
  firstServerPlayer: 0, // 0 or 1 (doubles)
  firstReceiverPlayer: 0, // 0 or 1 (doubles)
  names: {
    A: ['Player A1', 'Player A2'],
    B: ['Player B1', 'Player B2'],
  },
  startedAt: null,
};

export function normalizeConfig(raw = {}) {
  const format = FORMATS[raw.format] ? raw.format : DEFAULT_CONFIG.format;
  const mode = raw.mode === 'doubles' ? 'doubles' : 'singles';
  const firstServer = raw.firstServer === 'B' ? 'B' : 'A';
  const firstServerPlayer = raw.firstServerPlayer === 1 ? 1 : 0;
  const firstReceiverPlayer = raw.firstReceiverPlayer === 1 ? 1 : 0;
  const namesA = Array.isArray(raw.names?.A) ? raw.names.A : DEFAULT_CONFIG.names.A;
  const namesB = Array.isArray(raw.names?.B) ? raw.names.B : DEFAULT_CONFIG.names.B;
  return {
    mode,
    format,
    firstServer,
    firstServerPlayer,
    firstReceiverPlayer,
    names: {
      A: [sanitizeName(namesA[0], 'Player A1'), sanitizeName(namesA[1], 'Player A2')],
      B: [sanitizeName(namesB[0], 'Player B1'), sanitizeName(namesB[1], 'Player B2')],
    },
    startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : null,
  };
}

function sanitizeName(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, 32);
  return trimmed || fallback;
}

export function otherSide(side) {
  return side === 'A' ? 'B' : 'A';
}

export function getFormat(formatId) {
  return FORMATS[formatId] || FORMATS['bo3-15'];
}

export function checkGameWinner(scoreA, scoreB, fmt) {
  if (scoreA >= fmt.cap) return 'A';
  if (scoreB >= fmt.cap) return 'B';
  if (scoreA >= fmt.target && scoreA - scoreB >= 2) return 'A';
  if (scoreB >= fmt.target && scoreB - scoreA >= 2) return 'B';
  return null;
}

export function createInitialDoublesCourt(serverSide, serverPlayerIdx = 0, receiverPlayerIdx = 0) {
  const recSide = otherSide(serverSide);
  const court = {
    A: { right: 0, left: 1 },
    B: { right: 0, left: 1 },
  };
  // At 0-0 (even), server stands on right, receiver stands on right.
  court[serverSide] = { right: serverPlayerIdx, left: serverPlayerIdx === 0 ? 1 : 0 };
  court[recSide] = { right: receiverPlayerIdx, left: receiverPlayerIdx === 0 ? 1 : 0 };
  return court;
}

export function getServiceCourtSide(score) {
  return score % 2 === 0 ? 'right' : 'left';
}

/**
 * Rebuild the entire match state deterministically from config + event log.
 * Event types:
 *  - { type: 'POINT', side: 'A'|'B', fault?: boolean, ts?: number }
 *  - { type: 'LET', ts?: number }
 *  - { type: 'SWAP_ENDS', ts?: number }
 *  - { type: 'SET_GAME_SERVE', game: number, serverSide: 'A'|'B', serverPlayer: 0|1, receiverPlayer: 0|1, ts?: number }
 */
export function replayMatch(rawConfig, events = []) {
  const config = normalizeConfig(rawConfig);
  const fmt = getFormat(config.format);

  let gameNumber = 1;
  let scores = { A: 0, B: 0 };
  let gamesWon = { A: 0, B: 0 };
  let completedGames = []; // { game, A, B, winner, rallies: [...] }
  let currentRallies = []; // [{ index, type, side, scoreA, scoreB, serverBefore, serviceOver, fault, ts }]
  let allPoints = []; // for insights across whole match
  let serverSide = config.firstServer;
  let court = createInitialDoublesCourt(
    config.firstServer,
    config.firstServerPlayer,
    config.firstReceiverPlayer
  );
  let endsSwapped = false;
  let intervalTriggeredThisGame = false;
  let decidingSwitchDone = false;
  let matchOver = false;
  let winner = null;
  let lastEventInfo = null; // { kind, text, intervalSeconds, changeEnds, serviceOver, gameWinner, matchWinner }
  let startTs = config.startedAt;
  let endTs = null;

  // Insights counters
  let pointsWonOnServe = { A: 0, B: 0 };
  let pointsServed = { A: 0, B: 0 };
  let runSide = null;
  let runLen = 0;
  let longestRun = { side: null, count: 0 };

  for (let i = 0; i < events.length; i += 1) {
    let ev = events[i];
    if (!ev || typeof ev !== 'object') continue;
    const ts = typeof ev.ts === 'number' ? ev.ts : null;
    if (startTs === null && ts !== null) startTs = ts;
    if (ts !== null) endTs = ts;

    if (ev.type === 'SWAP_ENDS') {
      endsSwapped = !endsSwapped;
      lastEventInfo = {
        kind: 'swap',
        text: 'Ends swapped',
        intervalSeconds: 0,
        changeEnds: false,
        serviceOver: false,
        gameWinner: null,
        matchWinner: null,
      };
      continue;
    }

    if (ev.type === 'SET_GAME_SERVE') {
      if (
        !matchOver &&
        scores.A === 0 &&
        scores.B === 0 &&
        (ev.game == null || ev.game === gameNumber)
      ) {
        const nextServerSide = ev.serverSide === 'B' ? 'B' : 'A';
        serverSide = nextServerSide;
        court = createInitialDoublesCourt(
          nextServerSide,
          ev.serverPlayer === 1 ? 1 : 0,
          ev.receiverPlayer === 1 ? 1 : 0
        );
        lastEventInfo = {
          kind: 'serve_setup',
          text: `Game ${gameNumber} serve order updated`,
          intervalSeconds: 0,
          changeEnds: false,
          serviceOver: false,
          gameWinner: null,
          matchWinner: null,
        };
      }
      continue;
    }

    if (matchOver) continue;

    if (ev.type === 'LET') {
      currentRallies.push({
        index: currentRallies.length + 1,
        type: 'LET',
        side: 'LET',
        scoreA: scores.A,
        scoreB: scores.B,
        serverBefore: serverSide,
        serviceOver: false,
        fault: false,
        ts,
      });
      lastEventInfo = {
        kind: 'let',
        text: 'Let — replay rally',
        intervalSeconds: 0,
        changeEnds: false,
        serviceOver: false,
        gameWinner: null,
        matchWinner: null,
      };
      continue;
    }

    if (ev.type === 'CARD' && (ev.side === 'A' || ev.side === 'B')) {
      const card = ev.card === 'red' || ev.card === 'black' ? ev.card : 'yellow';
      if (card === 'yellow') {
        currentRallies.push({
          index: currentRallies.length + 1,
          type: 'CARD',
          card: 'yellow',
          side: ev.side,
          scoreA: scores.A,
          scoreB: scores.B,
          serverBefore: serverSide,
          serviceOver: false,
          fault: false,
          ts,
        });
        lastEventInfo = {
          kind: 'card',
          card: 'yellow',
          text: `Yellow card (warning) to ${ev.side}`,
          intervalSeconds: 0,
          changeEnds: false,
          serviceOver: false,
          gameWinner: null,
          matchWinner: null,
        };
        continue;
      }
      if (card === 'black') {
        const opp = otherSide(ev.side);
        matchOver = true;
        winner = opp;
        currentRallies.push({
          index: currentRallies.length + 1,
          type: 'CARD',
          card: 'black',
          side: ev.side,
          scoreA: scores.A,
          scoreB: scores.B,
          serverBefore: serverSide,
          serviceOver: false,
          fault: true,
          ts,
        });
        lastEventInfo = {
          kind: 'match_win',
          card: 'black',
          text: `Black card (disqualification) to ${ev.side} — ${opp} wins`,
          intervalSeconds: 0,
          changeEnds: false,
          serviceOver: false,
          gameWinner: opp,
          matchWinner: opp,
        };
        continue;
      }
      // Red card: award 1 point to the opponent by falling through as a POINT
      ev = { type: 'POINT', side: otherSide(ev.side), fault: true, card: 'red', ts };
    }

    if (ev.type === 'RETIRE' && (ev.side === 'A' || ev.side === 'B')) {
      const opp = otherSide(ev.side);
      const reason = ev.reason === 'walkover' ? 'walkover' : 'retired';
      matchOver = true;
      winner = opp;
      currentRallies.push({
        index: currentRallies.length + 1,
        type: 'RETIRE',
        side: ev.side,
        reason,
        scoreA: scores.A,
        scoreB: scores.B,
        serverBefore: serverSide,
        serviceOver: false,
        fault: false,
        ts,
      });
      lastEventInfo = {
        kind: 'match_win',
        reason,
        text: `${ev.side} ${reason === 'walkover' ? 'walkover' : 'retired'} — ${opp} wins`,
        intervalSeconds: 0,
        changeEnds: false,
        serviceOver: false,
        gameWinner: opp,
        matchWinner: opp,
      };
      continue;
    }

    if (ev.type !== 'POINT' || (ev.side !== 'A' && ev.side !== 'B')) continue;

    const scoringSide = ev.side;
    const serverBefore = serverSide;
    const serviceOver = scoringSide !== serverBefore;

    pointsServed[serverBefore] += 1;
    if (!serviceOver) {
      pointsWonOnServe[scoringSide] += 1;
    }

    // Score increments
    scores[scoringSide] += 1;

    // Doubles court rotation: partners swap courts ONLY when winning a point on their own serve.
    // On "service over", nobody moves.
    if (config.mode === 'doubles' && !serviceOver) {
      const sideCourt = court[scoringSide];
      court[scoringSide] = { right: sideCourt.left, left: sideCourt.right };
    }
    serverSide = scoringSide;

    // Longest scoring run
    if (runSide === scoringSide) {
      runLen += 1;
    } else {
      runSide = scoringSide;
      runLen = 1;
    }
    if (runLen > longestRun.count) {
      longestRun = { side: scoringSide, count: runLen };
    }

    const rallyEntry = {
      index: currentRallies.length + 1,
      type: 'POINT',
      side: scoringSide,
      scoreA: scores.A,
      scoreB: scores.B,
      diff: scores.A - scores.B,
      game: gameNumber,
      serverBefore,
      serviceOver,
      fault: Boolean(ev.fault),
      ts,
    };
    currentRallies.push(rallyEntry);
    allPoints.push(rallyEntry);

    // Check interval (ONLY for the FIRST side to reach intervalAt in this game)
    let intervalSeconds = 0;
    let changeEnds = false;
    const leadScore = Math.max(scores.A, scores.B);
    const trailScore = Math.min(scores.A, scores.B);
    const isDecidingGame = fmt.totalGames > 1 && gameNumber === fmt.totalGames;

    if (!intervalTriggeredThisGame && leadScore === fmt.intervalAt && trailScore < fmt.intervalAt) {
      intervalTriggeredThisGame = true;
      intervalSeconds = fmt.intervalSeconds;
      if (isDecidingGame && !decidingSwitchDone) {
        decidingSwitchDone = true;
        endsSwapped = !endsSwapped;
        changeEnds = true;
      }
    }

    // Check game win
    const gameWinner = checkGameWinner(scores.A, scores.B, fmt);
    if (gameWinner) {
      completedGames.push({
        game: gameNumber,
        A: scores.A,
        B: scores.B,
        winner: gameWinner,
        rallies: currentRallies.slice(),
      });
      gamesWon[gameWinner] += 1;

      if (gamesWon[gameWinner] >= fmt.gamesToWin) {
        matchOver = true;
        winner = gameWinner;
        lastEventInfo = {
          kind: 'match_win',
          text: `Match over — ${gameWinner} wins ${gamesWon.A}–${gamesWon.B}`,
          intervalSeconds: 0,
          changeEnds: false,
          serviceOver,
          gameWinner,
          matchWinner: gameWinner,
          fault: Boolean(ev.fault),
        };
      } else {
        const finalA = scores.A;
        const finalB = scores.B;
        gameNumber += 1;
        scores = { A: 0, B: 0 };
        currentRallies = [];
        intervalTriggeredThisGame = false;
        decidingSwitchDone = false;
        // Game winner serves first in the next game; change ends after each game
        serverSide = gameWinner;
        court = createInitialDoublesCourt(gameWinner, 0, 0);
        endsSwapped = !endsSwapped;
        lastEventInfo = {
          kind: 'game_win',
          text: `Game ${gameNumber - 1} to ${gameWinner} (${finalA}–${finalB}). Change ends.`,
          intervalSeconds: fmt.betweenGamesSeconds,
          changeEnds: true,
          serviceOver,
          gameWinner,
          matchWinner: null,
          fault: Boolean(ev.fault),
        };
      }
    } else if (intervalSeconds > 0) {
      lastEventInfo = {
        kind: 'interval',
        text: changeEnds
          ? `Interval (${fmt.intervalAt}) — Change ends!`
          : `Interval (${fmt.intervalAt}) — 60s break`,
        intervalSeconds,
        changeEnds,
        serviceOver,
        gameWinner: null,
        matchWinner: null,
        fault: Boolean(ev.fault),
      };
    } else {
      lastEventInfo = {
        kind: 'point',
        text: ev.fault
          ? `Service fault — point to ${scoringSide}`
          : serviceOver
            ? `Service over — point to ${scoringSide}`
            : `Point to ${scoringSide}`,
        intervalSeconds: 0,
        changeEnds: false,
        serviceOver,
        gameWinner: null,
        matchWinner: null,
        fault: Boolean(ev.fault),
      };
    }
  }

  // Compute active server & receiver court info
  const serverCourt = getServiceCourtSide(scores[serverSide]);
  const receiverSide = otherSide(serverSide);
  const receiverCourt = serverCourt; // diagonally opposite means same side label (right->right, left->left)
  const serverPlayerIndex = config.mode === 'doubles' ? court[serverSide][serverCourt] : 0;
  const receiverPlayerIndex = config.mode === 'doubles' ? court[receiverSide][receiverCourt] : 0;

  const gamePointA = !matchOver && checkGameWinner(scores.A + 1, scores.B, fmt) === 'A';
  const gamePointB = !matchOver && checkGameWinner(scores.A, scores.B + 1, fmt) === 'B';
  const matchPointA = gamePointA && gamesWon.A + 1 >= fmt.gamesToWin;
  const matchPointB = gamePointB && gamesWon.B + 1 >= fmt.gamesToWin;
  const isDeuce = !matchOver && scores.A >= fmt.deuceAt && scores.B >= fmt.deuceAt && scores.A === scores.B;

  const durationSeconds =
    startTs !== null && endTs !== null && endTs >= startTs ? Math.round((endTs - startTs) / 1000) : 0;

  return {
    config,
    format: fmt,
    gameNumber,
    scores,
    gamesWon,
    completedGames,
    currentRallies,
    allPoints,
    serverSide,
    serverCourt,
    receiverSide,
    receiverCourt,
    serverPlayerIndex,
    receiverPlayerIndex,
    serverPlayerName: config.names[serverSide][serverPlayerIndex] || config.names[serverSide][0],
    receiverPlayerName: config.names[receiverSide][receiverPlayerIndex] || config.names[receiverSide][0],
    court,
    endsSwapped,
    intervalTriggeredThisGame,
    decidingSwitchDone,
    matchOver,
    winner,
    gamePoint: { A: gamePointA, B: gamePointB },
    matchPoint: { A: matchPointA, B: matchPointB },
    isDeuce,
    lastEventInfo,
    insights: {
      pointsWonOnServe,
      pointsServed,
      longestRun,
      totalRallies: allPoints.length,
      durationSeconds,
      momentum: allPoints.map((p) => p.diff),
    },
    needsGameServeChoice:
      !matchOver && config.mode === 'doubles' && scores.A === 0 && scores.B === 0,
  };
}

/**
 * Remove the last POINT event for `side` in the CURRENT game only,
 * returning a new event log array without mutating the input.
 */
export function removeLastPointInCurrentGame(config, events, side) {
  let lastGameBoundary = -1;
  // Walk forwards tracking game completions to find where current game starts
  let runningEvents = [];
  for (let i = 0; i < events.length; i += 1) {
    const prev = replayMatch(config, runningEvents);
    runningEvents.push(events[i]);
    const next = replayMatch(config, runningEvents);
    if (next.gameNumber > prev.gameNumber) {
      lastGameBoundary = i;
    }
  }
  for (let i = events.length - 1; i > lastGameBoundary; i -= 1) {
    if (events[i]?.type === 'POINT' && events[i].side === side) {
      return [...events.slice(0, i), ...events.slice(i + 1)];
    }
  }
  return events.slice();
}

/**
 * Build spoken umpire announcement text (server's score first).
 */
export function getUmpireAnnouncement(state) {
  if (!state?.lastEventInfo) return '';
  const info = state.lastEventInfo;
  const sSide = state.serverSide;
  const rSide = state.receiverSide;
  const sScore = state.scores[sSide];
  const rScore = state.scores[rSide];
  const fmtNum = (n) => (n === 0 ? 'love' : String(n));

  if (info.kind === 'match_win') {
    const wName =
      state.config.mode === 'doubles'
        ? `${state.config.names[state.winner][0]} and ${state.config.names[state.winner][1]}`
        : state.config.names[state.winner][0];
    return `Game, match, won by ${wName}`;
  }
  if (info.kind === 'game_win') {
    return `Game. Interval, two minutes. Change ends.`;
  }
  if (info.kind === 'let') {
    return 'Let, play again';
  }
  if (info.kind === 'interval') {
    const base = sScore === rScore ? `${fmtNum(sScore)} all` : `${fmtNum(sScore)}, ${fmtNum(rScore)}`;
    return info.changeEnds ? `${base}. Interval, change ends.` : `${base}. Interval.`;
  }

  let call = '';
  if (info.serviceOver) {
    call = 'Service over, ';
  }
  if (sScore === 0 && rScore === 0) {
    return 'Love all, play';
  }
  call += sScore === rScore ? `${fmtNum(sScore)} all` : `${fmtNum(sScore)}, ${fmtNum(rScore)}`;

  if (state.matchPoint.A || state.matchPoint.B) {
    call += '. Match point';
  } else if (state.gamePoint.A || state.gamePoint.B) {
    call += '. Game point';
  }
  return call;
}

export function getDisplayTeamName(config, side) {
  if (config.mode === 'doubles') {
    return `${config.names[side][0]} / ${config.names[side][1]}`;
  }
  return config.names[side][0];
}
