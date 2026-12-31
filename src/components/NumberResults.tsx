/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from 'motion/react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { strategyNames } from '../lib/lotto.ts';
import type { LottoSet } from '../lib/lotto.ts';

interface Props {
  blocked: boolean;
  allowTen: boolean;
  currentSets: LottoSet[];
  isGenerating: boolean;
  copiedId: string | null;
  onGenerate: (count: number) => void;
  onCopy: (set: LottoSet) => void;
  onCopyAll: () => void;
}
export default function NumberResults({ blocked, allowTen, currentSets, isGenerating, copiedId, onGenerate, onCopy, onCopyAll }: Props) {
  const batch = currentSets[0];
  const rowDelay = currentSets.length === 10 ? 0.035 : 0.1;
  return (
    <div className="bg-white rounded-[2.5rem] shadow-sm border border-gray-100 px-3 py-6 min-[410px]:px-6 sm:py-10 md:px-10 text-center relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500 to-red-500"></div>

      {batch?.strategy && (
        <div className="mb-5 text-xs leading-5 text-gray-500">
          <span className="font-semibold text-gray-700">本批 · {strategyNames[batch.strategy]}</span>
          {currentSets.length === 10 && batch.strategy === 'balanced' && (
            <p>十组联合编排，任意两组按区合计最多重复一个号码。</p>
          )}
          {batch.sourcePeriod && <span> · 截至 {batch.sourcePeriod} 期</span>}
          {batch.excludedFront && (
            <p>{batch.excludedFront.length ? `本批排除 ${batch.excludedFront.map(n => String(n).padStart(2, '0')).join(' ')}` : '本批未排除号码'}</p>
          )}
        </div>
      )}

      <div className="space-y-4 sm:space-y-6 mb-7 sm:mb-9">
        <AnimatePresence mode="popLayout">
          {currentSets.length > 0 ? (
            currentSets.map((set, setIdx) => (
              <motion.div
                key={set.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: setIdx * rowDelay }}
              >
                <div className="flex flex-wrap justify-center gap-1 min-[375px]:gap-1.5 sm:gap-4">
                  <div className="flex gap-1 min-[375px]:gap-1.5 sm:gap-3">
                    {set.front.map((num, i) => (
                      <motion.div
                        key={`front-${set.id}-${i}`}
                        initial={{ scale: 0, rotate: -180 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ delay: (setIdx * rowDelay) + (i * 0.05), type: 'spring', stiffness: 260, damping: 20 }}
                        className="size-8 min-[375px]:size-9 sm:size-14 rounded-full bg-blue-50 border-2 border-blue-200 flex items-center justify-center text-sm sm:text-xl font-bold text-blue-700 shadow-sm"
                      >
                        {num < 10 ? `0${num}` : num}
                      </motion.div>
                    ))}
                  </div>
                  <div className="w-px h-8 min-[375px]:h-9 sm:h-14 bg-gray-100 mx-0.5 sm:mx-1"></div>
                  <div className="flex gap-1 min-[375px]:gap-1.5 sm:gap-3">
                    {set.back.map((num, i) => (
                      <motion.div
                        key={`back-${set.id}-${i}`}
                        initial={{ scale: 0, rotate: 180 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ delay: (setIdx * rowDelay) + (i + 5) * 0.05, type: 'spring', stiffness: 260, damping: 20 }}
                        className="size-8 min-[375px]:size-9 sm:size-14 rounded-full bg-red-50 border-2 border-red-200 flex items-center justify-center text-sm sm:text-xl font-bold text-red-700 shadow-sm"
                      >
                        {num < 10 ? `0${num}` : num}
                      </motion.div>
                    ))}
                  </div>

                  <button
                    onClick={() => onCopy(set)}
                    className="p-2 text-gray-300 hover:text-blue-500 transition-colors hidden sm:flex items-center"
                    title="复制此组"
                  >
                    {copiedId === set.id ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="py-12 text-gray-400 italic text-sm sm:text-base">点击下方按钮开始生成幸运号码</div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-3">
        <div className="flex w-full sm:w-auto gap-2 sm:gap-3">
          <button
            onClick={() => onGenerate(5)}
            disabled={isGenerating || blocked}
            className="flex-1 sm:flex-none whitespace-nowrap px-3 py-4 sm:px-6 bg-blue-600 text-white rounded-2xl font-bold text-sm sm:text-base shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-70 disabled:pointer-events-none flex items-center justify-center"
          >
            <Sparkles className="w-4 h-4 mr-2" />
            生成五组
          </button>
          {allowTen && (
            <button
              onClick={() => onGenerate(10)}
              disabled={isGenerating || blocked}
              className="flex-1 sm:flex-none whitespace-nowrap px-3 py-4 sm:px-6 bg-blue-50 text-blue-700 rounded-2xl font-bold text-sm sm:text-base hover:bg-blue-100 transition-all active:scale-95 disabled:opacity-70 disabled:pointer-events-none"
            >
              生成十组
            </button>
          )}
        </div>

        {currentSets.length > 0 && (
          <button
            onClick={onCopyAll}
            className="w-full sm:w-auto px-6 py-4 bg-white border border-gray-200 text-gray-700 rounded-2xl font-semibold text-sm sm:text-base hover:bg-gray-50 transition-colors flex items-center justify-center"
          >
            {copiedId === 'all' ? (
              <><Check className="w-4 h-4 mr-2 text-green-500" />全部复制</>
            ) : (
              <><Copy className="w-4 h-4 mr-2" />全部复制</>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
