import test from 'node:test';
import assert from 'node:assert/strict';
import { searchRulesByScenario } from '../js/rules.js';
import { getLang } from '../js/i18n.js';

test('searchRulesByScenario finds the right BWF rulings offline', () => {
  const netHits = searchRulesByScenario('partner touched net after smash');
  assert.ok(netHits.length > 0);
  assert.ok(netHits[0].title.toLowerCase().includes('net'));

  const serveHits = searchRulesByScenario('1.15 serve height');
  assert.ok(serveHits.length > 0);
  assert.ok(serveHits[0].title.includes('1.15'));

  const empty = searchRulesByScenario('the and or');
  assert.equal(empty.length, 0);
});

test('i18n returns supported locales and falls back to English', () => {
  assert.equal(getLang('hi').speechLang, 'hi-IN');
  assert.equal(getLang('kn').speechLang, 'kn-IN');
  assert.equal(getLang('ta').speechLang, 'ta-IN');
  assert.equal(getLang('ms').speechLang, 'ms-MY');
  assert.equal(getLang('unknown').speechLang, 'en-GB');
});
