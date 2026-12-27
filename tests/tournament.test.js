import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAndValidateNames,
  generateSinglesSchedule,
  generateDoublesSchedule,
  generateFixedDoublesSchedule,
  computeStandings,
  generateKnockoutBracket,
  advanceKnockoutBracket,
  getKnockoutChampion,
} from '../js/tournament.js';

function makeNames(n) {
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
}

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

test('name validation blocks blanks, duplicates, and out-of-range counts', () => {
  assert.equal(parseAndValidateNames('', 'singles').ok, false);
  assert.equal(parseAndValidateNames('A, B', 'singles').ok, false);
  assert.equal(parseAndValidateNames('A, B, C', 'doubles').ok, false);
  assert.equal(parseAndValidateNames('A, a, B, C', 'singles').ok, false);
  assert.equal(parseAndValidateNames(makeNames(13).join('\n'), 'singles').ok, false);
  assert.equal(parseAndValidateNames('A\nB\nC\nD\nE', 'doubles').ok, true);
});

for (let n = 3; n <= 12; n += 1) {
  test(`singles schedule for ${n} players: every pair once${n >= 5 ? ', no back-to-back' : ''}`, () => {
    const players = makeNames(n);
    const schedule = generateSinglesSchedule(players);
    const expectedMatches = (n * (n - 1)) / 2;
    assert.equal(schedule.length, expectedMatches);

    const seenPairs = new Set();
    for (let i = 0; i < schedule.length; i += 1) {
      const m = schedule[i];
      const [a] = m.teamA;
      const [b] = m.teamB;
      assert.notEqual(a, b);
      const pk = pairKey(a, b);
      assert.equal(seenPairs.has(pk), false, `Duplicate pair ${pk}`);
      seenPairs.add(pk);

      if (n >= 5 && i > 0) {
        const prev = schedule[i - 1];
        const prevPlayers = new Set([...prev.teamA, ...prev.teamB]);
        assert.equal(prevPlayers.has(a), false, `Player ${a} played back-to-back at match ${i + 1}`);
        assert.equal(prevPlayers.has(b), false, `Player ${b} played back-to-back at match ${i + 1}`);
      }
    }
  });
}

test('5-player doubles matches exact example: 5 matches, everyone partners everyone once, resting A..E', () => {
  const players = ['A', 'B', 'C', 'D', 'E'];
  const schedule = generateDoublesSchedule(players);
  assert.equal(schedule.length, 5);

  const partnerPairs = new Set();
  for (let i = 0; i < 5; i += 1) {
    const m = schedule[i];
    assert.deepEqual(m.resting, [players[i]]);
    const all4 = [...m.teamA, ...m.teamB];
    assert.equal(new Set(all4).size, 4);
    partnerPairs.add(pairKey(m.teamA[0], m.teamA[1]));
    partnerPairs.add(pairKey(m.teamB[0], m.teamB[1]));
  }
  assert.equal(partnerPairs.size, 10);
});

for (let n = 4; n <= 12; n += 1) {
  test(`doubles schedule for ${n} players: 4 distinct players per match, balanced match counts (within 1)`, () => {
    const players = makeNames(n);
    const schedule = generateDoublesSchedule(players);
    assert.ok(schedule.length >= 3);

    const counts = new Map(players.map((p) => [p, 0]));
    for (const m of schedule) {
      const playing = [...m.teamA, ...m.teamB];
      assert.equal(playing.length, 4);
      assert.equal(new Set(playing).size, 4);
      assert.equal(m.resting.length, n - 4);
      for (const p of playing) counts.set(p, counts.get(p) + 1);
    }

    const vals = [...counts.values()];
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    assert.ok(max - min <= 1, `Unbalanced counts for ${n} players: ${vals.join(',')}`);
  });
}

test('standings: singles 2-way tie uses head-to-head; 3-way tie uses game diff then point diff', () => {
  const players = ['A', 'B', 'C'];
  const matches = [
    { teamA: ['A'], teamB: ['B'], status: 'completed', result: { winner: 'B', games: [{ A: 10, B: 15, winner: 'B' }] } },
    { teamA: ['A'], teamB: ['C'], status: 'completed', result: { winner: 'A', games: [{ A: 15, B: 12, winner: 'A' }] } },
  ];
  // A and B both have 1 win (B beat A H2H) -> B ranks above A even though A has -2 and B has +5?
  // Let's also test when A has higher point diff than B but B beat A H2H:
  matches[1].result = { winner: 'A', games: [{ A: 15, B: 0, winner: 'A' }] }; // A diff = +10, B diff = +5
  const ranked2 = computeStandings(players, 'singles', matches);
  assert.equal(ranked2[0].name, 'B');
  assert.equal(ranked2[1].name, 'A');

  // 3-way tie at 1 win each -> gameDiff then pointDiff
  // Here match teamA = B, teamB = C; C wins 15-10 so teamB wins -> gB=1, gA=0, pB=15, pA=10
  matches.push({
    teamA: ['B'],
    teamB: ['C'],
    status: 'completed',
    result: { winner: 'B', games: [{ A: 10, B: 15, winner: 'B' }] },
  });
  const ranked3 = computeStandings(players, 'singles', matches);
  // A: +10, B: 0, C: -10
  assert.equal(ranked3[0].name, 'A');
  assert.equal(ranked3[1].name, 'B');
  assert.equal(ranked3[2].name, 'C');
});

test('standings: doubles skips head-to-head and ranks individuals by wins, gameDiff, pointDiff', () => {
  const players = ['A', 'B', 'C', 'D'];
  const matches = [
    { teamA: ['A', 'B'], teamB: ['C', 'D'], status: 'completed', result: { winner: 'A', games: [{ A: 15, B: 12, winner: 'A' }] } },
    { teamA: ['C', 'B'], teamB: ['A', 'D'], status: 'completed', result: { winner: 'A', games: [{ A: 15, B: 5, winner: 'A' }] } },
  ];
  const ranked = computeStandings(players, 'doubles', matches);
  assert.equal(ranked[0].name, 'B'); // 2 wins
  assert.equal(ranked[1].name, 'C'); // 1 win, +7
  assert.equal(ranked[2].name, 'A'); // 1 win, -7
  assert.equal(ranked[3].name, 'D'); // 0 wins
});

test('knockout bracket: singles SF -> Final/3rd place, resets stale final on SF flip', () => {
  const standings = [
    { name: 'A' },
    { name: 'B' },
    { name: 'C' },
    { name: 'D' },
    { name: 'E' },
  ];
  assert.equal(generateKnockoutBracket([{ name: 'A' }, { name: 'B' }, { name: 'C' }], 'singles'), null);

  const ko = generateKnockoutBracket(standings, 'singles');
  assert.equal(ko.matches.length, 4);
  const sf1 = ko.matches.find((m) => m.id === 'ko-sf1');
  const sf2 = ko.matches.find((m) => m.id === 'ko-sf2');
  const final = ko.matches.find((m) => m.id === 'ko-final');
  const third = ko.matches.find((m) => m.id === 'ko-3rd');

  assert.deepEqual(sf1.teamA, ['A']);
  assert.deepEqual(sf1.teamB, ['D']);
  assert.deepEqual(sf2.teamA, ['B']);
  assert.deepEqual(sf2.teamB, ['C']);
  assert.equal(final.status, 'locked');

  // Complete both semifinals: A beats D, C beats B
  sf1.status = 'completed';
  sf1.result = { winner: 'A', games: [{ A: 15, B: 10, winner: 'A' }] };
  sf2.status = 'completed';
  sf2.result = { winner: 'B', games: [{ A: 12, B: 15, winner: 'B' }] };
  advanceKnockoutBracket(ko);

  assert.equal(final.status, 'pending');
  assert.deepEqual(final.teamA, ['A']);
  assert.deepEqual(final.teamB, ['C']);
  assert.deepEqual(third.teamA, ['D']);
  assert.deepEqual(third.teamB, ['B']);

  // Complete Grand Final: C wins
  final.status = 'completed';
  final.result = { winner: 'B', games: [{ A: 13, B: 15, winner: 'B' }] };
  assert.equal(getKnockoutChampion(ko), 'C');

  // Flip SF1 winner to D -> final resets to pending with D vs C
  sf1.result = { winner: 'B', games: [{ A: 10, B: 15, winner: 'B' }] };
  advanceKnockoutBracket(ko);
  assert.equal(final.status, 'pending');
  assert.equal(final.result, null);
  assert.deepEqual(final.teamA, ['D']);
  assert.deepEqual(getKnockoutChampion(ko), null);
});

test('knockout bracket: doubles pairs #1+#4 vs #2+#3 for balanced Grand Final', () => {
  const ko = generateKnockoutBracket([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], 'doubles');
  assert.equal(ko.matches.length, 1);
  assert.deepEqual(ko.matches[0].teamA, ['A', 'D']);
  assert.deepEqual(ko.matches[0].teamB, ['B', 'C']);
  ko.matches[0].status = 'completed';
  ko.matches[0].result = { winner: 'A', games: [{ A: 15, B: 11, winner: 'A' }] };
  assert.equal(getKnockoutChampion(ko), 'A + D');
});

test('fixed-team doubles pairs teams and schedules round-robin matches', () => {
  const sched = generateFixedDoublesSchedule(['A + B', 'C + D', 'E + F']);
  assert.equal(sched.length, 3);
  assert.equal(sched.every((m) => m.teamA.length === 2 && m.teamB.length === 2), true);
  assert.equal(sched.some((m) => m.teamA[0] === 'A' && m.teamA[1] === 'B' || m.teamB[0] === 'A' && m.teamB[1] === 'B'), true);
});
