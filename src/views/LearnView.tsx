import { useState } from 'react';
import { Reveal, Watermark } from '../components/design';
import {
  BookOpen,
  Check,
  GraduationCap,
  Layers,
  Loader2,
  MessageSquareQuote,
  RotateCw,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import { type GrammarLesson, type UserState, type VocabCategory, type VocabItem } from '../types';
import { GRAMMAR_LESSONS } from '../data/learn';
import { getClozeSentence, getDueVocab, getSmartReviewQueue, type ReviewQuality } from '../lib/sm2';
import { getCategoryMasteryPct } from '../lib/coach';
import { evaluateProducedSentence } from '../lib/api';
import { speakWithGeminiOrBrowser } from '../lib/audio';
import { ProgressRing } from '../components/ProgressRing';

interface LearnViewProps {
  state: UserState;
  onReviewVocab: (id: string, quality: ReviewQuality) => void;
  onCompleteGrammar: (id: string, title: string, correct: boolean) => void;
}

export function LearnView({ state, onReviewVocab, onCompleteGrammar }: LearnViewProps) {
  const [section, setSection] = useState<'vocab' | 'grammar'>('vocab');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VocabCategory>('All');
  const [cardFlipped, setCardFlipped] = useState(false);
  const [recallMode, setRecallMode] = useState(true);
  const [recallInput, setRecallInput] = useState('');
  const [recallChecked, setRecallChecked] = useState<'exact' | 'close' | 'miss' | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [userSentence, setUserSentence] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<{
    isCorrect: boolean;
    score: number;
    feedback: string;
    naturalUpgrade: string;
  } | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [selectedGrammarId, setSelectedGrammarId] = useState(GRAMMAR_LESSONS[0].id);
  const [grammarAnswer, setGrammarAnswer] = useState<number | null>(null);
  const [grammarSentence, setGrammarSentence] = useState('');
  const [grammarEval, setGrammarEval] = useState<{
    isCorrect: boolean;
    score: number;
    feedback: string;
    naturalUpgrade: string;
  } | null>(null);

  const dueItems = getDueVocab(state.vocab);
  const mistakePatterns = state.recurringMistakes.map((m) => m.pattern);
  const smartQueue = getSmartReviewQueue(state.vocab, mistakePatterns);
  const masteredCount = state.vocab.filter((v) => v.mastered).length;
  const vocabPct = Math.round((masteredCount / Math.max(1, state.vocab.length)) * 100);
  const grammarPct = Math.round((state.completedGrammarIds.length / GRAMMAR_LESSONS.length) * 100);

  const activePool =
    categoryFilter === 'All'
      ? smartQueue
      : smartQueue.filter((v) => v.category === categoryFilter);
  const currentCard: VocabItem | undefined = activePool[0];
  const activeGrammar: GrammarLesson =
    GRAMMAR_LESSONS.find((g) => g.id === selectedGrammarId) || GRAMMAR_LESSONS[0];

  const isStruggled = currentCard ? currentCard.easeFactor < 2.4 && !currentCard.mastered : false;
  const isOverdue = currentCard ? new Date(currentCard.dueDate).getTime() <= Date.now() : false;
  const clozePrompt = currentCard ? getClozeSentence(currentCard.example, currentCard.expression) : '';

  const normalizePhrase = (s: string) =>
    s
      .toLowerCase()
      .replace(/^to\s+/, '')
      .replace(/\b(something|someone)\b/g, '')
      .replace(/[’']/g, "'")
      .replace(/[^a-z0-9'\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const handleCheckRecall = () => {
    if (!currentCard || !recallInput.trim()) return;
    const guess = normalizePhrase(recallInput);
    const target = normalizePhrase(currentCard.expression);
    if (guess === target || target.includes(guess) && guess.length >= Math.max(4, target.length - 4)) {
      setRecallChecked('exact');
      setCardFlipped(true);
    } else {
      const targetWords = target.split(' ').filter((w) => w.length >= 3);
      const matched = targetWords.filter((w) => guess.includes(w));
      setRecallChecked(matched.length >= Math.max(1, Math.ceil(targetWords.length * 0.5)) ? 'close' : 'miss');
      setCardFlipped(true);
    }
  };

  const categories: Array<'All' | VocabCategory> = [
    'All',
    'Collocations',
    'Phrasal Verbs',
    'Idioms',
    'Discourse Markers',
    'Linking Expressions',
    'Business English',
    'Academic English',
    'Natural Responses',
  ];

  const countByCat = (cat: VocabCategory) => state.vocab.filter((v) => v.category === cat).length;

  // Modular Learning Path Quick Cards (strictly real stored mastery percentages)
  const modules = [
    {
      title: 'Vocabulary Lab',
      meta: `${dueItems.length} due · ${state.vocab.length} saved`,
      pct: vocabPct,
      icon: BookOpen,
      active: section === 'vocab' && categoryFilter === 'All',
      bg: 'bg-[#F0FBD4] dark:bg-[#233217]',
      iconColor: 'text-[#3B6200] dark:text-[#C7F36B]',
      tone: 'lime' as const,
      onClick: () => {
        setSection('vocab');
        setCategoryFilter('All');
      },
    },
    {
      title: 'Natural Expressions',
      meta: `${countByCat('Idioms')} idioms · B2+ → C1`,
      pct: getCategoryMasteryPct(state, 'Idioms'),
      icon: Sparkles,
      active: section === 'vocab' && categoryFilter === 'Idioms',
      bg: 'bg-[#EFEDFF] dark:bg-[#231F4D]',
      iconColor: 'text-[#6A4DF2] dark:text-[#B5A4FF]',
      tone: 'violet' as const,
      onClick: () => {
        setSection('vocab');
        setCategoryFilter('Idioms');
      },
    },
    {
      title: 'Phrasal Verbs',
      meta: `${countByCat('Phrasal Verbs')} verbs · C1`,
      pct: getCategoryMasteryPct(state, 'Phrasal Verbs'),
      icon: MessageSquareQuote,
      active: section === 'vocab' && categoryFilter === 'Phrasal Verbs',
      bg: 'bg-[#EBF0FF] dark:bg-[#172554]',
      iconColor: 'text-[#4567F5] dark:text-[#86A0FF]',
      tone: 'blue' as const,
      onClick: () => {
        setSection('vocab');
        setCategoryFilter('Phrasal Verbs');
      },
    },
    {
      title: 'Advanced Grammar',
      meta: `${state.completedGrammarIds.length}/${GRAMMAR_LESSONS.length} done · C1–C2`,
      pct: grammarPct,
      icon: GraduationCap,
      active: section === 'grammar',
      bg: 'bg-[#FFF1EE] dark:bg-[#3A1F24]',
      iconColor: 'text-[#D94D38] dark:text-[#FF8A75]',
      tone: 'coral' as const,
      onClick: () => setSection('grammar'),
    },
    {
      title: 'Collocations',
      meta: `${countByCat('Collocations')} pairs · C1`,
      pct: getCategoryMasteryPct(state, 'Collocations'),
      icon: Layers,
      active: section === 'vocab' && categoryFilter === 'Collocations',
      bg: 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8',
      iconColor: 'text-[#4567F5] dark:text-[#86A0FF]',
      tone: 'blue' as const,
      onClick: () => {
        setSection('vocab');
        setCategoryFilter('Collocations');
      },
    },
    {
      title: 'Discourse & Stress',
      meta: `${countByCat('Discourse Markers')} markers · C1`,
      pct: getCategoryMasteryPct(state, 'Discourse Markers'),
      icon: Waves,
      active: section === 'vocab' && categoryFilter === 'Discourse Markers',
      bg: 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8',
      iconColor: 'text-[#8067F8] dark:text-[#B5A4FF]',
      tone: 'violet' as const,
      onClick: () => {
        setSection('vocab');
        setCategoryFilter('Discourse Markers');
      },
    },
  ];

  const handleEvaluateVocab = async () => {
    if (!currentCard || !userSentence.trim()) return;
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const res = await evaluateProducedSentence({
        target: currentCard.expression,
        userSentence,
        context: currentCard.productionPrompt,
      });
      setEvalResult(res);
    } catch (e) {
      setEvalError((e as Error).message);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleGrade = (quality: ReviewQuality) => {
    if (!currentCard) return;
    onReviewVocab(currentCard.id, quality);
    setCardFlipped(false);
    setRecallInput('');
    setRecallChecked(null);
    setShowHint(false);
    setUserSentence('');
    setEvalResult(null);
    setEvalError(null);
  };

  const handleEvaluateGrammar = async () => {
    if (!grammarSentence.trim()) return;
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const res = await evaluateProducedSentence({
        target: activeGrammar.title,
        userSentence: grammarSentence,
        context: activeGrammar.productionPrompt,
      });
      setGrammarEval(res);
      onCompleteGrammar(activeGrammar.id, activeGrammar.title, res.isCorrect);
    } catch (e) {
      setEvalError((e as Error).message);
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div className="relative space-y-5 sm:space-y-6 min-w-0">
      <Watermark word="LEARN" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#3B6200] dark:text-[#C7F36B]">
            02 / Learn · {dueItems.length} due for review
          </p>
          <h1 className="mt-2 font-display text-[44px] sm:text-6xl font-extrabold tracking-[-0.02em] leading-[1.02] text-[#151B35] dark:text-white">
            Build active C1/C2 vocabulary & fluency.
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#EFEDFF] dark:bg-[#192142] self-start sm:self-auto">
          <button
            onClick={() => setSection('vocab')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer btn-press ${
              section === 'vocab'
                ? 'bg-white dark:bg-[#C7F36B] text-[#151B35] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Expressions
          </button>
          <button
            onClick={() => setSection('grammar')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer btn-press ${
              section === 'grammar'
                ? 'bg-white dark:bg-[#FF8A75] text-[#151B35] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Grammar
          </button>
        </div>
      </div>

      {/* Modular Card Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.title}
              onClick={m.onClick}
              className={`text-left rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-card card-lift cursor-pointer flex flex-col justify-between gap-3 transition-all ${m.bg} ${
                m.active ? 'ring-2 ring-[#4567F5] ring-offset-2 ring-offset-[#F7F8FC] dark:ring-offset-[#0D1124]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className={`w-5 h-5 shrink-0 ${m.iconColor}`} />
                <ProgressRing
                  value={m.pct}
                  size={38}
                  stroke={4}
                  tone={m.tone}
                  label={`${m.pct}%`}
                  labelClassName="text-[10px] text-[#151B35] dark:text-white"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#151B35] dark:text-white leading-snug">
                  {m.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{m.meta}</p>
              </div>
            </button>
          );
        })}
      </div>

      {evalError && (
        <div className="rounded-2xl border border-[#FF8A75]/40 bg-[#FFF1EE] dark:bg-[#3A1F24] px-4 py-3 text-xs text-[#B73E2B] dark:text-[#FFAD9F]">
          {evalError}
        </div>
      )}

      {/* SECTION 1: VOCABULARY SM-2 + ACTIVE PRODUCTION */}
      {section === 'vocab' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setCategoryFilter(cat);
                  setCardFlipped(false);
                  setEvalResult(null);
                  setUserSentence('');
                }}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer btn-press ${
                  categoryFilter === cat
                    ? 'bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35]'
                    : 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {currentCard ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 rounded-[24px] sm:rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-4 sm:p-6 shadow-card space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-[#3B6200] dark:text-[#C7F36B] bg-[#F0FBD4] dark:bg-[#233217] px-2.5 py-1 rounded-xl">
                      {currentCard.category} · {currentCard.level}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-1 rounded-lg ${
                        isStruggled
                          ? 'bg-[#FFF1EE] text-[#C94834] dark:bg-[#3A1F24] dark:text-[#FF9E8D]'
                          : isOverdue
                          ? 'bg-[#EFEDFF] text-[#5A3FE0] dark:bg-[#231F4D] dark:text-[#C5B9FF]'
                          : 'bg-slate-100 text-slate-600 dark:bg-white/8 dark:text-slate-300'
                      }`}
                    >
                      {isStruggled ? 'Priority: struggled' : isOverdue ? 'Due now' : 'Upcoming'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setRecallMode((v) => !v);
                        setCardFlipped(false);
                        setRecallChecked(null);
                        setShowHint(false);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 text-[11px] font-bold text-[#151B35] dark:text-white cursor-pointer btn-press"
                    >
                      {recallMode ? 'Recall cue' : 'Classic card'}
                    </button>
                    <button
                      onClick={() => speakWithGeminiOrBrowser(currentCard.expression, { accent: state.preferredAccent })}
                      disabled={recallMode && !cardFlipped}
                      className="min-h-[36px] px-3 rounded-xl bg-[#EBF0FF] dark:bg-[#1E2A5C] text-[#4567F5] dark:text-[#86A0FF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer btn-press shrink-0 disabled:opacity-40"
                    >
                      <Volume2 className="w-4 h-4" /> Audio
                    </button>
                  </div>
                </div>

                <div>
                  {recallMode && !cardFlipped ? (
                    <div className="space-y-4">
                      <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-2 border border-slate-200/70 dark:border-white/8">
                        <p className="text-[11px] font-bold text-[#6A4DF2] dark:text-[#C5B9FF]">
                          Active recall · Fill from memory
                        </p>
                        <p className="text-sm font-medium text-[#151B35] dark:text-white leading-relaxed">
                          “{clozePrompt}”
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Situation: {currentCard.productionPrompt}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={recallInput}
                          onChange={(e) => setRecallInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCheckRecall();
                            }
                          }}
                          placeholder="Type the natural C1 expression…"
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white focus:outline-none focus:border-[#4567F5]"
                        />
                        <button
                          onClick={handleCheckRecall}
                          disabled={!recallInput.trim()}
                          className="min-h-[44px] px-5 rounded-xl bg-[#C7F36B] hover:bg-[#D5F984] text-[#151B35] text-xs font-bold cursor-pointer btn-press disabled:opacity-40 whitespace-nowrap"
                        >
                          Check recall
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <button
                          onClick={() => setShowHint((v) => !v)}
                          className="font-semibold text-[#4567F5] dark:text-[#86A0FF] hover:underline cursor-pointer"
                        >
                          {showHint ? `Hint: ${currentCard.meaningEs}` : 'Need a hint?'}
                        </button>
                        <button
                          onClick={() => setCardFlipped(true)}
                          className="font-semibold text-slate-500 hover:text-[#151B35] dark:hover:text-white cursor-pointer"
                        >
                          Reveal answer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {recallChecked && (
                        <div
                          className={`mb-3 rounded-xl px-3.5 py-2.5 text-xs font-bold animate-xp-pop ${
                            recallChecked === 'exact'
                              ? 'bg-[#F0FBD4] text-[#2E4F00] dark:bg-[#233217] dark:text-[#C7F36B]'
                              : recallChecked === 'close'
                              ? 'bg-[#EBF0FF] text-[#2E4FD4] dark:bg-[#172554] dark:text-[#9CB3FF]'
                              : 'bg-[#FFF1EE] text-[#C94834] dark:bg-[#3A1F24] dark:text-[#FF9E8D]'
                          }`}
                        >
                          {recallChecked === 'exact'
                            ? 'Spot on! You retrieved it cleanly from memory.'
                            : recallChecked === 'close'
                            ? `Close! You typed "${recallInput}" — compare with the exact phrasing below.`
                            : `Good attempt. You typed "${recallInput}" — review the exact expression below and rate Hard/Again.`}
                        </div>
                      )}

                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#151B35] dark:text-white leading-tight">
                        {currentCard.expression}
                      </h2>

                      {cardFlipped ? (
                        <div className="mt-4 space-y-4 pt-4 border-t border-slate-100 dark:border-white/8 animate-fade-up">
                          <div>
                            <p className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">Spanish meaning</p>
                            <p className="mt-0.5 text-base font-bold text-[#151B35] dark:text-white">
                              {currentCard.meaningEs}
                            </p>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {currentCard.explanationEn}
                          </p>
                          <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
                            <p className="text-sm font-medium text-[#151B35] dark:text-white">“{currentCard.example}”</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{currentCard.contextNote}</p>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => setCardFlipped(true)}
                          className="mt-5 min-h-[46px] px-6 rounded-2xl bg-[#C7F36B] hover:bg-[#D5F984] text-[#151B35] text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
                        >
                          <RotateCw className="w-4 h-4" /> Reveal meaning & nuance
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Active Production */}
                <div className="pt-5 border-t border-slate-100 dark:border-white/8 space-y-3">
                  <p className="text-xs font-bold text-[#151B35] dark:text-white">
                    Active production: {currentCard.productionPrompt}
                  </p>
                  <textarea
                    rows={2}
                    value={userSentence}
                    onChange={(e) => setUserSentence(e.target.value)}
                    placeholder={`Write your own sentence using "${currentCard.expression}"…`}
                    className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 text-sm text-[#151B35] dark:text-white focus:outline-none focus:border-[#4567F5]"
                  />
                  <button
                    onClick={handleEvaluateVocab}
                    disabled={isEvaluating || userSentence.trim().length < 8}
                    className="min-h-[42px] px-5 rounded-xl bg-[#151B35] dark:bg-[#4567F5] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer btn-press"
                  >
                    {isEvaluating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Check my sentence
                  </button>

                  {evalResult && (
                    <div className="rounded-2xl bg-[#F0FBD4]/60 dark:bg-[#233217] p-4 space-y-1 text-xs animate-xp-pop">
                      <p className="font-bold text-[#1D3500] dark:text-[#C7F36B] tabular-nums">
                        {evalResult.isCorrect ? 'Natural usage!' : 'Refinement suggested'} · {evalResult.score}/100
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{evalResult.feedback}</p>
                      <p className="font-semibold text-[#4567F5] dark:text-[#86A0FF]">
                        Native polish: “{evalResult.naturalUpgrade}”
                      </p>
                    </div>
                  )}
                </div>

                {/* SM-2 Rating Controls */}
                <div className="pt-4 border-t border-slate-100 dark:border-white/8 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Rate recall effortless level (SM-2 spaced repetition):
                  </p>
                  <div className="grid grid-cols-4 gap-2.5">
                    {(
                      [
                        [1, 'Again', '1d', 'bg-[#FFF1EE] dark:bg-[#3A1F24] text-[#C94834] dark:text-[#FF9E8D]'],
                        [2, 'Hard', `${Math.max(1, Math.round(currentCard.intervalDays * 1.2 || 1))}d`, 'bg-[#EFEDFF] dark:bg-[#231F4D] text-[#5A3FE0] dark:text-[#C5B9FF]'],
                        [3, 'Good', `${Math.max(2, currentCard.repetitions === 0 ? 1 : Math.round((currentCard.intervalDays || 2) * currentCard.easeFactor))}d`, 'bg-[#EBF0FF] dark:bg-[#172554] text-[#2E4FD4] dark:text-[#9CB3FF]'],
                        [4, 'Easy', `${Math.max(4, Math.round((currentCard.intervalDays || 4) * currentCard.easeFactor * 1.3))}d`, 'bg-[#F0FBD4] dark:bg-[#233217] text-[#2E4F00] dark:text-[#C7F36B]'],
                      ] as Array<[ReviewQuality, string, string, string]>
                    ).map(([q, label, next, cls]) => (
                      <button
                        key={q}
                        onClick={() => handleGrade(q)}
                        className={`min-h-[50px] rounded-2xl cursor-pointer btn-press flex flex-col items-center justify-center py-2 ${cls}`}
                      >
                        <span className="text-xs font-bold">{label}</span>
                        <span className="font-mono text-[10px] opacity-80 tabular-nums">{next}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Expression Lexicon */}
              <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 shadow-card overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-white/8">
                  <h3 className="font-display text-sm font-bold text-[#151B35] dark:text-white">
                    Saved lexicon ({state.vocab.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[500px] overflow-y-auto">
                  {state.vocab.map((v) => (
                    <div key={v.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#151B35] dark:text-white truncate">{v.expression}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {v.meaningEs} · {v.level}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold shrink-0 px-2 py-0.5 rounded-lg tabular-nums ${
                          v.mastered
                            ? 'bg-[#F0FBD4] dark:bg-[#233217] text-[#2E4F00] dark:text-[#C7F36B]'
                            : 'text-slate-400'
                        }`}
                      >
                        {v.mastered ? 'Mastered' : `${v.intervalDays || 0}d`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-8 text-center">
              <p className="text-sm text-slate-500">No items match this filter yet.</p>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ADVANCED GRAMMAR */}
      {section === 'grammar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/8">
              <h2 className="font-display text-sm font-bold text-[#151B35] dark:text-white">
                Advanced structures ({GRAMMAR_LESSONS.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {GRAMMAR_LESSONS.map((g) => {
                const done = state.completedGrammarIds.includes(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => {
                      setSelectedGrammarId(g.id);
                      setGrammarAnswer(null);
                      setGrammarSentence('');
                      setGrammarEval(null);
                    }}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      g.id === activeGrammar.id ? 'bg-[#FFF1EE] dark:bg-[#3A1F24]' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-[#151B35] dark:text-white">{g.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {g.category} · {g.level}
                      </p>
                    </div>
                    {done && <Check className="w-4 h-4 text-[#2F9E44] dark:text-[#C7F36B] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 sm:p-8 shadow-card space-y-6">
            <div>
              <span className="text-xs font-bold text-[#D94D38] dark:text-[#FF8A75]">
                {activeGrammar.category} · {activeGrammar.level}
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#151B35] dark:text-white">
                {activeGrammar.title}
              </h2>
            </div>

            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>{activeGrammar.briefExplanation}</p>
              <div className="rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] p-4 text-xs text-[#2B205C] dark:text-[#DCD4FF]">
                <strong>Spanish contrast:</strong> {activeGrammar.spanishContrast}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">Natural examples</h3>
              {activeGrammar.naturalExamples.map((ex, i) => (
                <div
                  key={i}
                  className="py-3 border-b border-slate-100 dark:border-white/8 last:border-b-0 flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#151B35] dark:text-white">“{ex.sentence}”</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ex.note}</p>
                  </div>
                  <button
                    onClick={() => speakWithGeminiOrBrowser(ex.sentence, { accent: state.preferredAccent })}
                    className="p-2 rounded-xl bg-[#EBF0FF] dark:bg-[#1E2A5C] text-[#4567F5] dark:text-[#86A0FF] cursor-pointer shrink-0"
                    aria-label="Listen to example"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-white/8 space-y-3">
              <p className="text-sm font-bold text-[#151B35] dark:text-white">{activeGrammar.contextExercise.prompt}</p>
              <div className="space-y-2">
                {activeGrammar.contextExercise.options.map((opt, idx) => {
                  const answered = grammarAnswer !== null;
                  const isCorrect = idx === activeGrammar.contextExercise.correctIndex;
                  const isPicked = idx === grammarAnswer;
                  let style = 'border-slate-200 dark:border-white/10 hover:bg-[#F7F8FC] dark:hover:bg-white/5';
                  if (answered && isCorrect) style = 'border-[#2F9E44] bg-[#F0FBD4]/70 dark:bg-[#243817] font-semibold';
                  else if (answered && isPicked && !isCorrect) style = 'border-[#FF8A75] bg-[#FFF1EE] dark:bg-[#3A1F24]';
                  return (
                    <button
                      key={idx}
                      onClick={() => {
                        setGrammarAnswer(idx);
                        onCompleteGrammar(activeGrammar.id, activeGrammar.title, idx === activeGrammar.contextExercise.correctIndex);
                      }}
                      className={`w-full text-left px-4 py-3.5 rounded-2xl border text-xs sm:text-sm cursor-pointer text-[#151B35] dark:text-white ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {grammarAnswer !== null && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{activeGrammar.contextExercise.explanation}</p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-white/8 space-y-3">
              <p className="text-xs font-bold text-[#151B35] dark:text-white">{activeGrammar.productionPrompt}</p>
              <textarea
                rows={2}
                value={grammarSentence}
                onChange={(e) => setGrammarSentence(e.target.value)}
                placeholder="Write a realistic sentence using this structure…"
                className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 text-sm text-[#151B35] dark:text-white focus:outline-none focus:border-[#4567F5]"
              />
              <button
                onClick={handleEvaluateGrammar}
                disabled={isEvaluating || grammarSentence.trim().length < 10}
                className="min-h-[42px] px-5 rounded-xl bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer btn-press"
              >
                {isEvaluating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Evaluate sentence
              </button>
              {grammarEval && (
                <div className="rounded-2xl bg-[#F0FBD4]/60 dark:bg-[#233217] p-4 space-y-1 text-xs animate-xp-pop">
                  <p className="font-bold text-[#1D3500] dark:text-[#C7F36B] tabular-nums">
                    {grammarEval.isCorrect ? 'Accurate & natural' : 'Refinement suggested'} · {grammarEval.score}/100
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">{grammarEval.feedback}</p>
                  <p className="font-semibold text-[#4567F5] dark:text-[#86A0FF]">Polish: “{grammarEval.naturalUpgrade}”</p>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Oral follow-up: {activeGrammar.oralApplicationPrompt}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
