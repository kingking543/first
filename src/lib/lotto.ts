import { sampleNumbers } from './number-sampling.ts';
import { selectQuantified } from './quantified.ts';
let fallbackId = 0;

export const strategyNames = { balanced: '均衡分散', omission: '遗漏过滤', random: '普通随机' } as const;
export type SmartStrategy = Exclude<keyof typeof strategyNames, 'random'>;
export interface Preferences { enabled: boolean; strategy: SmartStrategy }
export const PREFERENCES_KEY = 'lotto_preferences_v1';

export function parsePreferences(saved: string | null): Preferences {
  try {
    const prefs = JSON.parse(saved ?? 'null');
    if (typeof prefs?.enabled === 'boolean' && (prefs.strategy === 'balanced' || prefs.strategy === 'omission')) {
      return { enabled: prefs.enabled, strategy: prefs.strategy };
    }
  } catch { /* Ignore corrupted local settings. */ }
  return { enabled: true, strategy: 'balanced' };
}

export const MAX_EXCLUSIONS = 10;
export function omissionCandidates(front: readonly { number: number; overdue: number }[]): number[] {
  return front.filter(item => item.overdue >= 10 && item.overdue <= 19).map(item => item.number);
}

interface OmissionFilter { period: string; candidates: number[] }

export interface LottoSet {
  strategy?: keyof typeof strategyNames;
  sourcePeriod?: string;
  excludedFront?: number[];
  id: string;
  front: number[];
  back: number[];
  timestamp: number;
  isSmart?: boolean;
  // Only older records in lotto_history carry these fields.
  score?: number;
  scoreVersion?: 2;
}

export const GENERATED_HISTORY_KEY = 'lotto_history';
export const HISTORY_LIMIT = 50;

export function generateLottoSets(count: number, smart: boolean, random = Math.random, filter?: OmissionFilter): LottoSet[] {
  if (!Number.isInteger(count) || count < 1 || count > HISTORY_LIMIT) throw new RangeError('Generate between 1 and 50 sets');
  const omission = smart ? filter : undefined;
  const candidates = omission?.candidates ?? [];
  if (omission && ((count > 5 && count !== 10) || !validZone(candidates, candidates.length, 35))) {
    throw new RangeError('Invalid omission filter or batch size');
  }
  const excludedFront = candidates.length > MAX_EXCLUSIONS
    ? sampleNumbers(MAX_EXCLUSIONS, candidates.length, random).map(i => candidates[i - 1]).sort((a, b) => a - b)
    : [...candidates];
  const strategy = omission ? 'omission' : smart ? 'balanced' : 'random';
  const numbers = smart
    ? selectQuantified(count, random, excludedFront)
    : Array.from({ length: count }, () => ({ front: sampleNumbers(5, 35, random), back: sampleNumbers(2, 12, random) }));
  return numbers.map(set => {
    const timestamp = Date.now();
    const id = globalThis.crypto?.randomUUID?.() ?? `${timestamp.toString(36)}-${++fallbackId}`;
    return {
      ...set, id, timestamp, isSmart: smart, strategy,
      ...(omission && { sourcePeriod: omission.period, excludedFront }),
    };
  });
}

function validZone(value: unknown, count: number, maximum: number): value is number[] {
  return Array.isArray(value) && value.length === count && new Set(value).size === count &&
    value.every(n => Number.isInteger(n) && n >= 1 && n <= maximum);
}

function isLottoSet(value: unknown): value is LottoSet {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<LottoSet>;
  return typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) && item.timestamp > 0 &&
    validZone(item.front, 5, 35) && validZone(item.back, 2, 12) &&
    (item.isSmart === undefined || typeof item.isSmart === 'boolean') &&
    (item.score === undefined || (typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0 && item.score <= 100));
}

export function parseGeneratedHistory(saved: string | null): LottoSet[] {
  try {
    const data: unknown = JSON.parse(saved ?? '[]');
    if (!Array.isArray(data)) return [];
    const ids = new Set<string>();
    return data.filter((item): item is LottoSet => {
      if (!isLottoSet(item) || ids.has(item.id)) return false;
      ids.add(item.id);
      return true;
    }).slice(0, HISTORY_LIMIT).map(item => {
      const { scoreVersion, strategy, sourcePeriod, excludedFront, ...base } = item;
      if (strategy === 'omission' && base.isSmart && typeof sourcePeriod === 'string' && /^\d{5}$/.test(sourcePeriod)
        && Array.isArray(excludedFront) && excludedFront.length <= MAX_EXCLUSIONS
        && validZone(excludedFront, excludedFront.length, 35) && !excludedFront.some(n => base.front.includes(n))) {
        Object.assign(base, { strategy, sourcePeriod, excludedFront });
      } else if ((strategy === 'balanced' && base.isSmart) || (strategy === 'random' && base.isSmart === false)) {
        Object.assign(base, { strategy });
      }
      return scoreVersion === 2 ? { ...base, scoreVersion: 2 as const } : base;
    });
  } catch {
    return [];
  }
}

export function appendGeneratedHistory(history: LottoSet[], sets: LottoSet[]): LottoSet[] {
  return [...sets, ...history].slice(0, HISTORY_LIMIT);
}

export function formatLottoSet(set: LottoSet): string {
  return `前区: ${set.front.join(', ')} | 后区: ${set.back.join(', ')}`;
}
