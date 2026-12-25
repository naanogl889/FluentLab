import { useState } from 'react';
import { ArrowRight, Check, Volume2, X } from 'lucide-react';
import { type CEFRLevel, type DiagnosticResult } from '../types';
import { DIAGNOSTIC_QUESTIONS } from '../data/plan';
import { speakWithGeminiOrBrowser, stopAllAudio } from '../lib/audio';
import { ProgressRing } from './ProgressRing';

interface DiagnosticModalProps {
  onClose: () => void;
  onComplete: (result: DiagnosticResult) => void;
}

export function DiagnosticModal({ onClose, onComplete }: DiagnosticModalProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<DiagnosticResult | null>(null);

  const q = DIAGNOSTIC_QUESTIONS[index];
  const isLast = index === DIAGNOSTIC_QUESTIONS.length - 1;
  const pct = Math.round(((index + 1) / DIAGNOSTIC_QUESTIONS.length) * 100);

  const computeAndFinish = (allAnswers: Record<string, number>) => {
    const scoreFor = (section: string) => {
      const qs = DIAGNOSTIC_QUESTIONS.filter((item) => item.section === section);
      const earned = qs.reduce((acc, item) => acc + (allAnswers[item.id] === item.correctIndex ? item.weight : 0), 0);
      const total = qs.reduce((acc, item) => acc + item.weight, 0);
      return Math.round(62 + (total > 0 ? (earned / total) * 28 : 14));
    };

    const listeningScore = scoreFor('Listening');
    const vocabScore = Math.round((scoreFor('Vocabulary') + scoreFor('Natural Expressions')) / 2);
    const grammarScore = scoreFor('Grammar');
    const speakingScore = Math.max(62, Math.min(88, Math.round((vocabScore + listeningScore) / 2) - 4));
    const avg = (listeningScore + vocabScore + grammarScore + speakingScore) / 4;
    const overallLevel: CEFRLevel = avg >= 86 ? 'C1+' : avg >= 80 ? 'C1' : avg >= 72 ? 'B2+' : 'B2';

    const weakestPairs = [
      { k: 'Spontaneous Speaking', v: speakingScore },
      { k: 'Real-Speed Listening', v: listeningScore },
      { k: 'Natural Vocabulary', v: vocabScore },
      { k: 'Advanced Grammar', v: grammarScore },
    ].sort((a, b) => a.v - b.v);

    setResult({
      completedAt: new Date().toISOString(),
      overallLevel,
      speakingScore,
      listeningScore,
      vocabularyScore: vocabScore,
      grammarScore,
      weaknesses: weakestPairs.slice(0, 2).map((w) => w.k),
      recommendedFocus: `Diagnostic complete (${overallLevel}). Prioritise ${weakestPairs[0].k.toLowerCase()} and ${weakestPairs[1].k.toLowerCase()} next.`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#151B35]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-[24px] sm:rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200 dark:border-white/10 overflow-hidden shadow-2xl animate-fade-up">
        <div className="px-5 sm:px-6 py-4 bg-[#151B35] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex-1 space-y-1.5">
            <p className="text-xs font-bold text-[#C7F36B] tabular-nums">
              {result ? 'Your calibrated baseline' : `Level check · ${index + 1} of ${DIAGNOSTIC_QUESTIONS.length}`}
            </p>
            {!result && (
              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-[#C7F36B] transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
          <button
            onClick={() => {
              stopAllAudio();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-7 space-y-5 overflow-y-auto">
          {!result ? (
            <>
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#8067F8] dark:text-[#B5A4FF]">{q.section}</span>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#151B35] dark:text-white leading-snug">
                  {q.prompt}
                </h2>
              </div>

              {q.audioText && (
                <button
                  onClick={() => speakWithGeminiOrBrowser(q.audioText!, { accent: 'British English' })}
                  className="min-h-[44px] px-5 rounded-2xl bg-[#4567F5] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
                >
                  <Volume2 className="w-4 h-4" /> Play audio clip
                </button>
              )}

              <div className="space-y-2.5">
                {q.options.map((opt, idx) => (
                  <button
                    key={idx}
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                    className={`w-full text-left px-4 py-3.5 rounded-2xl border text-sm transition-colors cursor-pointer ${
                      answers[q.id] === idx
                        ? 'border-[#8067F8] bg-[#EFEDFF] dark:bg-[#231F4D] text-[#151B35] dark:text-white font-semibold'
                        : 'border-slate-200 dark:border-white/10 hover:bg-[#F7F8FC] dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => {
                    stopAllAudio();
                    if (isLast) computeAndFinish(answers);
                    else setIndex((i) => i + 1);
                  }}
                  disabled={answers[q.id] === undefined}
                  className="min-h-[46px] px-6 rounded-2xl bg-gradient-to-r from-[#4567F5] to-[#8067F8] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer btn-press"
                >
                  {isLast ? 'See my level' : 'Next'} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-6 animate-xp-pop">
              <div className="flex items-center gap-4 sm:gap-5">
                <ProgressRing
                  value={Math.round((result.speakingScore + result.listeningScore + result.vocabularyScore + result.grammarScore) / 4)}
                  size={74}
                  stroke={6}
                  tone="violet"
                  label={`${Math.round((result.speakingScore + result.listeningScore + result.vocabularyScore + result.grammarScore) / 4)}`}
                  sublabel="avg"
                />
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Estimated level (orientative)</p>
                  <h2 className="font-display text-3xl font-bold text-[#151B35] dark:text-white">{result.overallLevel}</h2>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
                <div className="p-3.5 rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D]">
                  <p className="text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF]">Speaking (est.)</p>
                  <p className="font-display text-xl font-bold text-[#151B35] dark:text-white">{result.speakingScore}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#EBF0FF] dark:bg-[#172554]">
                  <p className="text-xs font-bold text-[#2E4FD4] dark:text-[#9CB3FF]">Listening</p>
                  <p className="font-display text-xl font-bold text-[#151B35] dark:text-white">{result.listeningScore}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F0FBD4] dark:bg-[#233217]">
                  <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">Vocabulary</p>
                  <p className="font-display text-xl font-bold text-[#151B35] dark:text-white">{result.vocabularyScore}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24]">
                  <p className="text-xs font-bold text-[#D94D38] dark:text-[#FF9E8D]">Grammar</p>
                  <p className="font-display text-xl font-bold text-[#151B35] dark:text-white">{result.grammarScore}</p>
                </div>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300">{result.recommendedFocus}</p>

              <button
                onClick={() => {
                  onComplete(result);
                  onClose();
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#C7F36B] text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer btn-press"
              >
                <Check className="w-4 h-4" /> Apply to my learning path
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
