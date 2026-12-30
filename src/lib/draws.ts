export interface WinningDraw {
  period: string;
  date: string;
  front: number[];
  back: number[];
}

export interface DrawSnapshot {
  fetchedAt: string;
  source?: DrawSourceId;
  draws: WinningDraw[];
}

export const DRAW_SOURCES = {
  'china-sporttery': { name: '中国体彩网', url: 'https://www.lottery.gov.cn/kj/kjlb.html?dlt' },
  'fujian-sporttery': { name: '福建体彩网', url: 'https://www.fjtc.com.cn/node_309522.htm?gameType=f' },
} as const;
export type DrawSourceId = keyof typeof DRAW_SOURCES;
export const DRAW_COUNT = 50;
export const DRAW_CACHE_KEY = 'dlt_official_draws_v1';
export const OFFICIAL_SOURCE_URL = 'https://www.lottery.gov.cn/kj/kjlb.html?dlt';
export const OFFICIAL_HISTORY_URL = 'https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=85&provinceId=0&pageSize=50&isVerify=1&pageNo=1';

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('开奖数据格式错误');
  return value as Record<string, unknown>;
}

function balls(value: unknown, count: number, maximum: number): number[] {
  if (!Array.isArray(value) || value.length !== count || new Set(value).size !== count ||
      value.some(n => !Number.isInteger(n) || n < 1 || n > maximum)) {
    throw new Error('开奖号码不合法');
  }
  return [...value].sort((a, b) => a - b);
}

function normalizeDraws(value: unknown): WinningDraw[] {
  if (!Array.isArray(value) || !value.length) throw new Error('没有可用的开奖记录');
  const periods = new Set<string>();
  const draws = value.map(item => {
    const draw = record(item);
    const { period, date } = draw;
    if (typeof period !== 'string' || !/^\d{5}$/.test(period) ||
        Number(period.slice(2)) < 1 || Number(period.slice(2)) > 366 || periods.has(period)) {
      throw new Error('开奖期号重复或不合法');
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
        date.slice(2, 4) !== period.slice(0, 2)) {
      throw new Error('开奖日期不合法');
    }
    periods.add(period);
    return { period, date, front: balls(draw.front, 5, 35), back: balls(draw.back, 2, 12) };
  }).sort((a, b) => Number(b.period) - Number(a.period));
  if (draws.some((draw, i) => i > 0 && draw.date >= draws[i - 1].date)) {
    throw new Error('开奖日期与期号顺序不一致');
  }
  return draws;
}

export function parseOfficialHistory(payload: unknown): WinningDraw[] {
  const data = record(payload);
  if (data.success !== true || String(data.errorCode) !== '0') throw new Error('官方开奖接口返回失败');
  const list = record(data.value).list;
  if (!Array.isArray(list)) throw new Error('官方开奖列表格式错误');
  return normalizeDraws(list.map(item => {
    const draw = record(item);
    if (draw.lotteryGameNum !== '85' || typeof draw.lotteryDrawResult !== 'string') {
      throw new Error('官方数据彩种或号码格式错误');
    }
    const numbers = draw.lotteryDrawResult.trim().split(/\s+/);
    if (numbers.length !== 7 || numbers.some(n => !/^\d{1,2}$/.test(n))) throw new Error('开奖号码格式错误');
    return {
      period: draw.lotteryDrawNum,
      date: draw.lotteryDrawTime,
      front: numbers.slice(0, 5).map(Number),
      back: numbers.slice(5).map(Number),
    };
  }));
}

export function parseSnapshot(payload: unknown): DrawSnapshot {
  const data = record(payload);
  if (typeof data.fetchedAt !== 'string' || !Number.isFinite(Date.parse(data.fetchedAt))) {
    throw new Error('开奖数据更新时间不合法');
  }
  const source = data.source ?? 'china-sporttery';
  if (source !== 'china-sporttery' && source !== 'fujian-sporttery') throw new Error('开奖数据来源不受信任');
  return { fetchedAt: data.fetchedAt, source, draws: normalizeDraws(data.draws) };
}

export function selectSnapshot(current: DrawSnapshot, saved: string | null): DrawSnapshot {
  try {
    if (!saved) return current;
    return selectCompatibleSnapshot(current, parseSnapshot(JSON.parse(saved)));
  } catch {
    return current;
  }
}

// Invalid cache entries fall back to the bundle. Invalid network responses must
// throw so the caller can try the backup instead of reporting a live verification.
export function selectCompatibleSnapshot(current: DrawSnapshot, candidate: DrawSnapshot): DrawSnapshot {
  if (candidate.draws.length !== current.draws.length) throw new Error('开奖期数与当前窗口不一致');
  assertCompatibleWindow(candidate.draws, current.draws);
  return candidate.draws[0].period !== current.draws[0].period || Date.parse(candidate.fetchedAt) > Date.parse(current.fetchedAt)
    ? candidate : current;
}

export async function fetchOfficialSnapshot(signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<DrawSnapshot> {
  const response = await fetcher(OFFICIAL_HISTORY_URL, { signal, credentials: 'omit', cache: 'no-store' });
  if (!response.ok) throw new Error(`官方开奖接口暂不可用 (HTTP ${response.status})`);
  const draws = parseOfficialHistory(await response.json());
  if (draws.length !== DRAW_COUNT) throw new Error('官方返回的历史开奖期数不足');
  return { fetchedAt: new Date().toISOString(), source: 'china-sporttery', draws };
}

export function calculateDrawStats(draws: WinningDraw[]) {
  const frontFreq = Array<number>(36).fill(0);
  const backFreq = Array<number>(13).fill(0);
  const frontOverdue = Array<number>(36).fill(draws.length);
  const backOverdue = Array<number>(13).fill(draws.length);
  draws.forEach((draw, index) => {
    draw.front.forEach(number => {
      frontFreq[number]++;
      if (frontOverdue[number] === draws.length) frontOverdue[number] = index;
    });
    draw.back.forEach(number => {
      backFreq[number]++;
      if (backOverdue[number] === draws.length) backOverdue[number] = index;
    });
  });
  return {
    frontData: Array.from({ length: 35 }, (_, i) => ({ number: i + 1, freq: frontFreq[i + 1], overdue: frontOverdue[i + 1] })),
    backData: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, freq: backFreq[i + 1], overdue: backOverdue[i + 1] })),
    frontFreq,
    backFreq,
  };
}

export async function fetchPublishedSnapshot(url: string, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<DrawSnapshot> {
  const response = await fetcher(url, { signal, credentials: 'omit', cache: 'no-store' });
  if (!response.ok) throw new Error('站点开奖数据暂不可用');
  const snapshot = parseSnapshot(await response.json());
  if (snapshot.draws.length !== DRAW_COUNT) throw new Error('站点历史开奖期数不完整');
  return snapshot;
}

export type DrawStats = ReturnType<typeof calculateDrawStats>;
export type DrawLoadStatus = 'syncing' | 'live' | 'saved';

export function snapshotFreshness(snapshot: DrawSnapshot, now = Date.now()): 'fresh' | 'stale' | 'clock-error' {
  const age = now - Date.parse(snapshot.fetchedAt);
  if (age < -5 * 60000) return 'clock-error';
  return age >= 36 * 3600000 ? 'stale' : 'fresh';
}

export function assertCompatibleDraws(incoming: WinningDraw[], current: WinningDraw[]) {
  if (incoming.length !== DRAW_COUNT) throw new Error('官方历史开奖期数不足');
  assertCompatibleWindow(incoming, current);
}

function assertCompatibleWindow(incoming: WinningDraw[], current: WinningDraw[]) {
  if (Number(incoming[0].period) < Number(current[0].period)) throw new Error('官方响应早于已保存的开奖');
  for (let i = 1; i < incoming.length; i++) {
    const newer = incoming[i - 1].period;
    const older = incoming[i].period;
    const sameYear = newer.slice(0, 2) === older.slice(0, 2);
    if (sameYear ? Number(newer) - Number(older) !== 1 : Number(newer.slice(0, 2)) - Number(older.slice(0, 2)) !== 1 || newer.slice(2) !== '001') throw new Error('官方历史开奖期号不连续');
  }
  const byPeriod = new Map(incoming.map(draw => [draw.period, draw]));
  const oldest = Number(incoming.at(-1)!.period);
  for (const saved of current) {
    if (Number(saved.period) < oldest) continue;
    const draw = byPeriod.get(saved.period);
    if (!draw || draw.date !== saved.date || String(draw.front) !== String(saved.front) || String(draw.back) !== String(saved.back)) throw new Error(`第 ${saved.period} 期官方响应与已核验记录不一致`);
  }
}
