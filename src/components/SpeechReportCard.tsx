import { useState } from 'react';
import { Bookmark, Check, Volume2 } from 'lucide-react';
import { type SpeechAnalysisReport, type VocabItem } from '../types';
import { speakWithGeminiOrBrowser } from '../lib/audio';

interface SpeechReportCardProps {
  report: SpeechAnalysisReport;
  accent?: string;
  onSaveExpression: (item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => void;
  onClose?: () => void;
}

export function SpeechReportCard({ report, accent = 'British English', onSaveExpression, onClose }: SpeechReportCardProps) {
  const [savedSet, setSavedSet] = useState<Set<string>>(new Set());

  const metricRows: Array<{ label: string; score: number | null; color: string; note?: string }> = [
    { label: 'Fluency', score: report.scores.fluency, color: 'bg-[#8067F8]' },
    {
      label: 'Pronunciation',
      score: report.pronunciationAvailable ? report.scores.pronunciation : null,
      color: 'bg-[#4567F5]',
      note: report.pronunciationAvailable ? undefined : 'Audio required',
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

  return (
    <div className="rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/10 shadow-card overflow-hidden animate-fade-up">
      <div className="bg-gradient-to-r from-[#151B35] via-[#242052] to-[#3B2E7A] text-white p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#C7F36B]">
            Your speaking performance · Orientative estimate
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
            {report.pronunciationAvailable ? ' · Audio analysed' : ' · Transcript only'}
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
                  <span className="text-[11px] text-slate-400">{m.note}</span>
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

        {!report.pronunciationAvailable ? (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#EBF0FF] dark:bg-[#172554] rounded-2xl px-4 py-3">
            Pronunciation and intonation were left unscored because this submission was text-only. Record with your microphone for real audio-based phonetic coaching.
          </p>
        ) : (
          report.pronunciationNotes && (
            <div className="rounded-2xl bg-[#EBF0FF] dark:bg-[#172554] px-4 py-3 space-y-1">
              <p className="text-xs font-bold text-[#2E4FD4] dark:text-[#9CB3FF]">Audio pronunciation notes</p>
              <p className="text-xs sm:text-sm text-[#151B35] dark:text-slate-100 leading-relaxed">{report.pronunciationNotes}</p>
            </div>
          )
        )}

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

        {report.mainMistakes.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">Main mistakes & upgrades</h4>
            <div className="space-y-2.5">
              {report.mainMistakes.map((m, idx) => (
                <div key={idx} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
                  <p className="text-[11px] font-bold text-[#E15A44] dark:text-[#FF8A75]">{m.category}</p>
                  <p className="text-xs text-slate-500 line-through">“{m.whatYouSaid}”</p>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#151B35] dark:text-white">“{m.better}”</p>
                    <button
                      onClick={() => speakWithGeminiOrBrowser(m.better, { accent })}
                      className="p-1 text-[#4567F5] cursor-pointer"
                      aria-label="Listen to improved sentence"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{m.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {report.soundMoreNatural.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">Sound more natural</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {report.soundMoreNatural.map((n, idx) => (
                <div key={idx} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
                  <p className="text-xs text-slate-500">Instead of: “{n.insteadOf}”</p>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#151B35] dark:text-white">“{n.tryThis}”</p>
                    <button
                      onClick={() => speakWithGeminiOrBrowser(n.tryThis, { accent })}
                      className="p-1 text-[#8067F8] cursor-pointer shrink-0"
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
