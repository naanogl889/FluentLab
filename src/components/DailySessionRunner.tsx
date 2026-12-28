import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Loader2, Mic, Square, Volume2, X } from 'lucide-react';
import { type SpeechAnalysisReport, type UserState, type VocabItem } from '../types';
import { FOURTEEN_DAY_PLAN } from '../data/plan';
import { LISTENING_EXERCISES } from '../data/listening';
import { SPEAKING_CHALLENGES } from '../data/speaking';
import { analyzeSpeech, evaluateProducedSentence } from '../lib/api';
import {
  blobToBase64,
  formatSpeechRecognitionError,
  getBrowserSpeechRecognition,
  getSupportedAudioMimeType,
  speakWithGeminiOrBrowser,
  stopAllAudio,
} from '../lib/audio';
import { getAdaptiveSessionPlan } from '../lib/sm2';
import { SpeechReportCard } from './SpeechReportCard';
import { AudioWaveform } from './AudioWaveform';
import { CoachOrb, MissionRing, playUiTone, type CoachState } from './coach';

interface DailySessionRunnerProps {
  state: UserState;
  onExit: () => void;
  onFinishSession: (dayNumber: number, minutes: number, title: string) => void;
  onSaveReport: (report: SpeechAnalysisReport) => void;
  onSaveExpression: (item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => void;
}

export function DailySessionRunner({
  state,
  onExit,
  onFinishSession,
  onSaveReport,
  onSaveExpression,
}: DailySessionRunnerProps) {
  const plan = FOURTEEN_DAY_PLAN[state.currentDayIndex % FOURTEEN_DAY_PLAN.length];
  const allocation = getAdaptiveSessionPlan(state.dailyGoalMinutes, state.weakestSkill);
  const listening = LISTENING_EXERCISES.find((e) => e.id === plan.listeningId) || LISTENING_EXERCISES[0];
  const challenge = SPEAKING_CHALLENGES.find((c) => c.id === plan.speakingChallengeId) || SPEAKING_CHALLENGES[0];
  const targetVocab = state.vocab.find((v) => v.id === plan.vocabIds[0]) || state.vocab[0];

  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [listenAnswer, setListenAnswer] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [speakTranscript, setSpeakTranscript] = useState('');
  const [audioData, setAudioData] = useState<{ base64: string; mime: string } | null>(null);
  const [speechReport, setSpeechReport] = useState<SpeechAnalysisReport | null>(null);
  const [vocabSentence, setVocabSentence] = useState('');
  const [vocabEval, setVocabEval] = useState<{ isCorrect: boolean; feedback: string; naturalUpgrade: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  const elapsedLabel = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  const coachState: CoachState = isRecording ? 'listening' : isWorking ? 'thinking' : step === 4 ? 'celebrate' : 'idle';

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const transcriptRef = useRef('');
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef<number>(0);

  const steps = [
    { label: 'Review', color: 'bg-[#FF8A75]' },
    { label: 'Listen', color: 'bg-[#4567F5]' },
    { label: 'Speak', color: 'bg-[#8067F8]' },
    { label: 'Produce', color: 'bg-[#94CA27]' },
    { label: 'Results', color: 'bg-[#C7F36B]' },
  ];

  const toggleMic = async () => {
    setErrorMsg(null);
    if (isRecording && recorderRef.current) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      const rec = recorderRef.current;
      const dur = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
      rec.onstop = async () => {
        const mime = rec.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        rec.stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        const liveText = transcriptRef.current.trim();
        const base64 = await blobToBase64(blob);
        setAudioData({ base64, mime });
        if (liveText.split(/\s+/).length >= 3) {
          setIsWorking(true);
          try {
            const report = await analyzeSpeech({
              transcript: liveText,
              prompt: challenge.prompt,
              mode: 'daily_session',
              durationSeconds: dur,
              audioBase64: base64,
              audioMimeType: mime,
              level: state.currentLevel,
            });
            setSpeechReport(report);
            onSaveReport(report);
          } catch (e) {
            setErrorMsg((e as Error).message);
          } finally {
            setIsWorking(false);
          }
        } else {
          setErrorMsg('Audio recorded locally. Add or edit your transcript below and tap "Analyze response" (€0 local engine).');
        }
      };
      rec.stop();
      return;
    }

    try {
      stopAllAudio();
      transcriptRef.current = '';
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.start();
      recorderRef.current = recorder;
      startRef.current = Date.now();
      setIsRecording(true);

      const Recognition = getBrowserSpeechRecognition();
      if (Recognition) {
        try {
          const sr = new Recognition();
          sr.lang = state.preferredAccent.includes('American') ? 'en-US' : 'en-GB';
          sr.continuous = true;
          sr.interimResults = true;
          sr.onresult = (event) => {
            let final = '';
            for (let i = 0; i < event.results.length; i++) {
              final += event.results[i][0].transcript + ' ';
            }
            const clean = final.trim();
            transcriptRef.current = clean;
            setSpeakTranscript(clean);
          };
          sr.onerror = (ev) => {
            if (ev?.error && ev.error !== 'aborted') {
              setErrorMsg(formatSpeechRecognitionError(ev.error));
            }
          };
          sr.start();
          recognitionRef.current = sr;
        } catch {
          // Optional
        }
      }
    } catch {
      setErrorMsg('Microphone unavailable. Type your answer below to continue.');
    }
  };

  const handleAnalyzeTyped = async () => {
    if (speakTranscript.trim().length < 10) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const report = await analyzeSpeech({
        transcript: speakTranscript,
        prompt: challenge.prompt,
        mode: 'daily_session',
        durationSeconds: 45,
        audioBase64: audioData?.base64,
        audioMimeType: audioData?.mime,
        level: state.currentLevel,
      });
      setSpeechReport(report);
      onSaveReport(report);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsWorking(false);
    }
  };

  const handleCheckVocab = async () => {
    if (vocabSentence.trim().length < 8) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const res = await evaluateProducedSentence({
        target: targetVocab.expression,
        userSentence: vocabSentence,
        context: targetVocab.productionPrompt,
      });
      setVocabEval(res);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsWorking(false);
    }
  };

  const listenLine = listening.lines.map((l) => l.text.replace(/\|\w+\||<\w+>/g, '')).join(' ');
  const listenQ = listening.questions[0];

  return (
    <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Focus ritual header: one mission, one timer, one coach */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#10152B] text-white shadow-hero">
        <div className="aurora-blob h-52 w-52 bg-[#8067F8]/45 -top-20 right-[6%]" aria-hidden="true" />
        <div className="aurora-blob h-40 w-40 bg-[#C7F36B]/25 -bottom-16 left-[10%]" style={{ animationDelay: '-5s' }} aria-hidden="true" />
        <div className="absolute inset-0 dot-grid opacity-40 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 p-5 sm:p-7 flex items-center gap-4 sm:gap-6">
          <div className="relative hidden sm:block">
            <MissionRing pct={Math.round(((step + 1) / 5) * 100)} size={118}>
              <span className="sr-only">Step {step + 1} of 5</span>
            </MissionRing>
            <div className="absolute inset-0 flex items-center justify-center">
              <CoachOrb state={coachState} size={86} />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#C7F36B] tabular-nums">
              Focus mode · Day {plan.day} · Act {step + 1} of 5 · {steps[step].label}
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-[32px] font-extrabold leading-tight">{plan.title}</h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300 tabular-nums">
              {elapsedLabel} in session · planned {allocation.total} min · {plan.theme}
            </p>
          </div>
          <button
            onClick={() => { stopAllAudio(); onExit(); }}
            className="shrink-0 w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer btn-press"
            aria-label="Exit session"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ol className="relative z-10 px-5 sm:px-7 pb-5 grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {steps.map((s, idx) => {
            const done = idx < step;
            const current = idx === step;
            return (
              <li key={s.label}>
                <button
                  onClick={() => { if (idx < step) { setStep(idx as 0|1|2|3|4); playUiTone('tap'); } }}
                  disabled={idx >= step}
                  aria-current={current ? 'step' : undefined}
                  className={`w-full min-h-[52px] rounded-2xl px-1 py-2 flex flex-col items-center justify-center gap-1 transition-all ${current ? 'bg-[#C7F36B] text-[#151B35]' : done ? 'bg-white/14 text-white cursor-pointer btn-press' : 'bg-white/6 text-slate-500'}`}
                >
                  <span className="font-mono text-[9px] font-bold">{done ? '✓' : `0${idx + 1}`}</span>
                  <span className="text-[10px] sm:text-xs font-bold leading-none">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {errorMsg && (
        <div className="rounded-2xl border border-[#FF8A75]/40 bg-[#FFF1EE] dark:bg-[#3A1F24] px-4 py-3 text-xs text-[#B73E2B] dark:text-[#FFAD9F]">
          {errorMsg}
        </div>
      )}

      <div
        key={step}
        className="rounded-[24px] sm:rounded-[28px] bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 sm:p-8 shadow-card space-y-6 animate-fade-up"
      >
        {step === 0 && (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#E15A44] dark:text-[#FF8A75]">Step 01 · Quick review</p>
              <h2 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">
                Warm up before you speak
              </h2>
            </div>
            {state.recurringMistakes[0] && (
              <div className="rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-5 space-y-1.5">
                <p className="text-xs font-bold text-[#C94834] dark:text-[#FF9E8D]">{state.recurringMistakes[0].pattern}</p>
                <p className="text-sm text-slate-500 line-through">“{state.recurringMistakes[0].exampleBad}”</p>
                <p className="text-base font-bold text-[#151B35] dark:text-white">“{state.recurringMistakes[0].exampleBetter}”</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{state.recurringMistakes[0].explanation}</p>
              </div>
            )}
            <div className="rounded-2xl bg-[#F0FBD4]/70 dark:bg-[#233217] p-4">
              <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">Power phrase for today</p>
              <p className="mt-1 text-lg font-bold text-[#151B35] dark:text-white">
                {targetVocab.expression} <span className="text-sm font-normal text-slate-600 dark:text-slate-300">· {targetVocab.meaningEs}</span>
              </p>
            </div>
            <button
              onClick={() => setStep(1)}
              className="min-h-[48px] px-7 rounded-2xl bg-[#4567F5] text-white text-sm font-bold inline-flex items-center gap-2 shadow-glow-blue cursor-pointer btn-press"
            >
              Start listening challenge <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">
                Step 02 · Listening · {listening.accent}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">{listening.title}</h2>
            </div>

            <button
              onClick={() => speakWithGeminiOrBrowser(listenLine, { accent: listening.accent })}
              className="min-h-[46px] px-6 rounded-2xl bg-[#151B35] text-white text-sm font-bold inline-flex items-center gap-3 cursor-pointer btn-press"
            >
              <Volume2 className="w-4 h-4 text-[#C7F36B]" /> Play clip <AudioWaveform active={false} bars={8} tone="lime" height={16} />
            </button>

            <div className="space-y-2.5">
              <p className="text-sm font-bold text-[#151B35] dark:text-white">{listenQ.prompt}</p>
              {listenQ.options.map((opt, idx) => (
                <button
                  key={idx}
                  onClick={() => setListenAnswer(idx)}
                  className={`w-full text-left px-4 py-3.5 rounded-2xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                    listenAnswer === null
                      ? 'border-slate-200 dark:border-white/10 hover:bg-[#F7F8FC] dark:hover:bg-white/5'
                      : idx === listenQ.correctIndex
                      ? 'border-[#2F9E44] bg-[#F0FBD4]/70 dark:bg-[#243817] font-semibold'
                      : idx === listenAnswer
                      ? 'border-[#FF8A75] bg-[#FFF1EE] dark:bg-[#3A1F24]'
                      : 'border-slate-200 dark:border-white/5 opacity-60'
                  }`}
                >
                  {opt}
                </button>
              ))}
              {listenAnswer !== null && <p className="text-xs text-slate-600 dark:text-slate-400">{listenQ.explanation}</p>}
            </div>

            <button
              onClick={() => {
                stopAllAudio();
                setStep(2);
              }}
              className="min-h-[48px] px-7 rounded-2xl bg-gradient-to-r from-[#8067F8] to-[#4567F5] text-white text-sm font-bold inline-flex items-center gap-2 shadow-glow-violet cursor-pointer btn-press"
            >
              Enter Speaking Arena <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#8067F8] dark:text-[#B5A4FF]">
                Step 03 · Speaking arena · {challenge.level}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">{challenge.title}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{challenge.prompt}</p>
            </div>

            <div className="rounded-3xl bg-[#151B35] text-white p-6 flex flex-col items-center gap-3">
              <div className="relative">
                {isRecording && <span className="absolute inset-0 rounded-full bg-[#8067F8] animate-mic-ripple" />}
                <button
                  onClick={toggleMic}
                  disabled={isWorking}
                  className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center cursor-pointer btn-press ${
                    isRecording ? 'bg-[#FF8A75] text-[#151B35]' : 'bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white shadow-glow-violet'
                  }`}
                >
                  {isWorking ? <Loader2 className="w-6 h-6 animate-spin" /> : isRecording ? <Square className="w-6 h-6 fill-current" /> : <Mic className="w-7 h-7" />}
                </button>
              </div>
              <AudioWaveform active={isRecording} bars={14} tone="lime" height={22} />
              <p className="text-xs text-slate-300">
                {isWorking ? 'Analyzing your voice…' : isRecording ? 'Tap to finish & get coaching' : 'Tap microphone to speak'}
              </p>
            </div>

            <textarea
              rows={3}
              value={speakTranscript}
              onChange={(e) => setSpeakTranscript(e.target.value)}
              placeholder="Or type your answer here for structured feedback…"
              className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 text-sm text-[#151B35] dark:text-white"
            />

            {!speechReport && speakTranscript.trim().length >= 10 && (
              <button
                onClick={handleAnalyzeTyped}
                disabled={isWorking}
                className="min-h-[42px] px-5 rounded-xl bg-[#151B35] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {isWorking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Analyze response
              </button>
            )}

            {speechReport && (
              <SpeechReportCard
                report={speechReport}
                accent={state.preferredAccent}
                onSaveExpression={onSaveExpression}
              />
            )}

            <button
              onClick={() => setStep(3)}
              className="min-h-[48px] px-7 rounded-2xl bg-[#C7F36B] text-[#151B35] text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
            >
              Continue to vocabulary boost <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {step === 3 && (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">Step 04 · Vocabulary boost</p>
              <h2 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">
                Use “{targetVocab.expression}”
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {targetVocab.meaningEs} — {targetVocab.productionPrompt}
              </p>
            </div>
            <textarea
              rows={3}
              value={vocabSentence}
              onChange={(e) => setVocabSentence(e.target.value)}
              placeholder={`Write one realistic sentence using "${targetVocab.expression}"…`}
              className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 text-sm text-[#151B35] dark:text-white"
            />
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleCheckVocab}
                disabled={isWorking || vocabSentence.trim().length < 8}
                className="min-h-[44px] px-5 rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] text-[#5A3FE0] dark:text-[#C5B9FF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                {isWorking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Check usage
              </button>
              <button
                onClick={() => setStep(4)}
                className="min-h-[44px] px-6 rounded-2xl bg-[#C7F36B] text-[#151B35] text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
              >
                Complete mission <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {vocabEval && (
              <div className="rounded-2xl bg-[#F0FBD4]/70 dark:bg-[#233217] p-4 space-y-1 text-xs animate-xp-pop">
                <p className="font-bold text-[#1D3500] dark:text-[#C7F36B]">
                  {vocabEval.isCorrect ? 'Natural usage!' : 'Refinement suggested'}
                </p>
                <p className="text-slate-700 dark:text-slate-200">{vocabEval.feedback}</p>
                <p className="font-semibold text-[#4567F5] dark:text-[#86A0FF]">Try: “{vocabEval.naturalUpgrade}”</p>
              </div>
            )}
          </>
        )}

        {step === 4 && (() => {
          const alreadyCompleted =
            state.completedDays.includes(plan.day) || (state.rewardedKeys || []).includes(`daily:${plan.day}`);
          const nextPlan = FOURTEEN_DAY_PLAN[(state.currentDayIndex + 1) % FOURTEEN_DAY_PLAN.length];
          const todayExprs = plan.vocabIds
            .map((id) => state.vocab.find((v) => v.id === id))
            .filter((v): v is VocabItem => Boolean(v));
          const mistakesToRemember =
            speechReport && speechReport.mainMistakes.length > 0
              ? speechReport.mainMistakes.slice(0, 3).map((m) => ({
                  label: m.category,
                  bad: m.whatYouSaid,
                  better: m.better,
                }))
              : state.recurringMistakes.slice(0, 2).map((rm) => ({
                  label: rm.pattern,
                  bad: rm.exampleBad,
                  better: rm.exampleBetter,
                }));

          return (
            <div className="relative space-y-6 py-4 animate-xp-pop overflow-hidden">
              {/* Lightweight CSS celebration burst */}
              <div className="pointer-events-none absolute left-1/2 top-12 w-0 h-0" aria-hidden="true">
                {[
                  { tx: '-74px', ty: '-48px', rot: '45deg', c: '#C7F36B' },
                  { tx: '70px', ty: '-52px', rot: '-40deg', c: '#8067F8' },
                  { tx: '-46px', ty: '-70px', rot: '110deg', c: '#FF8A75' },
                  { tx: '44px', ty: '-72px', rot: '-90deg', c: '#4567F5' },
                  { tx: '-94px', ty: '-8px', rot: '70deg', c: '#4567F5' },
                  { tx: '94px', ty: '-10px', rot: '-65deg', c: '#C7F36B' },
                ].map((dot, idx) => (
                  <span
                    key={idx}
                    className="absolute w-2.5 h-2.5 rounded-sm animate-confetti"
                    style={
                      {
                        backgroundColor: dot.c,
                        '--tx': dot.tx,
                        '--ty': dot.ty,
                        '--rot': dot.rot,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>

              <div className="text-center space-y-2.5 relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-[#C7F36B] text-[#151B35] flex items-center justify-center mx-auto shadow-lg">
                  <Check className="w-7 h-7" strokeWidth={2.8} />
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#151B35] dark:text-white">
                  Great work, {state.name}!
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Plan day {plan.day} of 14 completed · {state.streakDays}-day streak
                </p>
              </div>

              {/* Crisp Real Metrics Row */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-[#EBF0FF] dark:bg-[#172554] p-3">
                  <p className="font-display text-lg sm:text-xl font-bold text-[#151B35] dark:text-white tabular-nums">
                    {allocation.total}m
                  </p>
                  <p className="text-[11px] font-semibold text-[#2E4FD4] dark:text-[#9CB3FF]">Practice</p>
                </div>
                <div className="rounded-2xl bg-[#F0FBD4] dark:bg-[#233217] p-3">
                  <p className="font-display text-lg sm:text-xl font-bold text-[#151B35] dark:text-white tabular-nums">
                    5/5
                  </p>
                  <p className="text-[11px] font-semibold text-[#3B6200] dark:text-[#C7F36B]">Activities</p>
                </div>
                <div className="rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] p-3">
                  <p className="font-display text-lg sm:text-xl font-bold text-[#151B35] dark:text-white tabular-nums">
                    {alreadyCompleted ? '0' : '+120'}
                  </p>
                  <p className="text-[11px] font-semibold text-[#5A3FE0] dark:text-[#C5B9FF]">
                    {alreadyCompleted ? 'Replay XP' : 'XP earned'}
                  </p>
                </div>
              </div>

              {/* Today you improved */}
              <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-2">
                <p className="text-xs font-bold text-[#151B35] dark:text-white">Today you trained</p>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="px-2.5 py-1 rounded-lg bg-[#EBF0FF] text-[#2E4FD4] dark:bg-[#172554] dark:text-[#9CB3FF]">
                    Listening comprehension ({allocation.listeningMin}m)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#EFEDFF] text-[#5A3FE0] dark:bg-[#231F4D] dark:text-[#C5B9FF]">
                    Spontaneous speaking ({allocation.speakingMin}m)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#F0FBD4] text-[#3B6200] dark:bg-[#233217] dark:text-[#C7F36B]">
                    Natural expressions ({allocation.vocabMin}m)
                  </span>
                </div>
              </div>

              {/* New Expressions from Today */}
              {todayExprs.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">
                    Expressions from today’s session
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-white/8 rounded-2xl border border-slate-200/70 dark:border-white/8 px-4">
                    {todayExprs.map((v) => (
                      <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#151B35] dark:text-white truncate">{v.expression}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{v.meaningEs}</p>
                        </div>
                        <button
                          onClick={() => speakWithGeminiOrBrowser(v.expression, { accent: state.preferredAccent })}
                          className="p-2 rounded-xl bg-[#EBF0FF] dark:bg-[#1E2A5C] text-[#4567F5] dark:text-[#86A0FF] cursor-pointer shrink-0"
                          aria-label={`Pronounce ${v.expression}`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mistakes to Remember */}
              {mistakesToRemember.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#D94D38] dark:text-[#FF9E8D]">Mistakes to remember</p>
                  <div className="space-y-2">
                    {mistakesToRemember.map((m, idx) => (
                      <div key={idx} className="rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-3.5 space-y-0.5 text-xs">
                        <p className="font-bold text-[#C94834] dark:text-[#FF9E8D]">{m.label}</p>
                        <p className="text-slate-600 dark:text-slate-300 line-through">“{m.bad}”</p>
                        <p className="font-bold text-[#151B35] dark:text-white">“{m.better}”</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tomorrow's Recommendation */}
              <div className="rounded-2xl bg-[#151B35] text-white p-4 space-y-1">
                <p className="text-[11px] font-bold text-[#C7F36B]">
                  Tomorrow’s focus · Plan day {nextPlan.day}
                </p>
                <p className="font-display text-base font-bold leading-snug">{nextPlan.title}</p>
                <p className="text-xs text-slate-300 leading-snug">{nextPlan.focusNote}</p>
              </div>

              <button
                onClick={() => onFinishSession(plan.day, allocation.total, plan.title)}
                className="w-full min-h-[48px] px-8 rounded-2xl bg-[#C7F36B] hover:bg-[#D4F982] text-[#151B35] text-sm font-bold shadow-lg cursor-pointer btn-press"
              >
                {alreadyCompleted ? 'Back to dashboard' : 'Save progress & return home'}
              </button>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
