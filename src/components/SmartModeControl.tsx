/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useId, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ChevronDown, HelpCircle, Settings2, X, Zap } from 'lucide-react';

import { MAX_EXCLUSIONS, strategyNames } from '../lib/lotto.ts';
import type { LottoGenerator } from '../hooks/useLottoGenerator.ts';
import type { DrawLoadStatus } from '../lib/draws.ts';

interface Props {
  generator: Pick<LottoGenerator, 'isSmartMode' | 'toggleSmartMode' | 'strategy' | 'selectStrategy' | 'blocked' | 'period' | 'candidates'>;
  drawStatus: DrawLoadStatus;
  onRefresh: () => void;
}

export default function SmartModeControl({ generator, drawStatus, onRefresh }: Props) {
  const { isSmartMode, toggleSmartMode, strategy, selectStrategy, blocked, period, candidates } = generator;
  const capped = candidates.length > MAX_EXCLUSIONS;
  const groupName = useId();
  const [showRules, setShowRules] = useState(false);
  const rulesId = useId();
  return (
    <div className="relative bg-white p-4 sm:p-5 rounded-3xl border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 flex-1 items-center pr-3">
          <div className={`shrink-0 p-2.5 rounded-xl mr-3 sm:mr-4 transition-colors ${isSmartMode ? 'bg-blue-50 text-blue-600' : 'bg-gray-50 text-gray-400'}`}>
            <Zap className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-sm sm:text-base">量化增强模式</h3>
              <button
                aria-label="查看量化生成规则"
                aria-expanded={showRules}
                aria-controls={rulesId}
                onClick={() => setShowRules(!showRules)}
                className="text-gray-400 hover:text-blue-500 transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              {!isSmartMode ? '普通随机 · 每组独立生成' : strategy === 'balanced'
                ? '五组不重号，十组联合编排'
                : '每次生成五组，十组请选均衡分散'}
            </p>
          </div>
        </div>
        <button
          role="switch" aria-checked={isSmartMode} aria-label="量化增强模式"
          onClick={toggleSmartMode}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-blue-600 ${isSmartMode ? 'bg-blue-600' : 'bg-gray-200'}`}
        >
          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isSmartMode ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>

      {isSmartMode && (
        <fieldset className="mt-4 min-w-0">
          <legend className="sr-only">生成策略</legend>
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-gray-100 p-1">
            {(['balanced', 'omission'] as const).map(option => (
              <label key={option} className="cursor-pointer">
                <input type="radio" className="peer sr-only" name={groupName} value={option}
                  checked={strategy === option} onChange={() => selectStrategy(option)} />
                <span className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-gray-500 transition-colors hover:text-gray-800 peer-checked:bg-white peer-checked:text-blue-700 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500">
                  {strategy === option && <Check aria-hidden="true" className="size-4" />}
                  {strategyNames[option]}
                </span>
              </label>
            ))}
          </div>
          {strategy === 'omission' && (
            <div className="mt-3 px-1 text-xs leading-5 text-gray-600">
              <p>过滤连续遗漏 10–19 期的前区号码，后区不变。</p>
              {blocked ? (
                <div role="status" className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                  {drawStatus === 'syncing' ? '正在核验开奖，请稍候。' : (
                    <>
                      <span>开奖数据已过期或时间异常，已暂停遗漏过滤。</span>
                      <button className="min-h-9 shrink-0 font-semibold text-blue-700" onClick={onRefresh}>重新核验</button>
                    </>
                  )}
                </div>
              ) : candidates.length ? (
                <details key={period} className="group mt-1">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-1 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-1 font-semibold text-blue-700">
                      {capped ? `符合 ${candidates.length} 个，随机排除 ${MAX_EXCLUSIONS} 个` : `本期排除 ${candidates.length} 个号码`}
                      <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
                    </span>
                    <span className="text-gray-500">截至 {period} 期</span>
                  </summary>
                  <div className="flex flex-wrap gap-2 pb-1 pt-1">
                    {candidates.map(n => <span key={n} className="flex size-8 items-center justify-center rounded-full bg-blue-50 font-bold text-blue-700">{String(n).padStart(2, '0')}</span>)}
                  </div>
                  {capped && <p className="mt-1">以上为候选号码，生成后可查看本批实际排除号码。</p>}
                </details>
              ) : <p className="mt-1">截至 {period} 期，没有符合条件的号码，本期不排除。</p>}
            </div>
          )}
        </fieldset>
      )}

      {/* Quantitative Rules Popover */}
      <AnimatePresence>
        {showRules && (
          <motion.div
            id={rulesId}
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute left-0 right-0 top-full mt-2 z-50 max-h-[70vh] overflow-y-auto bg-[#1A1A1A] text-white p-5 rounded-2xl shadow-2xl border border-white/10"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center text-blue-400">
                <Settings2 className="w-4 h-4 mr-2" />
                <span className="text-xs font-bold uppercase tracking-wider">生成规则</span>
              </div>
              <button aria-label="关闭生成规则" onClick={() => setShowRules(false)} className="text-gray-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs leading-relaxed text-gray-300">
              <p>开启量化后，生成五组时前区和后区各自不重号。不同批次之间允许重复。</p>
              <p><strong className="text-white">均衡分散</strong>从全部号码中随机抽取。一次生成十组时，联合编排前区 35 个和后区 12 个号码，任意两组按区合计最多重复一个号码。分两次生成五组时，两批互相独立。</p>
              <p><strong className="text-white">遗漏过滤</strong>每次生成五组。参考最近 50 期，排除连续遗漏 10–19 期的前区号码。超过 10 个时，每批随机排除其中 10 个。后区不受影响。</p>
              <p>关闭量化后，各组独立随机生成。</p>
              <p className="text-gray-400">过滤可能排除开奖号码，尚无证据表明能提高中奖率。</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
