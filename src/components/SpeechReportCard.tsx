import { useState } from 'react';
import { Bookmark, Check, Volume2 } from 'lucide-react';
import { type SpeechAnalysisReport, type VocabItem } from '../types';
import { speakWithGeminiOrBrowser } from '../lib/audio';

interface SpeechReportCardProps {
  report: SpeechAnalysisReport;
  accent?: string;
  voiceURI?: string;
  speechRate?: number;
  onSaveExpression: (item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => void;
  onClose?: () => void;
}

export function SpeechReportCard({
  report,
  accent = 'British English',
  voiceURI,
  speechRate = 1.0,
  onSaveExpression,
  onClose,
}: SpeechReportCardProps) {
  const [savedSet, setSavedSet] = useState<Set<string>>(new Set());
  const [practiceInputs, setPracticeInputs] = useState<Record<number, string>>({});
  const [practiceResults, setPracticeResults] = useState<Record<number, boolean>>({});

  const metricRows: Array<{ label: string; score: number | null; color: string; note?: string }> = [
    { label: 'Fluency', score: report.scores.fluency, color: 'bg-[#8067F8]' },
    {
      label: 'Pronunciation',
      score: report.pronunciationAvailable ? report.scores.pronunciation : null,
      color: 'bg-[#4567F5]',
      note: report.pronunciationAvailable ? undefined : 'Local playback only',
    },
    { label: 'Grammar', score: report.scores.grammar, color: 'bg-[#FF8A75]' },
    { label: 'Vocabulary', score: report.scores.vocabulary, color: 'bg-[#82C91E]' },
    { label: 'Coherence', score: report.scores.coherence, color: 'bg-[#4567F5]' },
  ];

  const handleSave = (expr: { expression: string; meaningEs: string; example: string }) => {
    onSaveExpression({
      expression: expr.expression,
      meaningEs: expr.meaningEs,
      explanationEn: 'Saved from your personal speaking feedback.',
      example: expr.example,
      contextNote: `Recommended after: ${report.prompt.slice(0, 60)}`,
      category: 'Collocations',
      level: report.estimatedLevel.includes('C2') ? 'C2' : 'C1',
      register: 'neutral',
      productionPrompt: `Use "${expr.expression}" naturally in a sentence about your work or daily life.`,
    });
    setSavedSet((prev) => new Set(prev).add(expr.expression));
  };

  const checkPractice = (idx: number, expected: string) => {
    const val = (practiceInputs[idx] || '').toLowerCase().replace(/[’']/g, "'").trim();
    const exp = expected.toLowerCase().replace(/[’']/g, "'").trim();
    setPracticeResults((prev) => ({ ...prev, [idx]: val.includes(exp) }));
  };

  return (
    <div className="rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/10 shadow-card overflow-hidden animate-fade-up">
      <div className="bg-gradient-to-r from-[#151B35] via-[#242052] to-[#3B2E7A] text-white p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#C7F36B]">
            Your speaking report · {report.evaluationSource === 'local-model' ? 'Local model' : 'Local rule-based engine (€0)'}
          </p>
          <div className="mt-1.5 flex items-baseline gap-3">
            <h3 className="font-display text-3xl font-bold tabular-nums">{report.estimatedLevel}</h3>
            <span className="font-mono text-sm text-[#C7F36B] font-bold tabular-nums">
              {report.overallScore}/100
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-300 tabular-nums">
            {report.wordCount} words
            {report.wordsPerMinute ? ` · ${report.wordsPerMinute} wpm` : ''}
            {report.durationSeconds ? ` · ${report.durationSeconds}s` : ''}
            {report.pronunciationAvailable ? ' · Audio analysed' : ' · Orientative transcript review'}
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
          >
            Close
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {metricRows.map((m) => (
            <div key={m.label} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#151B35] dark:text-white">{m.label}</span>
                {m.score !== null ? (
                  <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">{m.score}</span>
                ) : (
                  <span className="text-[10px] text-slate-400">{m.note}</span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                {m.score !== null && (
                  <div className={`h-full rounded-full ${m.color} transition-all duration-700`} style={{ width: `${m.score}%` }} />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Honest limitations notice */}
        <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#EBF0FF] dark:bg-[#172554] rounded-2xl px-4 py-3 leading-relaxed">
          {report.limitationsNote ||
            'Evaluated locally on your device (€0). Rule-based checks catch common grammar, preposition, collocation, and Spanish-interference habits; pronunciation is kept honestly unscored.'}
          {report.pronunciationNotes ? ` ${report.pronunciationNotes}` : ''}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#F0FBD4]/60 dark:bg-[#233217] p-4">
            <h4 className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B] mb-1">What you did well</h4>
            <p className="text-sm text-[#151B35] dark:text-slate-100 leading-relaxed">{report.whatYouDidWell}</p>
          </div>
          <div className="rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] p-4">
            <h4 className="text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF] mb-1">Main focus for tomorrow</h4>
            <p className="text-sm font-semibold text-[#151B35] dark:text-white leading-relaxed">
              {report.mainFocusForTomorrow}
            </p>
          </div>
        </div>

        {report.fillerWordsDetected && report.fillerWordsDetected.length > 0 && (
          <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-[#151B35] dark:text-white">Fillers noticed:</strong>{' '}
            {report.fillerWordsDetected.join(', ')} — try replacing hesitation sounds with a calm 1-second pause.
          </div>
        )}

        {report.mainMistakes.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Detailed corrections & upgrades ({report.mainMistakes.length})
            </h4>
            <div className="space-y-3">
              {report.mainMistakes.map((m, idx) => {
                const isActualError = m.isMistake !== false;
                const practiceDone = practiceResults[idx];
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl p-4 space-y-2.5 border ${
                      isActualError
                        ? 'bg-[#FFF1EE]/65 dark:bg-[#3A1F24]/55 border-[#FF8A75]/35'
                        : 'bg-[#EFEDFF]/65 dark:bg-[#231F4D]/65 border-[#8067F8]/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-lg ${
                          isActualError
                            ? 'bg-[#FF8A75]/25 text-[#B73E2B] dark:text-[#FFAD9F]'
                            : 'bg-[#8067F8]/20 text-[#5A3FE0] dark:text-[#C5B9FF]'
                        }`}
                      >
                        {isActualError ? 'Actual mistake' : 'Stylistic upgrade'} · {m.category}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">What you said</p>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300 line-through">“{m.whatYouSaid}”</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[#3B6200] dark:text-[#C7F36B]">Corrected version</p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <p className="text-sm font-bold text-[#151B35] dark:text-white">“{m.better}”</p>
                          <button
                            onClick={() => speakWithGeminiOrBrowser(m.better, { accent, voiceURI, rate: speechRate })}
                            className="p-1 text-[#4567F5] cursor-pointer"
                            aria-label="Listen to corrected phrase"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Why it is wrong / note</p>
                      <p className="mt-0.5 text-slate-700 dark:text-slate-200 leading-relaxed">{m.explanation}</p>
                    </div>

                    {m.moreNatural && (
                      <div className="text-xs">
                        <p className="text-[10px] font-bold uppercase text-[#6A4DF2] dark:text-[#C5B9FF]">More natural alternative</p>
                        <p className="mt-0.5 font-semibold text-[#151B35] dark:text-white">{m.moreNatural}</p>
                      </div>
                    )}

                    {m.example && (
                      <div className="text-xs flex items-start justify-between gap-2 rounded-xl bg-white/70 dark:bg-[#0F152B] px-3 py-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">Example</p>
                          <p className="mt-0.5 text-[#151B35] dark:text-slate-100">“{m.example}”</p>
                        </div>
                        <button
                          onClick={() => speakWithGeminiOrBrowser(m.example!, { accent, voiceURI, rate: speechRate })}
                          className="p-1 text-[#4567F5] cursor-pointer shrink-0"
                          aria-label="Listen to example"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {m.practiceExercise && (
                      <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-2 text-xs">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Practice exercise</p>
                        <p className="font-semibold text-[#151B35] dark:text-white">{m.practiceExercise.prompt}</p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={practiceInputs[idx] || ''}
                            onChange={(e) => setPracticeInputs((prev) => ({ ...prev, [idx]: e.target.value }))}
                            placeholder={m.practiceExercise.hint || 'Type the corrected phrase…'}
                            className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F152B] text-xs text-[#151B35] dark:text-white"
                          />
                          <button
                            onClick={() => checkPractice(idx, m.practiceExercise!.expected)}
                            className="min-h-[38px] px-4 rounded-xl bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35] text-xs font-bold cursor-pointer"
                          >
                            Check
                          </button>
                        </div>
                        {practiceDone !== undefined && (
                          <p
                            className={`font-bold ${
                              practiceDone ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#C94834] dark:text-[#FF9E8D]'
                            }`}
                          >
                            {practiceDone
                              ? 'Correct! Locked into memory.'
                              : `Almost — target phrasing: "${m.practiceExercise.expected}".`}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {report.soundMoreNatural.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">Sound more natural (style upgrades)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {report.soundMoreNatural.map((n, idx) => (
                <div key={idx} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
                  <p className="text-xs text-slate-500">Instead of: {n.insteadOf}</p>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#151B35] dark:text-white">{n.tryThis}</p>
                    <button
                      onClick={() => speakWithGeminiOrBrowser(n.tryThis, { accent, voiceURI, rate: speechRate })}
                      className="p-1 text-[#8067F8] cursor-pointer shrink-0"
                      aria-label="Listen to natural upgrade"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{n.registerNote}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {report.newExpressions.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">Expressions to save</h4>
            <div className="divide-y divide-slate-100 dark:divide-white/8">
              {report.newExpressions.map((expr) => {
                const isSaved = savedSet.has(expr.expression);
                return (
                  <div key={expr.expression} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[#151B35] dark:text-white">
                        {expr.expression}{' '}
                        <span className="font-normal text-slate-500">· {expr.meaningEs}</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">“{expr.example}”</p>
                    </div>
                    <button
                      onClick={() => handleSave(expr)}
                      disabled={isSaved}
                      className="shrink-0 min-h-[36px] px-3.5 rounded-xl bg-[#F0FBD4] dark:bg-[#233217] text-[#2E4F00] dark:text-[#C7F36B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      {isSaved ? 'Saved' : 'Save'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
