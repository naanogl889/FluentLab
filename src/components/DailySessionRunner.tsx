import { type CSSProperties, useRef, useState } from 'react';
import { ArrowRight, Check, Loader2, Mic, Square, Volume2, X } from 'lucide-react';
import { type SpeechAnalysisReport, type UserState, type VocabItem } from '../types';
import { FOURTEEN_DAY_PLAN } from '../data/plan';
import { LISTENING_EXERCISES } from '../data/listening';
import { SPEAKING_CHALLENGES } from '../data/speaking';
import { analyzeSpeech, evaluateProducedSentence, transcribeAudio } from '../lib/api';
import { blobToBase64, getSupportedAudioMimeType, speakWithGeminiOrBrowser, stopAllAudio } from '../lib/audio';
import { getAdaptiveSessionPlan } from '../lib/sm2';
import { SpeechReportCard } from './SpeechReportCard';
import { AudioWaveform } from './AudioWaveform';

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

  const recorderRef = useRef<MediaRecorder | null>(null);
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
      const rec = recorderRef.current;
      const dur = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
      rec.onstop = async () => {
        const mime = rec.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        rec.stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        setIsWorking(true);
        try {
          const base64 = await blobToBase64(blob);
          setAudioData({ base64, mime });
          const { transcript } = await transcribeAudio(base64, mime);
          setSpeakTranscript(transcript);
          if (transcript.trim()) {
            const report = await analyzeSpeech({
              transcript,
              prompt: challenge.prompt,
              mode: 'daily_session',
              durationSeconds: dur,
              audioBase64: base64,
              audioMimeType: mime,
              level: state.currentLevel,
            });
            setSpeechReport(report);
            onSaveReport(report);
          }
        } catch (e) {
          setErrorMsg((e as Error).message);
        } finally {
          setIsWorking(false);
        }
      };
      rec.stop();
      return;
    }

    try {
      stopAllAudio();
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
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] tabular-nums">
            Day {plan.day} mission · {allocation.total} min
          </p>
          <h1 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">{plan.title}</h1>
        </div>
        <button
          onClick={() => {
            stopAllAudio();
            onExit();
          }}
          className="w-10 h-10 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
          aria-label="Exit session"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Colorful Segmented Progress Bar */}
      <div className="grid grid-cols-5 gap-2">
        {steps.map((s, idx) => (
          <div key={s.label} className="space-y-1.5">
            <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div className={`h-full transition-all duration-500 ${idx <= step ? s.color : ''}`} style={{ width: idx <= step ? '100%' : '0%' }} />
            </div>
            <p className={`text-[11px] font-bold truncate ${idx === step ? 'text-[#151B35] dark:text-white' : 'text-slate-400'}`}>
              {s.label}
            </p>
          </div>
        ))}
      </div>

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

        {step === 4 && (
          <div className="relative text-center space-y-5 py-8 animate-xp-pop overflow-hidden">
            {/* Lightweight CSS celebration burst */}
            <div className="pointer-events-none absolute left-1/2 top-16 w-0 h-0" aria-hidden="true">
              {[
                { tx: '-68px', ty: '-52px', rot: '45deg', c: '#C7F36B' },
                { tx: '64px', ty: '-56px', rot: '-40deg', c: '#8067F8' },
                { tx: '-42px', ty: '-74px', rot: '110deg', c: '#FF8A75' },
                { tx: '40px', ty: '-76px', rot: '-90deg', c: '#4567F5' },
                { tx: '-88px', ty: '-12px', rot: '70deg', c: '#4567F5' },
                { tx: '88px', ty: '-14px', rot: '-65deg', c: '#C7F36B' },
                { tx: '-16px', ty: '-88px', rot: '140deg', c: '#8067F8' },
                { tx: '18px', ty: '-84px', rot: '-130deg', c: '#FF8A75' },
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
            <div className="relative z-10 w-16 h-16 rounded-3xl bg-[#C7F36B] text-[#151B35] flex items-center justify-center mx-auto shadow-lg">
              <Check className="w-8 h-8" strokeWidth={2.8} />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-3xl font-bold text-[#151B35] dark:text-white">Mission complete!</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Day {plan.day} ({allocation.total} min) is saved and your next focus is ready.
              </p>
            </div>
            <p className="inline-block font-mono text-sm font-bold bg-[#EFEDFF] dark:bg-[#231F4D] text-[#6A4DF2] dark:text-[#C5B9FF] px-4 py-1.5 rounded-xl tabular-nums">
              +120 XP · {state.streakDays}-day streak
            </p>
            <div>
              <button
                onClick={() => onFinishSession(plan.day, allocation.total, plan.title)}
                className="min-h-[48px] px-8 rounded-2xl bg-gradient-to-r from-[#4567F5] to-[#8067F8] text-white text-sm font-bold shadow-glow-blue cursor-pointer btn-press"
              >
                Back to dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
