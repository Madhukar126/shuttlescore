import test from 'node:test';
import assert from 'node:assert/strict';
import {
  replayMatch,
  removeLastPointInCurrentGame,
  getUmpireAnnouncement,
} from '../js/engine.js';

function pts(sides) {
  return sides.map((side) => ({ type: 'POINT', side }));
}

test('default format is best of 3 to 15 with cap 21 and interval at 8', () => {
  const s = replayMatch({}, []);
  assert.equal(s.format.id, 'bo3-15');
  assert.equal(s.format.target, 15);
  assert.equal(s.format.cap, 21);
  assert.equal(s.format.intervalAt, 8);
  assert.equal(s.serverSide, 'A');
  assert.equal(s.serverCourt, 'right');
});

test('3x15 deuce at 14-all and sudden-death cap at 20-all (21 wins)', () => {
  // Reach 14-14
  const evs = [];
  for (let i = 0; i < 14; i += 1) {
    evs.push({ type: 'POINT', side: 'A' }, { type: 'POINT', side: 'B' });
  }
  let s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.scores.A, 14);
  assert.equal(s.scores.B, 14);
  assert.equal(s.isDeuce, true);

  // 15-14 does not win (must win by 2)
  evs.push({ type: 'POINT', side: 'A' });
  s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.gameNumber, 1);
  assert.equal(s.scores.A, 15);
  assert.equal(s.gamePoint.A, true);

  // Play to 20-20
  evs.push({ type: 'POINT', side: 'B' }); // 15-15
  for (let i = 0; i < 5; i += 1) {
    evs.push({ type: 'POINT', side: 'A' }, { type: 'POINT', side: 'B' });
  }
  s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.scores.A, 20);
  assert.equal(s.scores.B, 20);
  assert.equal(s.gamePoint.A, true);
  assert.equal(s.gamePoint.B, true);

  // 21st point wins Game 1 immediately
  evs.push({ type: 'POINT', side: 'B' });
  s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.gamesWon.B, 1);
  assert.equal(s.gameNumber, 2);
  assert.equal(s.completedGames[0].A, 20);
  assert.equal(s.completedGames[0].B, 21);
  assert.equal(s.serverSide, 'B'); // game winner serves first in next game
  assert.equal(s.endsSwapped, true);
});

test('3x21 deuce at 20-all and cap at 29-all (30 wins)', () => {
  const evs = [];
  for (let i = 0; i < 29; i += 1) {
    evs.push({ type: 'POINT', side: 'A' }, { type: 'POINT', side: 'B' });
  }
  let s = replayMatch({ format: 'bo3-21' }, evs);
  assert.equal(s.scores.A, 29);
  assert.equal(s.scores.B, 29);
  assert.equal(s.gameNumber, 1);
  evs.push({ type: 'POINT', side: 'A' });
  s = replayMatch({ format: 'bo3-21' }, evs);
  assert.equal(s.gamesWon.A, 1);
  assert.equal(s.completedGames[0].A, 30);
  assert.equal(s.completedGames[0].B, 29);
});

test('required doubles rotation sequence from 0-0 (A1 serving to B1)', () => {
  const config = {
    mode: 'doubles',
    format: 'bo3-15',
    firstServer: 'A',
    firstServerPlayer: 0, // A1
    firstReceiverPlayer: 0, // B1
    names: { A: ['A1', 'A2'], B: ['B1', 'B2'] },
  };

  let s = replayMatch(config, []);
  assert.equal(s.serverPlayerName, 'A1');
  assert.equal(s.receiverPlayerName, 'B1');
  assert.equal(s.serverCourt, 'right');

  // A wins -> A1 serves from left to B2
  const evs = [{ type: 'POINT', side: 'A' }];
  s = replayMatch(config, evs);
  assert.equal(s.scores.A, 1);
  assert.equal(s.scores.B, 0);
  assert.equal(s.serverPlayerName, 'A1');
  assert.equal(s.serverCourt, 'left');
  assert.equal(s.receiverPlayerName, 'B2');

  // then B wins -> B2 serves from left to A1
  evs.push({ type: 'POINT', side: 'B' });
  s = replayMatch(config, evs);
  assert.equal(s.scores.A, 1);
  assert.equal(s.scores.B, 1);
  assert.equal(s.serverPlayerName, 'B2');
  assert.equal(s.serverCourt, 'left');
  assert.equal(s.receiverPlayerName, 'A1');

  // then B wins -> B2 serves from right to A2
  evs.push({ type: 'POINT', side: 'B' });
  s = replayMatch(config, evs);
  assert.equal(s.scores.A, 1);
  assert.equal(s.scores.B, 2);
  assert.equal(s.serverPlayerName, 'B2');
  assert.equal(s.serverCourt, 'right');
  assert.equal(s.receiverPlayerName, 'A2');

  // then A wins -> A2 serves from right to B2
  evs.push({ type: 'POINT', side: 'A' });
  s = replayMatch(config, evs);
  assert.equal(s.scores.A, 2);
  assert.equal(s.scores.B, 2);
  assert.equal(s.serverPlayerName, 'A2');
  assert.equal(s.serverCourt, 'right');
  assert.equal(s.receiverPlayerName, 'B2');
});

test('interval triggers ONLY for the first side to reach 8 (3x15) or 11 (3x21)', () => {
  // 3x15: A reaches 8 first
  const evs15 = pts(['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A']);
  let s = replayMatch({ format: 'bo3-15' }, evs15);
  assert.equal(s.lastEventInfo.kind, 'interval');
  assert.equal(s.lastEventInfo.intervalSeconds, 60);

  // Now B catches up to 8 -> NO second interval
  const evs15Catch = [...evs15, ...pts(['B', 'B', 'B', 'B', 'B', 'B', 'B', 'B'])];
  s = replayMatch({ format: 'bo3-15' }, evs15Catch);
  assert.equal(s.scores.B, 8);
  assert.notEqual(s.lastEventInfo.kind, 'interval');
  assert.equal(s.lastEventInfo.intervalSeconds, 0);

  // 3x21: B reaches 11 first
  const evs21 = pts(Array(11).fill('B'));
  s = replayMatch({ format: 'bo3-21' }, evs21);
  assert.equal(s.lastEventInfo.kind, 'interval');
  assert.equal(s.lastEventInfo.intervalSeconds, 60);

  // Now A reaches 11 -> NO second interval
  const evs21Catch = [...evs21, ...pts(Array(11).fill('A'))];
  s = replayMatch({ format: 'bo3-21' }, evs21Catch);
  assert.notEqual(s.lastEventInfo.kind, 'interval');
});

test('deciding-game change of ends at 8 (3x15) and 11 (3x21)', () => {
  // Game 1 to A (15-0), Game 2 to B (15-0)
  const evs = [
    ...pts(Array(15).fill('A')), // endsSwapped: true
    ...pts(Array(15).fill('B')), // endsSwapped: false
  ];
  let s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.gameNumber, 3);
  assert.equal(s.endsSwapped, false);

  // Reach 8 in Game 3 -> changeEnds true & endsSwapped flips to true
  const evsWith8 = [...evs, ...pts(Array(8).fill('A'))];
  s = replayMatch({ format: 'bo3-15' }, evsWith8);
  assert.equal(s.lastEventInfo.kind, 'interval');
  assert.equal(s.lastEventInfo.changeEnds, true);
  assert.equal(s.endsSwapped, true);

  // Verify classic 3x21 deciding game switch at 11
  const evs21 = [
    ...pts(Array(21).fill('A')),
    ...pts(Array(21).fill('B')),
    ...pts(Array(11).fill('B')),
  ];
  s = replayMatch({ format: 'bo3-21' }, evs21);
  assert.equal(s.gameNumber, 3);
  assert.equal(s.lastEventInfo.kind, 'interval');
  assert.equal(s.lastEventInfo.changeEnds, true);
});

test('undo across a game boundary restores previous game cleanly', () => {
  const evs = pts(Array(15).fill('A'));
  let s = replayMatch({ format: 'bo3-15' }, evs);
  assert.equal(s.gameNumber, 2);
  assert.equal(s.gamesWon.A, 1);
  assert.equal(s.endsSwapped, true);

  // Pop last event (undo)
  const undone = evs.slice(0, -1);
  s = replayMatch({ format: 'bo3-15' }, undone);
  assert.equal(s.gameNumber, 1);
  assert.equal(s.gamesWon.A, 0);
  assert.equal(s.scores.A, 14);
  assert.equal(s.endsSwapped, false);
  assert.equal(s.completedGames.length, 0);
});

test('removeLastPointInCurrentGame only removes from the active game', () => {
  const config = { format: 'bo3-15' };
  const evs = [...pts(Array(15).fill('A')), { type: 'POINT', side: 'B' }];
  const removed = removeLastPointInCurrentGame(config, evs, 'A');
  // Side A has no points in game 2, so nothing removed
  assert.equal(removed.length, evs.length);

  const removedB = removeLastPointInCurrentGame(config, evs, 'B');
  const s = replayMatch(config, removedB);
  assert.equal(s.scores.B, 0);
  assert.equal(s.gameNumber, 2);
});

test('umpire voice announces server score first and service over', () => {
  const config = { format: 'bo3-15', firstServer: 'A' };
  const evs = pts(['A', 'A', 'B']); // A served, got 2, B won -> service over 1-2
  const s = replayMatch(config, evs);
  assert.equal(getUmpireAnnouncement(s), 'Service over, 1, 2');
});

test('misconduct cards: yellow warns, red awards 1 point to opponent, black disqualifies', () => {
  let s = replayMatch({}, [{ type: 'CARD', side: 'A', card: 'yellow' }]);
  assert.equal(s.scores.A, 0);
  assert.equal(s.scores.B, 0);
  assert.equal(s.lastEventInfo.kind, 'card');

  s = replayMatch({}, [{ type: 'CARD', side: 'A', card: 'red' }]);
  assert.equal(s.scores.B, 1);
  assert.equal(s.serverSide, 'B');

  s = replayMatch({}, [{ type: 'CARD', side: 'A', card: 'black' }]);
  assert.equal(s.matchOver, true);
  assert.equal(s.winner, 'B');
});

test('retire and walkover end match awarding win to opponent, and doubles Game 1 shows serve picker', () => {
  let s = replayMatch({ mode: 'doubles' }, []);
  assert.equal(s.needsGameServeChoice, true);

  s = replayMatch({}, [{ type: 'RETIRE', side: 'B', reason: 'retired' }]);
  assert.equal(s.matchOver, true);
  assert.equal(s.winner, 'A');
  assert.equal(s.lastEventInfo.reason, 'retired');

  s = replayMatch({}, [{ type: 'RETIRE', side: 'A', reason: 'walkover' }]);
  assert.equal(s.matchOver, true);
  assert.equal(s.winner, 'B');
  assert.equal(s.lastEventInfo.reason, 'walkover');
});
