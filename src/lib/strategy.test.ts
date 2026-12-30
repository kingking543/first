import assert from 'node:assert/strict';
import test from 'node:test';
import * as lotto from './lotto.ts';
import { seededRandom } from '../../scripts/research/backtest-lib.ts';

const period = '26149';
const filter = { period, candidates: [1, 3, 5, 8, 19, 20, 30] };

test('only 10–19 inclusive qualify, with latest appearance counted as zero', () => {
  const data = [0, 9, 10, 19, 20, 50].map((overdue, i) => ({ number: i + 1, overdue }));
  assert.deepEqual(lotto.omissionCandidates(data), [3, 4]);
});

test('one and five use the filtered front pool, retain back stream and coverage without scoring', () => {
  for (const count of [1, 5]) {
    const filtered = lotto.generateLottoSets(count, true, () => 0, filter);
    assert.deepEqual(filtered[0].front, [2, 4, 6, 7, 9]);
    for (let i = 0; i < 20; i++) {
      const sets = lotto.generateLottoSets(count, true, seededRandom(i), filter);
      const regular = lotto.generateLottoSets(count, true, seededRandom(i));
      assert.deepEqual(sets.map(x => x.back), regular.map(x => x.back));
      assert.equal(new Set(sets.flatMap(s => s.front)).size, 5 * count);
      assert.equal(new Set(sets.flatMap(s => s.back)).size, 2 * count);
      for (const s of sets) {
        assert.ok(s.front.every(n => !filter.candidates.includes(n) && n >= 1 && n <= 35));
        assert.deepEqual(s.front, [...s.front].sort((a, b) => a - b));
        assert.ok(!('score' in s) && !('scoreVersion' in s));
        assert.equal(s.strategy, 'omission');
        assert.equal(s.sourcePeriod, period);
        assert.deepEqual(s.excludedFront, filter.candidates);
      }
      assert.deepEqual(lotto.parseGeneratedHistory(JSON.stringify(sets)), sets);
    }
  }
});

test('more than ten candidates gives one random exclusion set of ten per batch', () => {
  const candidates = Array.from({ length: 13 }, (_, i) => i + 1);
  const draws = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const sets = lotto.generateLottoSets(5, true, seededRandom(i), { period, candidates });
    const absent = candidates.filter(n => !sets.some(s => s.front.includes(n)));
    assert.equal(absent.length, 10);
    assert.equal(new Set(sets.flatMap(s => s.front)).size, 25);
    for (const s of sets) assert.deepEqual(s.excludedFront, absent);
    draws.add(String(absent));
  }
  assert.ok(draws.size > 1);
});

test('empty omission set keeps the same sequence, and ordinary mode ignores filters', () => {
  const normal = lotto.generateLottoSets(5, true, seededRandom(7));
  const noTargets = lotto.generateLottoSets(5, true, seededRandom(7), { period, candidates: [] });
  assert.deepEqual(noTargets.map(s => s.front), normal.map(s => s.front));
  assert.equal(noTargets[0].strategy, 'omission');
  assert.equal(normal[0].strategy, 'balanced');
  const random = lotto.generateLottoSets(1, false, () => 0, filter)[0];
  assert.deepEqual(random.front, [1, 2, 3, 4, 5]);
  assert.equal(random.strategy, 'random');
  assert.equal(random.excludedFront, undefined);
});

test('strategy settings default safely and preserve the last smart choice when disabled', () => {
  const defaults = { enabled: true, strategy: 'balanced' };
  for (const s of [null, 'bad', '{}', '{"enabled":"no","strategy":"omission"}', '{"enabled":false,"strategy":"oops"}']) {
    assert.deepEqual(lotto.parsePreferences(s), defaults);
  }
  const saved = { enabled: false, strategy: 'omission' };
  assert.deepEqual(lotto.parsePreferences(JSON.stringify(saved)), saved);
});

test('unknown metadata cannot inject a strategy or invalidate legacy tickets', () => {
  const set = lotto.generateLottoSets(1, true, () => 0)[0];
  const [saved] = lotto.parseGeneratedHistory(JSON.stringify([{ ...set, strategy: 'bad', sourcePeriod: 12, excludedFront: {} }]));
  assert.equal(saved.strategy, undefined);
  assert.equal(saved.excludedFront, undefined);
  assert.equal(saved.sourcePeriod, undefined);
  assert.deepEqual(saved.front, set.front);
});
