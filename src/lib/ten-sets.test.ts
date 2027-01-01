import assert from 'node:assert/strict';
import test from 'node:test';
import { generateLottoSets, parseGeneratedHistory } from './lotto.ts';
import { sampleNumbersInOrder } from './number-sampling.ts';

function randomFor(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test('ten balanced sets permute each full pool once and preserve the layout', () => {
  const identity = generateLottoSets(10, true, () => 0);
  for (let seed = 0; seed < 50; seed++) {
    const random = randomFor(seed);
    const sets = generateLottoSets(10, true, random);
    const expected = randomFor(seed);
    assert.deepEqual(parseGeneratedHistory(JSON.stringify(sets)), sets);
    assert.ok(sets.every(s => s.strategy === 'balanced' && !s.excludedFront));
    for (const zone of ['front', 'back'] as const) {
      const size = zone === 'front' ? 35 : 12;
      const pool = sampleNumbersInOrder(size, size, expected);
      const values = sets.flatMap(s => s[zone]);
      assert.equal(new Set(values).size, size);
      for (const n of pool) assert.ok(values.filter(x => x === n).length <= 2);
      sets.forEach((s, i) => {
        assert.equal(new Set(s[zone]).size, zone === 'front' ? 5 : 2);
        assert.deepEqual(s[zone], identity[i][zone].map(n => pool[n - 1]).sort((a, b) => a - b));
      });
    }
    for (const [i, s] of sets.entries()) {
      for (const t of sets.slice(0, i)) {
        const shared = s.front.filter(n => t.front.includes(n)).length + s.back.filter(n => t.back.includes(n)).length;
        assert.ok(shared <= 1);
      }
    }
  }
});

function countWinningDraws(sets: ReturnType<typeof generateLottoSets>) {
  // Each bit denotes one ticket. Count winning back draws for every subset
  // of tickets having exactly two front hits, if none has three or more.
  const backWins = Array.from({ length: 1 << 10 }, (_, mask) => {
    let wins = 0;
    for (let a = 1; a <= 12; a++) for (let b = a + 1; b <= 12; b++) {
      if (sets.some(({ back }, i) => Number(back.includes(a)) + Number(back.includes(b)) >= (mask & (1 << i) ? 1 : 2))) wins++;
    }
    return wins;
  });
  const owners = Array.from({ length: 36 }, (_, n) =>
    sets.reduce((mask, s, i) => s.front.includes(n) ? mask | (1 << i) : mask, 0));
  let wins = 0;
  function visit(start: number, left: number, once: number, twice: number, thrice: number) {
    if (!left) {
      wins += thrice ? 66 : backWins[twice];
      return;
    }
    for (let n = start; n <= 36 - left; n++) {
      const hit = owners[n];
      visit(n + 1, left - 1, once | hit, twice | (once & hit), thrice | (twice & hit));
    }
  }
  visit(1, 5, 0, 0, 0);
  return wins;
}

test('ten balanced sets cover exactly 12,046,296 out of 21,425,712 draws', () => {
  assert.equal(countWinningDraws(generateLottoSets(10, true, randomFor(42))), 12_046_296);
});

test('ten filtered sets preserve the measured coverage for every allowed pool size', () => {
  // Indexed by number of exclusions. Draws still use all 35 front numbers.
  const coverage = [12_046_296, 12_016_112, 11_984_423, 11_953_397, 11_923_328, 11_894_028,
    11_854_908, 11_814_116, 11_776_532, 11_737_268, 11_700_962];
  for (const [count, expected] of coverage.entries()) {
    const candidates = sampleNumbersInOrder(count, 35, randomFor(count));
    const filter = { period: '26149', candidates };
    const sets = generateLottoSets(10, true, randomFor(42), filter);
    assert.equal(sets.length, 10);
    assert.equal(countWinningDraws(sets), expected, 'excluded ' + count);
    assert.deepEqual(parseGeneratedHistory(JSON.stringify(sets)), sets);
    assert.equal(new Set(sets.flatMap(s => s.front)).size, 35 - count);
    assert.equal(new Set(sets.flatMap(s => s.back)).size, 12);
    for (const [i, s] of sets.entries()) {
      assert.equal(s.strategy, 'omission');
      assert.equal(s.sourcePeriod, filter.period);
      assert.deepEqual(s.excludedFront, candidates);
      assert.ok(s.front.every(n => !candidates.includes(n)));
      for (const t of sets.slice(0, i)) {
        const shared = s.front.filter(n => t.front.includes(n)).length + s.back.filter(n => t.back.includes(n)).length;
        assert.ok(shared <= 1);
      }
    }
  }
});

test('ten sets share one capped exclusion list and resample it for a new batch', () => {
  const candidates = Array.from({ length: 14 }, (_, i) => 2 * i + 1);
  const lists = new Set<string>();
  for (let seed = 1; seed <= 10; seed++) {
    const sets = generateLottoSets(10, true, randomFor(seed), { period: '26149', candidates });
    const absent = candidates.filter(n => !sets.some(s => s.front.includes(n)));
    assert.equal(absent.length, 10);
    for (const s of sets) assert.deepEqual(s.excludedFront, absent);
    lists.add(absent.join());
  }
  assert.ok(lists.size > 1);
});

test('invalid omission inputs are rejected and random mode ignores filters', () => {
  const filter = { period: '26149', candidates: [1] };
  for (const count of [6, 9, 11]) {
    assert.throws(() => generateLottoSets(count, true, Math.random, filter), RangeError);
  }
  for (const candidates of [[1, 1], [0], [36]]) {
    assert.throws(() => generateLottoSets(10, true, Math.random, { ...filter, candidates }), RangeError);
  }
  const sets = generateLottoSets(10, false, () => 0, filter);
  assert.equal(sets.length, 10);
  assert.ok(sets.every(s => s.strategy === 'random' && s.front.join() === '1,2,3,4,5' && s.back.join() === '1,2'));
});
