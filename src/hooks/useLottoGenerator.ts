import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calculateDrawStats, snapshotFreshness } from '../lib/draws.ts';
import type { DrawSnapshot, DrawLoadStatus } from '../lib/draws.ts';
import {
  appendGeneratedHistory, GENERATED_HISTORY_KEY, generateLottoSets, omissionCandidates,
  parseGeneratedHistory, parsePreferences, PREFERENCES_KEY,
} from '../lib/lotto.ts';
import type { LottoSet, SmartStrategy } from '../lib/lotto.ts';

function loadHistory() {
  try { return parseGeneratedHistory(localStorage.getItem(GENERATED_HISTORY_KEY)); }
  catch { return []; }
}

function loadPreferences() {
  try { return parsePreferences(localStorage.getItem(PREFERENCES_KEY)); }
  catch { return parsePreferences(null); }
}

export function useLottoGenerator(snapshot: DrawSnapshot, status: DrawLoadStatus, freshness: ReturnType<typeof snapshotFreshness>) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const { enabled: isSmartMode, strategy } = preferences;
  const filtering = isSmartMode && strategy === 'omission';
  const period = snapshot.draws[0].period;
  const candidates = useMemo(
    () => filtering ? omissionCandidates(calculateDrawStats(snapshot.draws).frontData) : [],
    [filtering, snapshot.draws],
  );
  const [expiredAtClick, setExpiredAtClick] = useState<DrawSnapshot | null>(null);
  const blocked = filtering && (status === 'syncing' || freshness !== 'fresh' || expiredAtClick === snapshot);
  useEffect(() => {
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); }
    catch { /* Restricted storage should not prevent selection. */ }
  }, [preferences]);
  const [currentSets, setCurrentSets] = useState<LottoSet[]>([]);
  const [history, setHistory] = useState(loadHistory);
  const [isGenerating, setGenerating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    try { localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(history)); }
    catch { /* Storage restrictions must not prevent number generation. */ }
  }, [history]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const generateSets = useCallback((count: number) => {
    if (timer.current !== undefined || blocked) return;
    // Recheck the exact boundary if a tab was asleep between freshness updates.
    if (filtering && snapshotFreshness(snapshot) !== 'fresh') {
      setExpiredAtClick(snapshot);
      return;
    }
    const filter = filtering ? { period, candidates } : undefined;
    const sets = generateLottoSets(count, isSmartMode, Math.random, filter);
    setCurrentSets(sets);
    setHistory(previous => appendGeneratedHistory(previous, sets));
    setGenerating(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setGenerating(false);
    }, 600);
  }, [blocked, filtering, snapshot, period, candidates, isSmartMode]);

  const toggleSmartMode = useCallback(() => setPreferences(prev => ({ ...prev, enabled: !prev.enabled })), []);
  const selectStrategy = useCallback((strategy: SmartStrategy) => setPreferences(prev => ({ ...prev, strategy })), []);
  const clearHistory = useCallback(() => {
    if (window.confirm('确定要清空所有历史生成记录吗？')) setHistory([]);
  }, []);

  return {
    isSmartMode, strategy, selectStrategy, blocked, period, candidates, currentSets,
    history, isGenerating, generateSets, toggleSmartMode, clearHistory,
  };
}

export type LottoGenerator = ReturnType<typeof useLottoGenerator>;
