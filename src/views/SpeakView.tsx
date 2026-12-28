import { useEffect, useRef, useState } from 'react';
import { Reveal, Watermark } from '../components/design';
import {
  Flame,
  Loader2,
  MessageCircle,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Swords,
  Theater,
  Volume2,
  Wand2,
  Waves,
} from 'lucide-react';
import {
  type EnglishAccent,
  type RoleplayScenario,
  type SpeakingChallenge,
  type SpeechAnalysisReport,
  type UserState,
  type VocabItem,
  type VoicePreferences,
} from '../types';
import { ROLEPLAY_SCENARIOS, SHADOWING_CLIPS, SPEAKING_CHALLENGES } from '../data/speaking';
import {
  analyzeSpeech,
  generateFreshChallenge,
  sendChatTurn,
} from '../lib/api';
import {
  blobToBase64,
  formatSpeechRecognitionError,
  getBrowserSpeechRecognition,
  getSupportedAudioMimeType,
  isSpeechRecognitionSupported,
  speakWithGeminiOrBrowser,
  stopAllAudio,
} from '../lib/audio';
import { SpeechReportCard } from '../components/SpeechReportCard';
import { AudioWaveform } from '../components/AudioWaveform';
import { CoachOrb, type CoachState } from '../components/coach';
import { VoiceSettingsControl } from '../components/VoiceSettingsControl';

const ACCENTS: EnglishAccent[] = [
  'British English',
  'American English',
  'Australian English',
  'Irish English',
  'Scottish English',
];

const CONVERSATION_TOPICS = [
  'Casual conversation with a native speaker',
  'Discussing technology, AI, and society',
  'Job interview: leadership and trade-offs',
  'Debating remote work vs. office culture',
  'Economics, inflation, and everyday life',
  'Talking about travel and cultural nuance',
  'Negotiating a complex project deadline',
  'Storytelling: a risk worth taking',
];

const DEBATE_TOPICS = [
  'Four-day workweek: genuine productivity boost or wishful thinking?',
  'Should historic cities cap tourist numbers sharply?',
  'Does AI threaten or amplify human creativity?',
  'Are traditional university degrees losing their economic value?',
  'Should governments tax extreme wealth far more aggressively?',
];

type SpeakMode = 'conversation' | 'challenge' | 'roleplay' | 'debate' | 'shadowing';

interface SpeakViewProps {
  state: UserState;
  initialMode?: string;
  onSaveReport: (report: SpeechAnalysisReport) => void;
  onSaveExpression: (item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => void;
  onChangeAccent: (accent: EnglishAccent) => void;
  onUpdateVoicePrefs: (patch: Partial<VoicePreferences>) => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function SpeakView({
  state,
  initialMode,
  onSaveReport,
  onSaveExpression,
  onChangeAccent,
  onUpdateVoicePrefs,
}: SpeakViewProps) {
  const voicePrefs: VoicePreferences = state.voicePrefs || {
    selectedVoiceURI: '',
    speechRate: 1.0,
    preferOnDeviceRecognition: true,
  };
  const recognitionSupported = isSpeechRecognitionSupported();
  const chatLiveTranscriptRef = useRef('');
  const [mode, setMode] = useState<SpeakMode>(
    initialMode === 'challenge' ||
      initialMode === 'roleplay' ||
      initialMode === 'debate' ||
      initialMode === 'shadowing'
      ? initialMode
      : 'conversation'
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<SpeechAnalysisReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Mode 1: Conversation & Debate
  const [topic, setTopic] = useState(CONVERSATION_TOPICS[0]);
  const [debateTopic, setDebateTopic] = useState(DEBATE_TOPICS[0]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [debateMessages, setDebateMessages] = useState<ChatMessage[]>([]);
  const [typedTurn, setTypedTurn] = useState('');
  const [isTutorThinking, setIsTutorThinking] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Mode 2: Challenge
  const [challenges, setChallenges] = useState<SpeakingChallenge[]>(SPEAKING_CHALLENGES);
  const [selectedChallengeId, setSelectedChallengeId] = useState(SPEAKING_CHALLENGES[0].id);
  const [challengeStage, setChallengeStage] = useState<'pick' | 'prep' | 'speak' | 'review'>('pick');
  const [countdown, setCountdown] = useState(0);
  const [challengeTranscript, setChallengeTranscript] = useState('');
  const [challengeAudio, setChallengeAudio] = useState<{ base64: string; mime: string; url: string } | null>(null);
  const [isGeneratingChallenge, setIsGeneratingChallenge] = useState(false);

  // Mode 3: Roleplay
  const [selectedRoleplay, setSelectedRoleplay] = useState<RoleplayScenario | null>(null);
  const [rpMessages, setRpMessages] = useState<ChatMessage[]>([]);

  // Mode 4: Shadowing
  const [clipIndex, setClipIndex] = useState(0);
  const [shadowRecording, setShadowRecording] = useState<{ base64: string; mime: string; url: string } | null>(null);
  const [shadowRate, setShadowRate] = useState(1.0);

  const activeChallenge = challenges.find((c) => c.id === selectedChallengeId) || challenges[0];
  const activeClip = SHADOWING_CLIPS[clipIndex];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, debateMessages, rpMessages]);

  useEffect(() => {
    return () => {
      stopAllAudio();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  useEffect(() => {
    if (challengeStage !== 'prep' || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [challengeStage, countdown]);

  const startRecording = async (onLiveTranscript?: (text: string) => void) => {
    setErrorMsg(null);
    stopAllAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 500);

      const Recognition = getBrowserSpeechRecognition();
      if (Recognition && onLiveTranscript) {
        try {
          const rec = new Recognition();
          rec.lang = state.preferredAccent.includes('American') ? 'en-US' : 'en-GB';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (event) => {
            let final = '';
            for (let i = 0; i < event.results.length; i++) {
              final += event.results[i][0].transcript + ' ';
            }
            onLiveTranscript(final.trim());
          };
          rec.onerror = (ev) => {
            if (ev?.error && ev.error !== 'aborted') {
              setErrorMsg(formatSpeechRecognitionError(ev.error));
            }
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Optional enhancement
        }
      } else if (!Recognition) {
        setErrorMsg('Live speech recognition is not supported in this browser. Recording stays local for playback — type your answer to get instant €0 coaching.');
      }
    } catch {
      setErrorMsg('Microphone permission denied or unavailable. You can type your response instead.');
    }
  };

  const stopRecording = (): Promise<{ blob: Blob; mimeType: string; durationSec: number } | null> => {
    return new Promise((resolve) => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        setIsRecording(false);
        resolve(null);
        return;
      }
      const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        recorder.stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        mediaRecorderRef.current = null;
        resolve({ blob, mimeType, durationSec });
      };
      recorder.stop();
    });
  };

  const speakReply = async (text: string, accent: string = state.preferredAccent) => {
    setIsPlayingAudio(true);
    await speakWithGeminiOrBrowser(text, {
      accent,
      voiceURI: voicePrefs.selectedVoiceURI,
      rate: voicePrefs.speechRate,
      onStart: () => setIsPlayingAudio(true),
      onEnd: () => setIsPlayingAudio(false),
    });
  };

  const startLiveSession = async (target: 'conversation' | 'debate') => {
    setErrorMsg(null);
    setReport(null);
    if (target === 'debate') setDebateMessages([]);
    else setMessages([]);
    setIsTutorThinking(true);
    try {
      const { reply } = await sendChatTurn({
        messages: [],
        scenario: target === 'debate' ? debateTopic : topic,
        accent: state.preferredAccent,
        level: state.currentLevel,
        mode: target === 'debate' ? 'debate' : 'conversation',
        roleplayRole:
          target === 'debate'
            ? 'A sharp, respectful debate sparring partner who takes the opposing stance politely and pushes for stronger arguments and nuance.'
            : undefined,
        userWeaknesses: state.recurringMistakes.map((m) => m.pattern).slice(0, 2),
      });
      if (target === 'debate') setDebateMessages([{ role: 'assistant', text: reply }]);
      else setMessages([{ role: 'assistant', text: reply }]);
      if (autoSpeak) void speakReply(reply);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsTutorThinking(false);
    }
  };

  const sendTurn = async (userText: string, channel: 'conversation' | 'debate' | 'roleplay') => {
    const clean = userText.trim();
    if (!clean) return;
    setErrorMsg(null);
    const current = channel === 'roleplay' ? rpMessages : channel === 'debate' ? debateMessages : messages;
    const updated: ChatMessage[] = [...current, { role: 'user', text: clean }];
    if (channel === 'roleplay') setRpMessages(updated);
    else if (channel === 'debate') setDebateMessages(updated);
    else setMessages(updated);
    setTypedTurn('');
    setIsTutorThinking(true);
    try {
      const { reply } = await sendChatTurn({
        messages: updated,
        scenario:
          channel === 'roleplay' && selectedRoleplay
            ? `${selectedRoleplay.title} — ${selectedRoleplay.setting}`
            : channel === 'debate'
            ? debateTopic
            : topic,
        accent: channel === 'roleplay' && selectedRoleplay ? selectedRoleplay.accent : state.preferredAccent,
        level: state.currentLevel,
        mode: channel,
        roleplayRole:
          channel === 'roleplay' && selectedRoleplay
            ? selectedRoleplay.aiRole
            : channel === 'debate'
            ? 'A witty, intellectually honest debate partner who challenges weak claims and values nuanced concessions.'
            : undefined,
        roleplayScenario: channel === 'roleplay' ? selectedRoleplay : null,
        userWeaknesses: state.recurringMistakes.map((m) => m.pattern).slice(0, 2),
      });
      const next: ChatMessage[] = [...updated, { role: 'assistant', text: reply }];
      if (channel === 'roleplay') setRpMessages(next);
      else if (channel === 'debate') setDebateMessages(next);
      else setMessages(next);
      if (autoSpeak) {
        void speakReply(reply, channel === 'roleplay' && selectedRoleplay ? selectedRoleplay.accent : state.preferredAccent);
      }
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsTutorThinking(false);
    }
  };

  const toggleChatMic = async (channel: 'conversation' | 'debate' | 'roleplay') => {
    if (isRecording) {
      const recorded = await stopRecording();
      if (!recorded) return;
      const transcript = chatLiveTranscriptRef.current.trim();
      chatLiveTranscriptRef.current = '';
      if (transcript) {
        await sendTurn(transcript, channel);
      } else {
        setErrorMsg(
          recognitionSupported
            ? 'No words were transcribed. Try speaking a bit closer to the mic, or type your reply below.'
            : 'This browser does not provide built-in live speech-to-text. Please type your reply below (€0 local mode).'
        );
      }
    } else {
      chatLiveTranscriptRef.current = '';
      await startRecording((live) => {
        chatLiveTranscriptRef.current = live;
        setTypedTurn(live);
      });
    }
  };

  const analyzeChat = async (channel: 'conversation' | 'debate' | 'roleplay') => {
    const list = channel === 'roleplay' ? rpMessages : channel === 'debate' ? debateMessages : messages;
    const userTurns = list.filter((m) => m.role === 'user').map((m) => m.text).join(' ');
    if (!userTurns.trim()) {
      setErrorMsg('Complete at least one turn before requesting feedback.');
      return;
    }
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await analyzeSpeech({
        transcript: userTurns,
        prompt:
          channel === 'roleplay' && selectedRoleplay
            ? selectedRoleplay.title
            : channel === 'debate'
            ? debateTopic
            : topic,
        mode: channel,
        durationSeconds: list.filter((m) => m.role === 'user').length * 20,
        level: state.currentLevel,
      });
      setReport(res);
      onSaveReport(res);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleChallengeMic = async () => {
    if (isRecording) {
      const recorded = await stopRecording();
      if (!recorded) return;
      const base64 = await blobToBase64(recorded.blob);
      const url = URL.createObjectURL(recorded.blob);
      setChallengeAudio({ base64, mime: recorded.mimeType, url });
      setChallengeStage('review');
      setIsTranscribing(false);
    } else {
      setChallengeStage('speak');
      setChallengeAudio(null);
      await startRecording((live) => setChallengeTranscript(live));
    }
  };

  const analyzeChallenge = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await analyzeSpeech({
        transcript: challengeTranscript,
        prompt: activeChallenge.prompt,
        mode: 'speaking_challenge',
        durationSeconds: recordSeconds || activeChallenge.speakSeconds,
        audioBase64: challengeAudio?.base64,
        audioMimeType: challengeAudio?.mime,
        level: state.currentLevel,
      });
      setReport(res);
      onSaveReport(res);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const generateChallenge = async () => {
    setIsGeneratingChallenge(true);
    setErrorMsg(null);
    try {
      const fresh = await generateFreshChallenge({
        topic: 'business, society, or modern technology',
        level: state.targetLevel,
        weaknesses: state.recurringMistakes.map((m) => m.pattern).slice(0, 2),
      });
      const item: SpeakingChallenge = {
        id: `sc-gen-${Date.now()}`,
        title: fresh.title,
        category: fresh.category,
        level: (fresh.level as SpeakingChallenge['level']) || 'C1',
        prompt: fresh.prompt,
        prepSeconds: fresh.prepSeconds || 45,
        speakSeconds: fresh.speakSeconds || 90,
        targetExpressions: fresh.targetExpressions || [],
        guidingAngles: fresh.guidingAngles || [],
      };
      setChallenges((prev) => [item, ...prev]);
      setSelectedChallengeId(item.id);
      setChallengeStage('pick');
      setReport(null);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsGeneratingChallenge(false);
    }
  };

  const toggleShadowMic = async () => {
    if (isRecording) {
      const recorded = await stopRecording();
      if (!recorded) return;
      const base64 = await blobToBase64(recorded.blob);
      const url = URL.createObjectURL(recorded.blob);
      setShadowRecording({ base64, mime: recorded.mimeType, url });
    } else {
      setShadowRecording(null);
      setReport(null);
      await startRecording();
    }
  };

  const analyzeShadow = async () => {
    if (!shadowRecording) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await analyzeSpeech({
        transcript: activeClip.transcript,
        prompt: `Shadowing target: "${activeClip.transcript}"`,
        mode: 'shadowing',
        durationSeconds: recordSeconds || 6,
        audioBase64: shadowRecording.base64,
        audioMimeType: shadowRecording.mime,
        level: state.currentLevel,
      });
      setReport(res);
      onSaveReport(res);
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const modeCards: Array<{
    id: SpeakMode;
    title: string;
    desc: string;
    icon: typeof Mic;
    activeClass: string;
  }> = [
    {
      id: 'conversation',
      title: 'AI Conversation',
      desc: 'Free live dialogue',
      icon: MessageCircle,
      activeClass: 'from-[#8067F8] to-[#5B4CE6]',
    },
    {
      id: 'challenge',
      title: 'Daily Challenge',
      desc: '30 timed prompts',
      icon: Flame,
      activeClass: 'from-[#FF8A75] to-[#EB6350]',
    },
    {
      id: 'roleplay',
      title: 'Roleplay',
      desc: '20 real scenarios',
      icon: Theater,
      activeClass: 'from-[#4567F5] to-[#2F4AD8]',
    },
    {
      id: 'debate',
      title: 'Debate Room',
      desc: 'Argue & persuade',
      icon: Swords,
      activeClass: 'from-[#151B35] to-[#3B3078]',
    },
    {
      id: 'shadowing',
      title: 'Shadowing Studio',
      desc: 'Rhythm & accent',
      icon: Waves,
      activeClass: 'from-[#2F9E44] to-[#1D7A32]',
    },
  ];

  const isLiveChannel = mode === 'conversation' || mode === 'debate';
  const coachState: CoachState = isRecording
    ? 'listening'
    : isTutorThinking || isTranscribing || isAnalyzing
      ? 'thinking'
      : isPlayingAudio
        ? 'speaking'
        : report
          ? 'celebrate'
          : 'idle';
  const coachLine = isRecording
    ? `Listening to you · ${recordSeconds}s`
    : isTutorThinking
      ? 'Thinking of a natural reply…'
      : isTranscribing
        ? 'Transcribing your voice…'
        : isPlayingAudio
          ? 'Your partner is speaking'
          : report
            ? 'Analysis ready below'
            : 'Ready when you are';
  const liveMessages = mode === 'debate' ? debateMessages : messages;
  const activeChannel: 'conversation' | 'debate' = mode === 'debate' ? 'debate' : 'conversation';

  return (
    <div className="relative space-y-5 sm:space-y-6 min-w-0">
      <Watermark word="SPEAK" />
      {/* Immersive Arena Header with Prominent Live Voice Partner Entry */}
      <section className="rounded-[28px] bg-[#151B35] dot-grid text-white p-5 sm:p-8 shadow-hero overflow-hidden relative">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C7F36B]">03 / Speak · Live AI voice coaching</p>
            <h1 className="font-display text-[44px] sm:text-6xl font-extrabold tracking-[-0.02em] leading-[1.02]">
              Think out loud. Sound natural.
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100/85 leading-snug">
              Speak spontaneously across five modes with real voice transcription, natural replies, and post-session feedback.
            </p>
          </div>

          <div className="flex flex-col items-center sm:items-end gap-2.5 shrink-0">
            <CoachOrb state={coachState} size={104} />
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C7F36B] tabular-nums" aria-live="polite">{coachLine}</p>
            <button
              onClick={() => {
                setMode('conversation');
                setReport(null);
                setErrorMsg(null);
                if (messages.length === 0) void startLiveSession('conversation');
              }}
              className="cta-primary min-h-[52px] px-6 rounded-full bg-[#C7F36B] hover:bg-[#D4F982] text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-4 h-4 shrink-0" />
              Start 3-min AI voice chat
            </button>
            <div className="hidden sm:flex items-center gap-2.5">
              <AudioWaveform active={isRecording || isPlayingAudio} bars={14} tone="lime" height={20} />
              <span className="text-[11px] font-mono text-indigo-200 tabular-nums">
                {isRecording ? `Listening · ${recordSeconds}s` : isPlayingAudio ? 'Tutor speaking' : state.preferredAccent}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Mode Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {modeCards.map((card) => {
          const Icon = card.icon;
          const active = mode === card.id;
          return (
            <button
              key={card.id}
              onClick={() => {
                setMode(card.id);
                setReport(null);
                setErrorMsg(null);
                stopAllAudio();
              }}
              className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all cursor-pointer card-lift ${
                active
                  ? `bg-gradient-to-br ${card.activeClass} text-white shadow-glow-violet`
                  : 'bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 text-[#151B35] dark:text-white shadow-card'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${
                  active ? 'bg-white/20 text-white' : 'bg-[#EFEDFF] dark:bg-[#242052] text-[#6A4DF2] dark:text-[#B5A4FF]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-[13px] sm:text-sm font-bold leading-snug">{card.title}</p>
              <p className={`text-[11px] mt-0.5 leading-snug ${active ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                {card.desc}
              </p>
            </button>
          );
        })}
      </div>

      <VoiceSettingsControl
        voicePrefs={voicePrefs}
        accent={state.preferredAccent}
        onChange={onUpdateVoicePrefs}
        showPlaybackControls
        compact
      />

      {errorMsg && (
        <div className="rounded-2xl border border-[#FF8A75]/40 bg-[#FFF1EE] dark:bg-[#3A1F24] px-4 py-3 text-xs font-medium text-[#B73E2B] dark:text-[#FFAD9F]">
          {errorMsg}
        </div>
      )}

      {report && (
        <SpeechReportCard
          report={report}
          accent={state.preferredAccent}
          voiceURI={voicePrefs.selectedVoiceURI}
          speechRate={voicePrefs.speechRate}
          onSaveExpression={onSaveExpression}
          onClose={() => setReport(null)}
        />
      )}

      {/* MODES 1 & 4: AI CONVERSATION & DEBATE ROOM */}
      {isLiveChannel && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* Voice Arena Central Stage (Deep Navy) */}
          <div className="lg:col-span-8 rounded-[24px] sm:rounded-[28px] bg-[#151B35] text-white overflow-hidden shadow-hero flex flex-col min-h-[430px] sm:min-h-[500px]">
            {/* Top Bar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#B5A4FF]">
                  {mode === 'debate' ? 'Debate Room · Persuasion & rebuttal' : 'Live AI Partner · No interruptions'}
                </p>
                <p className="text-sm font-semibold text-white truncate">
                  {mode === 'debate' ? debateTopic : topic}
                </p>
              </div>
              {liveMessages.some((m) => m.role === 'user') && (
                <button
                  onClick={() => analyzeChat(activeChannel)}
                  disabled={isAnalyzing}
                  className="min-h-[36px] px-3.5 rounded-xl bg-[#C7F36B] text-[#151B35] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer btn-press disabled:opacity-50"
                >
                  {isAnalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Finish & analyze
                </button>
              )}
            </div>

            {/* Transcript stream */}
            <div className="flex-1 p-5 space-y-3.5 overflow-y-auto max-h-[320px]">
              {liveMessages.length === 0 ? (
                <div className="h-full min-h-[210px] flex flex-col items-center justify-center text-center space-y-3 px-4">
                  <CoachOrb state={coachState} size={118} />
                  <p className="font-display text-xl font-bold text-white">
                    {mode === 'debate' ? 'Ready to defend your stance?' : 'Step into the conversation'}
                  </p>
                  <p className="text-xs text-slate-300 max-w-sm leading-relaxed">
                    Tap <span className="text-[#C7F36B] font-semibold">Start voice session</span> to hear your partner open the discussion in {state.preferredAccent}.
                  </p>
                </div>
              ) : (
                liveMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white'
                          : 'bg-white/10 text-slate-100'
                      }`}
                    >
                      <p>{m.text}</p>
                      {m.role === 'assistant' && (
                        <button
                          onClick={() => speakReply(m.text)}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#C7F36B] hover:underline cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> Replay
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
              {(isTutorThinking || isTranscribing) && (
                <div className="inline-flex items-center gap-2 text-xs text-[#C7F36B]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {isTranscribing ? 'Transcribing your voice…' : 'Partner is thinking…'}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Central Big Animated Mic Dock */}
            <div className="p-5 border-t border-white/10 bg-[#10152B] space-y-4">
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  {isRecording && (
                    <span className="absolute inset-0 rounded-full bg-[#8067F8] animate-mic-ripple pointer-events-none" />
                  )}
                  <button
                    onClick={() => toggleChatMic(activeChannel)}
                    disabled={isTutorThinking || isTranscribing}
                    className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer btn-press disabled:opacity-50 ${
                      isRecording
                        ? 'bg-[#FF8A75] text-[#151B35] shadow-lg'
                        : 'bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white shadow-glow-violet'
                    }`}
                    aria-label={isRecording ? 'Stop recording' : 'Start speaking'}
                  >
                    {isRecording ? <Square className="w-6 h-6 fill-current" /> : <Mic className="w-7 h-7" />}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <AudioWaveform active={isRecording || isPlayingAudio} bars={12} tone="violet" height={18} />
                  <span className="text-xs font-medium text-slate-300 tabular-nums">
                    {isRecording ? `Recording ${recordSeconds}s — tap to send` : 'Tap microphone to speak'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={typedTurn}
                  onChange={(e) => setTypedTurn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendTurn(typedTurn, activeChannel);
                    }
                  }}
                  placeholder="Or type your reply in English…"
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#8067F8]"
                />
                <button
                  onClick={() => sendTurn(typedTurn, activeChannel)}
                  disabled={!typedTurn.trim() || isTutorThinking}
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-[#4567F5] hover:bg-[#5777FA] text-white flex items-center justify-center cursor-pointer disabled:opacity-40 btn-press"
                  aria-label="Send turn"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Setup Card */}
          <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 shadow-card space-y-4">
            <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">
              {mode === 'debate' ? 'Choose debate motion' : 'Configure session'}
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                {mode === 'debate' ? 'Topic' : 'Conversation topic'}
              </label>
              <select
                value={mode === 'debate' ? debateTopic : topic}
                onChange={(e) => (mode === 'debate' ? setDebateTopic(e.target.value) : setTopic(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
              >
                {(mode === 'debate' ? DEBATE_TOPICS : CONVERSATION_TOPICS).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                Partner accent
              </label>
              <select
                value={state.preferredAccent}
                onChange={(e) => onChangeAccent(e.target.value as EnglishAccent)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
              >
                {ACCENTS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
              <span>Auto-play tutor voice</span>
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(e) => setAutoSpeak(e.target.checked)}
                className="w-4 h-4 accent-[#8067F8]"
              />
            </label>

            <button
              onClick={() => startLiveSession(activeChannel)}
              disabled={isTutorThinking}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-gradient-to-r from-[#8067F8] to-[#4567F5] text-white text-sm font-bold shadow-glow-violet btn-press cursor-pointer disabled:opacity-60"
            >
              {liveMessages.length > 0 ? 'Restart voice session' : 'Start voice session'}
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: DAILY SPEAKING CHALLENGE */}
      {mode === 'challenge' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 shadow-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#E15A44] dark:text-[#FF8A75] tabular-nums">
                {activeChallenge.category} · {activeChallenge.level} · Prep {activeChallenge.prepSeconds}s
              </span>
              <button
                onClick={generateChallenge}
                disabled={isGeneratingChallenge}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#EFEDFF] dark:bg-[#242052] text-[#5A3FE0] dark:text-[#C5B9FF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer btn-press disabled:opacity-50"
              >
                {isGeneratingChallenge ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                Generate AI prompt
              </button>
            </div>

            <h2 className="font-display text-2xl font-bold text-[#151B35] dark:text-white">
              {activeChallenge.title}
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeChallenge.prompt}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4">
              <div>
                <p className="text-xs font-bold text-[#151B35] dark:text-white mb-1">Key angles</p>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {activeChallenge.guidingAngles.map((a) => (
                    <li key={a}>· {a}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-bold text-[#151B35] dark:text-white mb-1">Target phrases</p>
                <p className="text-xs font-medium text-[#6A4DF2] dark:text-[#B5A4FF] leading-relaxed">
                  {activeChallenge.targetExpressions.join(' · ')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {challengeStage === 'pick' && (
                <button
                  onClick={() => {
                    setChallengeStage('prep');
                    setCountdown(activeChallenge.prepSeconds);
                  }}
                  className="min-h-[44px] px-5 rounded-2xl bg-[#EFEDFF] dark:bg-[#242052] text-[#5A3FE0] dark:text-[#C5B9FF] text-sm font-semibold cursor-pointer btn-press"
                >
                  Start {activeChallenge.prepSeconds}s prep
                </button>
              )}
              {challengeStage === 'prep' && (
                <span className="px-4 py-2 rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] font-mono text-sm font-bold text-[#D94D38] dark:text-[#FF8A75] tabular-nums">
                  Prep: {countdown}s
                </span>
              )}
              <button
                onClick={toggleChallengeMic}
                className={`min-h-[46px] px-6 rounded-2xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press ${
                  isRecording
                    ? 'bg-[#FF8A75] text-[#151B35]'
                    : 'bg-gradient-to-r from-[#8067F8] to-[#4567F5] text-white shadow-glow-violet'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
                {isRecording ? `Stop (${recordSeconds}s)` : 'Record answer'}
              </button>
            </div>

            {challengeAudio && <audio controls src={challengeAudio.url} className="w-full h-10" />}

            <textarea
              rows={4}
              value={challengeTranscript}
              onChange={(e) => setChallengeTranscript(e.target.value)}
              placeholder={isTranscribing ? 'Transcribing audio…' : 'Your spoken transcript appears here—or type an answer to analyze.'}
              className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] p-3.5 text-sm text-[#151B35] dark:text-white focus:outline-none focus:border-[#8067F8]"
            />

            <button
              onClick={analyzeChallenge}
              disabled={isAnalyzing || (!challengeAudio && challengeTranscript.trim().length < 10)}
              className="min-h-[46px] px-6 rounded-2xl bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35] text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press disabled:opacity-40"
            >
              {isAnalyzing && <Loader2 className="w-4 h-4 animate-spin" />}
              Analyze speaking performance
            </button>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/8">
              <h3 className="font-display text-sm font-bold text-[#151B35] dark:text-white">
                30+ Challenge Library ({challenges.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[520px] overflow-y-auto">
              {challenges.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => {
                    setSelectedChallengeId(ch.id);
                    setChallengeStage('pick');
                    setChallengeTranscript('');
                    setChallengeAudio(null);
                    setReport(null);
                  }}
                  className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                    ch.id === activeChallenge.id
                      ? 'bg-[#EFEDFF] dark:bg-[#242052]'
                      : 'hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#151B35] dark:text-white">{ch.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {ch.category} · {ch.level}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: ROLEPLAY */}
      {mode === 'roleplay' && (
        <div>
          {!selectedRoleplay ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ROLEPLAY_SCENARIOS.map((rp, idx) => {
                const tint =
                  idx % 3 === 0
                    ? 'bg-[#EFEDFF] dark:bg-[#221F4A] text-[#5A3FE0] dark:text-[#C5B9FF]'
                    : idx % 3 === 1
                    ? 'bg-[#EBF0FF] dark:bg-[#172554] text-[#3553D6] dark:text-[#9CB3FF]'
                    : 'bg-[#FFF1EE] dark:bg-[#3A1F24] text-[#C94834] dark:text-[#FFAD9F]';
                return (
                  <button
                    key={rp.id}
                    onClick={() => {
                      setSelectedRoleplay(rp);
                      setRpMessages([{ role: 'assistant', text: rp.openingLine }]);
                      setReport(null);
                      if (autoSpeak) void speakReply(rp.openingLine, rp.accent);
                    }}
                    className="text-left rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 shadow-card card-lift cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-lg ${tint}`}>
                        {rp.accent} · {rp.level}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#151B35] dark:text-white">{rp.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{rp.objective}</p>
                    </div>
                    <p className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF]">Enter scenario →</p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[28px] bg-[#151B35] text-white overflow-hidden shadow-hero">
              <div className="p-5 border-b border-white/10 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#C7F36B]">
                    {selectedRoleplay.accent} · {selectedRoleplay.setting}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold">{selectedRoleplay.title}</h2>
                  <p className="mt-1 text-xs text-slate-300">
                    Goal: {selectedRoleplay.objective} · Try: {selectedRoleplay.usefulPhrases.join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => analyzeChat('roleplay')}
                    disabled={isAnalyzing || !rpMessages.some((m) => m.role === 'user')}
                    className="min-h-[38px] px-4 rounded-xl bg-[#C7F36B] text-[#151B35] text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {isAnalyzing ? 'Analyzing…' : 'Finish & analyze'}
                  </button>
                  <button
                    onClick={() => {
                      stopAllAudio();
                      setSelectedRoleplay(null);
                      setRpMessages([]);
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/10 text-xs font-semibold text-white cursor-pointer"
                  >
                    All scenarios
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-3.5 max-h-[360px] overflow-y-auto">
                {rpMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === 'user' ? 'bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white' : 'bg-white/10 text-slate-100'
                      }`}
                    >
                      <p>{m.text}</p>
                      {m.role === 'assistant' && (
                        <button
                          onClick={() => speakReply(m.text, selectedRoleplay.accent)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#C7F36B] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> Listen
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <div className="p-4 border-t border-white/10 bg-[#10152B] flex items-center gap-2">
                <button
                  onClick={() => toggleChatMic('roleplay')}
                  disabled={isTutorThinking || isTranscribing}
                  className={`min-h-[44px] px-4 rounded-xl inline-flex items-center gap-2 text-xs font-bold cursor-pointer ${
                    isRecording ? 'bg-[#FF8A75] text-[#151B35]' : 'bg-[#8067F8] text-white'
                  }`}
                >
                  {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
                  {isRecording ? `${recordSeconds}s` : 'Speak'}
                </button>
                <input
                  type="text"
                  value={typedTurn}
                  onChange={(e) => setTypedTurn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void sendTurn(typedTurn, 'roleplay');
                    }
                  }}
                  placeholder="Respond naturally in character…"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#8067F8]"
                />
                <button
                  onClick={() => sendTurn(typedTurn, 'roleplay')}
                  disabled={!typedTurn.trim() || isTutorThinking}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#4567F5] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 5: SHADOWING STUDIO */}
      {mode === 'shadowing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 rounded-[24px] sm:rounded-[28px] bg-[#151B35] text-white p-5 sm:p-7 shadow-hero space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#C7F36B]">
                  {activeClip.accent} · {activeClip.level} · {activeClip.register}
                </p>
                <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold">{activeClip.title}</h2>
              </div>
              <AudioWaveform active={isPlayingAudio || isRecording} bars={14} tone="lime" height={34} />
            </div>

            <div className="rounded-2xl bg-white/10 p-5 space-y-3">
              <p className="text-lg sm:text-xl font-semibold text-white leading-relaxed">
                “{activeClip.transcript}”
              </p>
              <p className="text-xs font-mono text-[#B5A4FF] leading-relaxed">
                {activeClip.stressMarks.replaceAll('**', '')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() =>
                  isPlayingAudio
                    ? stopAllAudio()
                    : speakWithGeminiOrBrowser(activeClip.transcript, {
                        accent: activeClip.accent,
                        rate: shadowRate,
                        onStart: () => setIsPlayingAudio(true),
                        onEnd: () => setIsPlayingAudio(false),
                      })
                }
                className="min-h-[46px] px-5 rounded-2xl bg-[#4567F5] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press"
              >
                {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                {isPlayingAudio ? 'Stop native' : 'Listen native'}
              </button>

              <button
                onClick={() => setShadowRate((r) => (r === 1 ? 0.8 : 1))}
                className="min-h-[46px] px-4 rounded-2xl bg-white/12 text-xs font-mono font-bold text-white cursor-pointer tabular-nums"
              >
                {shadowRate}x
              </button>

              <button
                onClick={toggleShadowMic}
                className={`min-h-[46px] px-5 rounded-2xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer btn-press ${
                  isRecording ? 'bg-[#FF8A75] text-[#151B35]' : 'bg-[#C7F36B] text-[#151B35]'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
                {isRecording ? `Stop (${recordSeconds}s)` : 'Record echo'}
              </button>

              {shadowRecording && (
                <button
                  onClick={() => {
                    setShadowRecording(null);
                    setReport(null);
                  }}
                  className="min-h-[46px] px-3.5 rounded-2xl bg-white/10 text-white cursor-pointer"
                  aria-label="Reset recording"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>

            {shadowRecording && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <audio controls src={shadowRecording.url} className="w-full h-10" />
                <button
                  onClick={analyzeShadow}
                  disabled={isAnalyzing}
                  className="min-h-[42px] px-5 rounded-2xl bg-[#8067F8] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer btn-press disabled:opacity-50"
                >
                  {isAnalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Analyze pronunciation & stress from audio
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300 pt-2 border-t border-white/10">
              <div>
                <p className="font-bold text-white mb-1">Connected speech</p>
                <ul className="space-y-1">
                  {activeClip.connectedSpeechNotes.map((n) => (
                    <li key={n}>· {n}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-bold text-white mb-1">Tip for Spanish speakers</p>
                <p className="leading-relaxed">{activeClip.spanishTip}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/8">
              <h3 className="font-display text-sm font-bold text-[#151B35] dark:text-white">Shadowing clips</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {SHADOWING_CLIPS.map((c, idx) => (
                <button
                  key={c.id}
                  onClick={() => {
                    stopAllAudio();
                    setClipIndex(idx);
                    setShadowRecording(null);
                    setReport(null);
                  }}
                  className={`w-full text-left px-5 py-3.5 cursor-pointer transition-colors ${
                    idx === clipIndex ? 'bg-[#EFEDFF] dark:bg-[#242052]' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#151B35] dark:text-white">{c.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {c.accent} · {c.register}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
