import test from 'node:test';
import assert from 'node:assert/strict';
import { exportHistoryCSV, parseImportedHistory } from '../js/storage.js';

test('exportHistoryCSV escapes quotes, commas, and neutralizes formula prefixes', () => {
  const csv = exportHistoryCSV([
    {
      date: '2026-12-27, 10:00',
      mode: 'singles',
      format: 'bo3-15',
      nameA: '=HYPERLINK("bad")',
      nameB: 'Bob "B"',
      gamesWonA: 2,
      gamesWonB: 0,
      winner: 'A',
      completedGames: [
        { A: 15, B: 10, winner: 'A' },
        { A: 15, B: 12, winner: 'A' },
      ],
      durationSeconds: 610,
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Date,Mode,Format'));
  assert.ok(lines[1].includes('"2026-12-27, 10:00"'));
  assert.ok(lines[1].includes(`"'=HYPERLINK(""bad"")"`));
  assert.ok(lines[1].includes('"Bob ""B"""'));
  assert.ok(lines[1].includes('15-10 | 15-12'));
});

test('parseImportedHistory validates structure and skips bad entries', () => {
  assert.equal(parseImportedHistory('').ok, false);
  assert.equal(parseImportedHistory('{bad json').ok, false);
  const res = parseImportedHistory(
    JSON.stringify({
      matches: [
        { id: '1', date: '2026-12-27', mode: 'singles', format: 'bo3-15', nameA: 'A', nameB: 'B', winner: 'A', completedGames: [{ A: 15, B: 9, winner: 'A' }] },
        { id: '2', broken: true },
      ],
    })
  );
  assert.equal(res.ok, true);
  assert.equal(res.matches.length, 1);
  assert.equal(res.skipped, 1);
});
