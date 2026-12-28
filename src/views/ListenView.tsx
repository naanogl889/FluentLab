import { useEffect, useState } from 'react';
import { Reveal, Watermark } from '../components/design';
import { Bookmark, Check, Loader2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { type ListeningExercise, type UserState, type VocabItem, type VoicePreferences } from '../types';
import { LISTENING_EXERCISES } from '../data/listening';
import { lookupContextualWord } from '../lib/api';
import {
  isSpeechPaused,
  pauseSpeech,
  resumeSpeech,
  speakDialogueLines,
  speakWithGeminiOrBrowser,
  stopAllAudio,
} from '../lib/audio';
import { AudioWaveform } from '../components/AudioWaveform';
import { VoiceSettingsControl } from '../components/VoiceSettingsControl';

const COVER_PODCAST = '/src/assets/images/fluent_cover_podcast_1798241536998.jpg';
const COVER_BUSINESS = '/src/assets/images/fluent_cover_business_1798241537608.jpg';
const COVER_CULTURE = '/src/assets/images/fluent_cover_culture_1798241536958.jpg';

function getCoverArt(format: ListeningExercise['format']): string {
  if (format === 'Business Meeting' || format === 'University Lecture' || format === 'Debate') {
    return COVER_BUSINESS;
  }
  if (format === 'Storytelling' || format === 'Native Conversation') {
    return COVER_CULTURE;
  }
  return COVER_PODCAST;
}

type ListenStage = 'first' | 'second' | 'transcript' | 'gapfill' | 'analysis' | 'shadow';

interface ListenViewProps {
  state: UserState;
  onComplete: (id: string, title: string, scorePercent: number) => void;
  onSaveExpression: (item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => void;
  onUpdateVoicePrefs: (patch: Partial<VoicePreferences>) => void;
}

export function ListenView({ state, onComplete, onSaveExpression, onUpdateVoicePrefs }: ListenViewProps) {
  const [selectedId, setSelectedId] = useState(LISTENING_EXERCISES[0].id);
  const [accentFilter, setAccentFilter] = useState<string>('All');
  const [stage, setStage] = useState<ListenStage>('first');
  const voicePrefs: VoicePreferences = state.voicePrefs || {
    selectedVoiceURI: '',
    speechRate: 1.0,
    preferOnDeviceRecognition: true,
  };
  const [speed, setSpeed] = useState<number>(voicePrefs.speechRate || 1.0);
  const [showSubtitles, setShowSubtitles] = useState(false);
  const [showSpanish, setShowSpanish] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gapAnswers, setGapAnswers] = useState<Record<number, string>>({});
  const [gapChecked, setGapChecked] = useState(false);
  const [savedExpressions, setSavedExpressions] = useState<Set<string>>(new Set());

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [audioNote, setAudioNote] = useState<string | null>(null);

  const [lookupResult, setLookupResult] = useState<{
    expression: string;
    ipa?: string;
    meaningEs: string;
    explanationEn: string;
    register: string;
    level: string;
    example: string;
  } | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const exercise: ListeningExercise =
    LISTENING_EXERCISES.find((e) => e.id === selectedId) || LISTENING_EXERCISES[0];

  const accents = ['All', 'British English', 'American English', 'Australian English', 'Irish English', 'Scottish English'];
  const filteredExercises =
    accentFilter === 'All'
      ? LISTENING_EXERCISES
      : LISTENING_EXERCISES.filter((e) => e.accent === accentFilter);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, []);

  const handleSelectExercise = (id: string) => {
    stopAllAudio();
    setIsPlaying(false);
    setIsPaused(false);
    setActiveLineIdx(-1);
    setSelectedId(id);
    setStage('first');
    setShowSubtitles(false);
    setShowSpanish(false);
    setAnswers({});
    setGapAnswers({});
    setGapChecked(false);
    setLookupResult(null);
    setAudioNote(null);
  };

  const handlePlayDialogue = () => {
    if (isPlaying && !isPaused) {
      pauseSpeech();
      setIsPaused(true);
      return;
    }
    if (isPlaying && isPaused && isSpeechPaused()) {
      resumeSpeech();
      setIsPaused(false);
      return;
    }

    setAudioNote(null);
    const { speakerCountVoices } = speakDialogueLines(exercise.lines, {
      accent: exercise.accent,
      rate: speed,
      voiceURI: voicePrefs.selectedVoiceURI,
      onStart: () => {
        setIsPlaying(true);
        setIsPaused(false);
      },
      onLineChange: (idx) => setActiveLineIdx(idx),
      onEnd: () => {
        setIsPlaying(false);
        setIsPaused(false);
        setActiveLineIdx(-1);
      },
    });
    if (speakerCountVoices === 1) {
      setAudioNote('Your browser currently provides 1 English voice, so speakers use subtle pitch variation. €0 native audio.');
    }
  };

  const handleRestartDialogue = () => {
    stopAllAudio();
    setIsPlaying(false);
    setIsPaused(false);
    window.setTimeout(() => handlePlayDialogue(), 80);
  };

  const handleWordClick = async (rawWord: string, contextSentence: string) => {
    const clean = rawWord.replace(/^[^a-zA-Z0-9’']+|[^a-zA-Z0-9’']+$/g, '');
    if (clean.length < 3) return;
    setIsLookingUp(true);
    setLookupResult(null);
    try {
      const res = await lookupContextualWord(clean, contextSentence, state.vocab);
      setLookupResult(res);
    } catch {
      setLookupResult(null);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSaveLookup = (item: {
    expression: string;
    meaningEs: string;
    explanationEn: string;
    register: string;
    level: string;
    example: string;
  }) => {
    onSaveExpression({
      expression: item.expression,
      meaningEs: item.meaningEs,
      explanationEn: item.explanationEn,
      example: item.example,
      contextNote: `Saved from Listening Studio: ${exercise.title}`,
      category: 'Advanced Vocabulary',
      level: item.level.includes('C2') ? 'C2' : item.level.includes('C1') ? 'C1' : 'B2+',
      register:
        item.register.toLowerCase().includes('formal') && !item.register.toLowerCase().includes('in')
          ? 'formal'
          : item.register.toLowerCase().includes('informal')
          ? 'informal'
          : 'neutral',
      productionPrompt: `Use "${item.expression}" naturally in a sentence related to work or society.`,
    });
    setSavedExpressions((prev) => new Set(prev).add(item.expression));
  };

  const stageQuestions = exercise.questions.filter((q) =>
    stage === 'first' ? q.stage === 'first' : q.stage === 'second'
  );

  const handleFinishExercise = () => {
    const total = exercise.questions.length;
    const correct = exercise.questions.filter((q) => answers[q.id] === q.correctIndex).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 80;
    onComplete(exercise.id, exercise.title, Math.max(40, pct));
    setStage('analysis');
  };

  const cleanText = (t: string) => t.replace(/\|\w+\||<\w+>/g, '').trim();
  const shadowLine = exercise.lines[exercise.finalShadowLineIndex] || exercise.lines[0];

  return (
    <div className="relative space-y-5 sm:space-y-6 min-w-0">
      <Watermark word="LISTEN" />
      {/* Listening Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#3B6200] dark:text-[#C7F36B]">
            04 / Listen · 35% core weight
          </p>
          <h1 className="mt-2 font-display text-[44px] sm:text-6xl font-extrabold tracking-[-0.02em] leading-[1.02] text-[#151B35] dark:text-white">
            Tune your ear to real native English.
          </h1>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {accents.map((acc) => (
            <button
              key={acc}
              onClick={() => setAccentFilter(acc)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer btn-press ${
                accentFilter === acc
                  ? 'bg-[#4567F5] text-white shadow-glow-blue'
                  : 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 text-slate-600 dark:text-slate-300'
              }`}
            >
              {acc === 'All' ? 'All accents' : acc.replace(' English', '')}
            </button>
          ))}
        </div>
      </div>

      {/* Media-style Episode Card Carousel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredExercises.map((item) => {
          const done = state.completedListeningIds.includes(item.id);
          const active = item.id === exercise.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectExercise(item.id)}
              className={`text-left rounded-3xl p-4 flex items-center gap-4 transition-all cursor-pointer card-lift ${
                active
                  ? 'bg-[#151B35] text-white shadow-hero'
                  : 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 text-[#151B35] dark:text-white shadow-card'
              }`}
            >
              <img
                src={getCoverArt(item.format)}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-[#4567F5]/20"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className={`text-[11px] font-semibold truncate ${active ? 'text-[#C7F36B]' : 'text-[#4567F5] dark:text-[#86A0FF]'}`}>
                  {item.accent.replace(' English', '')} · {item.format}
                </p>
                <p className="text-sm font-bold leading-snug line-clamp-2">{item.title}</p>
                <p className={`text-[11px] ${active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                  {item.level} · {item.durationLabel} {done ? '· Done' : ''}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Featured Deep-Navy Audio Player Deck */}
      <section className="rounded-[28px] bg-[#151B35] dot-grid text-white p-5 sm:p-7 shadow-hero grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-center">
        <div className="md:col-span-3 flex items-center gap-4 md:block">
          <img
            src={getCoverArt(exercise.format)}
            alt={exercise.title}
            referrerPolicy="no-referrer"
            className="w-20 h-20 md:w-full md:h-auto aspect-square rounded-3xl object-cover shadow-lg"
          />
        </div>

        <div className="md:col-span-9 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#C7F36B]">
                {exercise.accent} · {exercise.format} · {exercise.level}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug">{exercise.title}</h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">{exercise.summaryContext}</p>
            </div>
            <AudioWaveform active={isPlaying} bars={16} tone="lime" height={34} />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handlePlayDialogue}
              className="min-h-[46px] px-6 rounded-2xl bg-[#C7F36B] hover:bg-[#D5F984] text-[#151B35] text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
            >
              {isPlaying && !isPaused ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {isPlaying && !isPaused ? 'Pause' : isPaused ? 'Resume' : 'Play dialogue (€0)'}
            </button>

            <button
              onClick={handleRestartDialogue}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white/12 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart
            </button>

            <button
              onClick={() => {
                const next = speed === 1 ? 1.15 : speed === 1.15 ? 0.8 : 1;
                setSpeed(next);
                onUpdateVoicePrefs({ speechRate: next });
              }}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white/12 hover:bg-white/20 text-xs font-mono font-bold cursor-pointer tabular-nums"
            >
              {speed.toFixed(2).replace('.00', '')}x
            </button>

            <button
              onClick={() => setShowSubtitles((v) => !v)}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold cursor-pointer transition-colors ${
                showSubtitles ? 'bg-[#4567F5] text-white' : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              {showSubtitles ? 'Hide script' : 'Transcript'}
            </button>
          </div>

          {audioNote && <p className="text-[11px] text-indigo-200">{audioNote}</p>}

          {showSubtitles && (
            <div className="rounded-2xl bg-white/10 p-4 space-y-2 text-xs text-slate-100">
              {exercise.lines.map((l, i) => (
                <p
                  key={i}
                  className={`leading-relaxed px-2 py-1 rounded-lg transition-colors ${
                    activeLineIdx === i ? 'bg-[#C7F36B]/20 text-white' : ''
                  }`}
                >
                  <strong className="text-[#C7F36B]">{l.speaker}:</strong> {cleanText(l.text)}
                </p>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Browser-Native Voice Picker & Speed Control */}
      <VoiceSettingsControl
        voicePrefs={{ ...voicePrefs, speechRate: speed }}
        accent={exercise.accent}
        onChange={(patch) => {
          if (patch.speechRate !== undefined) setSpeed(patch.speechRate);
          onUpdateVoicePrefs(patch);
        }}
        compact
      />

      {/* 6-Step Guided Sequence with Gap-fill */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 overflow-x-auto no-scrollbar shadow-card">
        {(
          [
            ['first', '01 First listen'],
            ['second', '02 Deep listen'],
            ['transcript', '03 Dictionary'],
            ['gapfill', '04 Gap-fill'],
            ['analysis', '05 Connected speech'],
            ['shadow', '06 Shadow line'],
          ] as Array<[ListenStage, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setStage(id)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer btn-press ${
              stage === id
                ? 'bg-[#4567F5] text-white shadow-glow-blue'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Active Stage Card */}
      <div className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-4 sm:p-6 shadow-card space-y-5">
        {(stage === 'first' || stage === 'second') && (
          <>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {stage === 'first'
                ? 'Listen without subtitles and catch the gist and speaker attitude.'
                : 'Listen a second time for nuance, phrasing, and implicit meaning.'}
            </p>
            <div className="space-y-6">
              {stageQuestions.map((q) => {
                const chosen = answers[q.id];
                const answered = chosen !== undefined;
                return (
                  <div key={q.id} className="space-y-2.5">
                    <p className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">{q.type}</p>
                    <p className="text-sm font-bold text-[#151B35] dark:text-white">{q.prompt}</p>
                    <div className="space-y-2">
                      {q.options.map((opt, idx) => {
                        const isCorrect = idx === q.correctIndex;
                        const isPicked = idx === chosen;
                        let style =
                          'border-slate-200 dark:border-white/10 hover:bg-[#F7F8FC] dark:hover:bg-white/5 text-slate-700 dark:text-slate-200';
                        if (answered && isCorrect) {
                          style = 'border-[#2F9E44] bg-[#F0FBD4]/70 dark:bg-[#243817] text-[#1D3500] dark:text-[#C7F36B] font-semibold';
                        } else if (answered && isPicked && !isCorrect) {
                          style = 'border-[#FF8A75] bg-[#FFF1EE] dark:bg-[#3A1F24] text-[#B73E2B] dark:text-[#FFAD9F]';
                        }
                        return (
                          <button
                            key={idx}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                            className={`w-full text-left px-4 py-3.5 rounded-2xl border text-xs sm:text-sm transition-colors cursor-pointer ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && <p className="text-xs text-slate-600 dark:text-slate-400">{q.explanation}</p>}
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end">
              {stage === 'first' ? (
                <button
                  onClick={() => setStage('second')}
                  className="min-h-[44px] px-6 rounded-2xl bg-[#4567F5] text-white text-xs font-bold cursor-pointer btn-press"
                >
                  Continue to deep listen →
                </button>
              ) : (
                <button
                  onClick={handleFinishExercise}
                  className="min-h-[44px] px-6 rounded-2xl bg-[#C7F36B] text-[#151B35] text-xs font-bold cursor-pointer btn-press"
                >
                  Save score & view speech analysis
                </button>
              )}
            </div>
          </>
        )}

        {stage === 'transcript' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap any word for an instant contextual C1/C2 definition.
              </p>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSpanish}
                  onChange={(e) => setShowSpanish(e.target.checked)}
                  className="accent-[#4567F5]"
                />
                Spanish translation
              </label>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/8">
              {exercise.lines.map((line, i) => {
                const plain = cleanText(line.text);
                return (
                  <div key={i} className="py-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">{line.speaker}</span>
                      <button
                        onClick={() => speakWithGeminiOrBrowser(plain, { accent: exercise.accent, rate: speed })}
                        className="p-1.5 text-slate-400 hover:text-[#4567F5] cursor-pointer"
                        aria-label={`Play line by ${line.speaker}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm text-[#151B35] dark:text-slate-100 leading-relaxed flex flex-wrap gap-x-1">
                      {plain.split(' ').map((word, wi) => (
                        <button
                          key={wi}
                          onClick={() => handleWordClick(word, plain)}
                          className="hover:text-[#4567F5] hover:underline cursor-pointer text-left"
                        >
                          {word}
                        </button>
                      ))}
                    </p>
                    {showSpanish && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">{line.spanishTranslation}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {(isLookingUp || lookupResult) && (
              <div className="rounded-2xl bg-[#EBF0FF] dark:bg-[#1A2552] p-4 space-y-2">
                {isLookingUp ? (
                  <div className="text-xs font-medium text-[#2E4FD4] dark:text-[#9CB3FF] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Looking up word…
                  </div>
                ) : (
                  lookupResult && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-[#151B35] dark:text-white">
                            {lookupResult.expression}{' '}
                            {lookupResult.ipa && (
                              <span className="font-mono text-xs font-normal text-slate-500">{lookupResult.ipa}</span>
                            )}
                          </p>
                          <p className="text-xs font-semibold text-[#4567F5] dark:text-[#9CB3FF]">
                            {lookupResult.meaningEs} · {lookupResult.level} · {lookupResult.register}
                          </p>
                        </div>
                        <button
                          onClick={() => handleSaveLookup(lookupResult)}
                          disabled={savedExpressions.has(lookupResult.expression)}
                          className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#151B35] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          {savedExpressions.has(lookupResult.expression) ? (
                            <Check className="w-3.5 h-3.5 text-[#2F9E44]" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                          {savedExpressions.has(lookupResult.expression) ? 'Saved' : 'Save'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200">{lookupResult.explanationEn}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-300">“{lookupResult.example}”</p>
                    </>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {stage === 'gapfill' && (() => {
          const items = exercise.lines.slice(0, 4).map((line) => {
            const plain = cleanText(line.text);
            const candidates = plain
              .split(/\s+/)
              .map((w) => w.replace(/[^a-zA-Z'-]/g, ''))
              .filter((w) => w.length >= 6);
            const target = candidates[Math.min(1, Math.max(0, candidates.length - 1))] || candidates[0] || '';
            const masked = target ? plain.replace(new RegExp(`\\b${target}\\b`, 'i'), '________') : plain;
            return { speaker: line.speaker, plain, target, masked };
          }).filter((it) => it.target.length >= 4);

          return (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Listen to each line and fill in the missing key word — sharpens connected-speech decoding offline.
              </p>
              <div className="space-y-3">
                {items.map((it, idx) => {
                  const userVal = (gapAnswers[idx] || '').trim().toLowerCase();
                  const correct = userVal === it.target.toLowerCase();
                  return (
                    <div key={idx} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">{it.speaker}</span>
                        <button
                          onClick={() => speakWithGeminiOrBrowser(it.plain, { accent: exercise.accent, voiceURI: voicePrefs.selectedVoiceURI, rate: speed })}
                          className="p-1.5 rounded-lg bg-[#EBF0FF] dark:bg-[#1E2A5C] text-[#4567F5] cursor-pointer"
                          aria-label="Listen to line"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-sm text-[#151B35] dark:text-white leading-relaxed">{it.masked}</p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={gapAnswers[idx] || ''}
                          onChange={(e) => {
                            setGapAnswers((prev) => ({ ...prev, [idx]: e.target.value }));
                            setGapChecked(false);
                          }}
                          placeholder="Missing word…"
                          className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141A33] text-xs text-[#151B35] dark:text-white"
                        />
                        {gapChecked && (
                          <span className={`text-xs font-bold ${correct ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#C94834] dark:text-[#FF9E8D]'}`}>
                            {correct ? 'Correct' : it.target}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => setGapChecked(true)}
                className="min-h-[42px] px-5 rounded-xl bg-[#C7F36B] text-[#151B35] text-xs font-bold cursor-pointer btn-press"
              >
                Check gap-fill
              </button>
            </div>
          );
        })()}

        {stage === 'analysis' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] mb-3">
                Connected speech, reductions & linking
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-white/8">
                {exercise.connectedSpeechAnalysis.map((c) => (
                  <div key={c.phrase} className="py-3 space-y-1">
                    <p className="text-sm font-bold text-[#151B35] dark:text-white">
                      “{c.phrase}”{' '}
                      <span className="font-mono text-xs font-medium text-[#8067F8]">{c.spokenForm}</span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{c.explanation}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B] mb-3">Expressions worth saving</h3>
              <div className="divide-y divide-slate-100 dark:divide-white/8">
                {exercise.difficultExpressions.map((d) => {
                  const saved = savedExpressions.has(d.expression);
                  return (
                    <div key={d.expression} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#151B35] dark:text-white">
                          {d.expression} <span className="font-normal text-slate-500">· {d.meaningEs}</span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{d.note}</p>
                      </div>
                      <button
                        onClick={() =>
                          handleSaveLookup({
                            expression: d.expression,
                            meaningEs: d.meaningEs,
                            explanationEn: d.note,
                            register: exercise.register,
                            level: exercise.level,
                            example: cleanText(exercise.lines[0].text),
                          })
                        }
                        disabled={saved}
                        className="shrink-0 min-h-[36px] px-3.5 rounded-xl bg-[#F0FBD4] dark:bg-[#243817] text-[#2E4F00] dark:text-[#C7F36B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {saved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        {saved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stage === 'shadow' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Final challenge: repeat this line three times out loud matching the melody and weak forms.
            </p>
            <div className="rounded-2xl bg-[#151B35] text-white p-5 space-y-2">
              <p className="text-xs font-semibold text-[#C7F36B]">{shadowLine.speaker} · {exercise.accent}</p>
              <p className="text-lg font-bold leading-relaxed">“{cleanText(shadowLine.text)}”</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => speakWithGeminiOrBrowser(cleanText(shadowLine.text), { accent: exercise.accent, rate: 1 })}
                className="min-h-[44px] px-5 rounded-2xl bg-[#4567F5] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
              >
                <Volume2 className="w-4 h-4" /> Play normal (1x)
              </button>
              <button
                onClick={() => speakWithGeminiOrBrowser(cleanText(shadowLine.text), { accent: exercise.accent, rate: 0.8 })}
                className="min-h-[44px] px-5 rounded-2xl bg-[#EFEDFF] dark:bg-[#242052] text-[#5A3FE0] dark:text-[#C5B9FF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
              >
                <Volume2 className="w-4 h-4" /> Play slow (0.8x)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
