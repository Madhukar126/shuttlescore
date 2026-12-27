import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVoiceCommand,
  generateCoachingInsights,
  computeEloRatings,
  sortPlayersByElo,
  computePlayerStats,
  computeEloHistory,
  getClubLeaderboard,
} from '../js/insights.js';
import { replayMatch } from '../js/engine.js';

test('parseVoiceCommand recognizes standard commands and player names', () => {
  assert.equal(parseVoiceCommand('Point A').cmd, 'POINT_A');
  assert.equal(parseVoiceCommand('side b please').cmd, 'POINT_B');
  assert.equal(parseVoiceCommand('undo').cmd, 'UNDO');
  assert.equal(parseVoiceCommand('call a let').cmd, 'LET');
  assert.equal(parseVoiceCommand('service fault').cmd, 'FAULT');
  assert.equal(parseVoiceCommand('swap ends').cmd, 'SWAP');
  assert.equal(parseVoiceCommand('point to Alice', 'Alice', 'Bob').cmd, 'POINT_A');
  assert.equal(parseVoiceCommand('Bob scores', 'Alice', 'Bob').cmd, 'POINT_B');
  assert.equal(parseVoiceCommand('random chatter'), null);
});

test('generateCoachingInsights produces serve-hold and streak insights', () => {
  const evs = [
    { type: 'POINT', side: 'A' },
    { type: 'POINT', side: 'A' },
    { type: 'POINT', side: 'A' },
    { type: 'POINT', side: 'A' },
    { type: 'POINT', side: 'A' },
  ];
  const s = replayMatch({ names: { A: ['Ravi', 'A2'], B: ['Sam', 'B2'] } }, evs);
  const tips = generateCoachingInsights(s);
  assert.ok(tips.length >= 1);
  assert.ok(tips.some((t) => t.includes('Ravi') && t.includes('5 straight')));
});

test('computeEloRatings and sortPlayersByElo rank winners higher', () => {
  const history = [
    { nameA: 'Alice', nameB: 'Bob', winner: 'B' },
    { nameA: 'Alice', nameB: 'Bob', winner: 'B' },
    { nameA: 'Bob', nameB: 'Charlie', winner: 'B' },
  ];
  const ratings = computeEloRatings(history);
  assert.ok(ratings.get('bob').rating > 1200);
  assert.ok(ratings.get('alice').rating < 1200);
  const seeded = sortPlayersByElo(['Alice', 'Charlie', 'Bob'], history);
  assert.equal(seeded[0], 'Bob');
});

test('computePlayerStats returns win%, Elo, and head-to-head record', () => {
  const history = [
    { nameA: 'Alice', nameB: 'Bob', winner: 'A' },
    { nameA: 'Alice', nameB: 'Bob', winner: 'B' },
    { nameA: 'Alice', nameB: 'Charlie', winner: 'A' },
  ];
  const st = computePlayerStats('Alice', history);
  assert.equal(st.played, 3);
  assert.equal(st.wins, 2);
  assert.equal(st.losses, 1);
  assert.equal(st.winPct, 67);
  assert.equal(st.headToHead[0].name, 'Bob');
  assert.equal(st.headToHead[0].won, 1);
  assert.equal(st.headToHead[0].lost, 1);
});

test('computeEloHistory tracks rating progression and getClubLeaderboard ranks players', () => {
  // History is newest-first
  const history = [
    { nameA: 'Alice', nameB: 'Bob', winner: 'A', date: 'Day 2' },
    { nameA: 'Alice', nameB: 'Bob', winner: 'B', date: 'Day 1' },
  ];
  const pts = computeEloHistory('Alice', history);
  assert.equal(pts.length, 3);
  assert.equal(pts[0].rating, 1200);
  assert.ok(pts[1].rating < 1200); // lost Day 1
  assert.ok(pts[2].delta > 0);     // won Day 2

  const lb = getClubLeaderboard(history);
  assert.equal(lb.length, 2);
  assert.equal(lb[0].matches, 2);
  assert.equal(lb[0].rating + lb[1].rating, 2400);
});
