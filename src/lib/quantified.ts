import { sampleNumbers, sampleNumbersInOrder, unitRandom } from './number-sampling.ts';
import type { LottoSet } from './lotto.ts';
type Numbers = Pick<LottoSet, 'front' | 'back'>;
const overlap = (left: number[], right: number[]) => left.filter(number => right.includes(number)).length;
const key = (set: Numbers) => set.front.join(',') + '|' + set.back.join(',');

// One-based positions, not fixed numbers. The same two permutations apply to
// every row so all pairwise and higher-order intersections stay intact.
const tenSetLayout = [
  { front: [16, 17, 18, 19, 20], back: [1, 2] },
  { front: [21, 22, 23, 24, 25], back: [3, 4] },
  { front: [1, 2, 3, 4, 5], back: [5, 6] },
  { front: [6, 26, 27, 28, 29], back: [5, 7] },
  { front: [6, 7, 8, 9, 30], back: [6, 8] },
  { front: [1, 10, 11, 12, 13], back: [7, 8] },
  { front: [2, 10, 14, 31, 32], back: [9, 10] },
  { front: [3, 7, 11, 15, 33], back: [9, 11] },
  { front: [4, 8, 12, 15, 34], back: [10, 12] },
  { front: [5, 9, 13, 14, 35], back: [11, 12] },
] as const;

function arrangeTen(random: () => number): Numbers[] {
  const front = sampleNumbersInOrder(35, 35, random);
  const back = sampleNumbersInOrder(12, 12, random);
  return tenSetLayout.map(row => ({
    front: row.front.map(n => front[n - 1]).sort((a, b) => a - b),
    back: row.back.map(n => back[n - 1]).sort((a, b) => a - b),
  }));
}

export function selectQuantified(count: number, random: () => number, excludedFront: readonly number[] = []): Numbers[] {
  if (excludedFront.length && count > 5) throw new RangeError('Omission filtering supports up to five sets');
  if (count === 10) return arrangeTen(random);
  // Up to six tickets fit both pools without sharing any number within a zone.
  if (count <= 6) {
    const pool = excludedFront.length
      ? Array.from({ length: 35 }, (_, i) => i + 1).filter(n => !excludedFront.includes(n))
      : null;
    const indices = sampleNumbersInOrder(count * 5, pool?.length ?? 35, random);
    const front = pool ? indices.map(i => pool[i - 1]) : indices;
    const back = sampleNumbersInOrder(count * 2, 12, random);
    // Partition the random order first; sorting the whole pool would bias early tickets.
    return Array.from({ length: count }, (_, i) => ({
      front: front.slice(i * 5, i * 5 + 5).sort((a, b) => a - b),
      back: back.slice(i * 2, i * 2 + 2).sort((a, b) => a - b),
    }));
  }
  // Compatibility for other API batch sizes above six.
  const unique = new Map<string, Numbers>();
  for (let i = 0; i < Math.max(160, count * 48); i++) {
    const set = { front: sampleNumbers(5, 35, random), back: sampleNumbers(2, 12, random) };
    unique.set(key(set), set);
  }
  // Bounded fallback for an unusually repetitive random source.
  for (let i = 0; unique.size < count && i < count * 12; i++) {
    const front = Array.from({ length: 5 }, (_, j) => (i + j) % 35 + 1).sort((a, b) => a - b);
    const back = [i % 12 + 1, (i + 1) % 12 + 1].sort((a, b) => a - b);
    unique.set(key({ front, back }), { front, back });
  }
  const candidates = [...unique.values()];
  const selected: Numbers[] = [];
  const usedFront = new Set<number>(), usedBack = new Set<number>();
  while (selected.length < count) {
    const weights = candidates.map(candidate => {
      const newFront = candidate.front.filter(number => !usedFront.has(number)).length;
      const newBack = candidate.back.filter(number => !usedBack.has(number)).length;
      const maxFront = Math.max(0, ...selected.map(other => overlap(candidate.front, other.front)));
      const maxBack = Math.max(0, ...selected.map(other => overlap(candidate.back, other.back)));
      return selected.length ? Math.exp(0.9 * newFront + 1.1 * newBack - 0.45 * maxFront - 0.55 * maxBack) : 1;
    });
    let target = unitRandom(random) * weights.reduce((a, b) => a + b, 0);
    let index = weights.length - 1;
    for (let i = 0; i < weights.length; i++) {
      target -= weights[i];
      if (target < 0) { index = i; break; }
    }
    const [set] = candidates.splice(index, 1);
    selected.push(set);
    set.front.forEach(number => usedFront.add(number));
    set.back.forEach(number => usedBack.add(number));
  }
  return selected;
}
