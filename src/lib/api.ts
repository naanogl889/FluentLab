import {
  type EnglishAccent,
  type ListeningLine,
  type RoleplayScenario,
  type SpeechAnalysisReport,
  type UserState,
  type VocabItem,
} from '../types';
import {
  analyzeSpeechLocally,
  evaluateSentenceLocally,
  generateLocalChallenge,
  generateLocalTutorReply,
  generateLocalWeeklyReport,
  lookupWordLocally,
} from './localEngine';
import { generateWithOptionalLocalModel, getLocalModelState } from './localModel';

/**
 * ZERO-COST LOCAL API FACADE (€0)
 * Every function runs entirely in the user's browser via Layer 1 (rule-based linguistic engine)
 * and optionally Layer 2 (cached on-device WebGPU/WASM model via Transformers.js).
 * No paid API keys, no remote inference, no billing.
 */

export async function checkHealth(): Promise<{ ok: boolean; aiReady: boolean; zeroCost: boolean }> {
  return { ok: true, aiReady: true, zeroCost: true };
}

export async function sendChatTurn(payload: {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  scenario: string;
  accent: EnglishAccent;
  level: string;
  mode: 'conversation' | 'roleplay' | 'debate';
  roleplayRole?: string;
  roleplayScenario?: RoleplayScenario | null;
  userWeaknesses?: string[];
}): Promise<{ reply: string; source: 'local-rules' | 'local-model' }> {
  // Optional Layer 2: if user downloaded and enabled the on-device Transformers.js model
  if (getLocalModelState().status === 'ready' && payload.messages.length > 0) {
    const lastUser = payload.messages[payload.messages.length - 1]?.text || '';
    const sys = `You are a warm, natural ${payload.accent} conversation partner for a ${payload.level} Spanish learner. Topic: ${payload.scenario}. ${payload.roleplayRole ? `Role: ${payload.roleplayRole}.` : ''} Reply in 2 short natural English sentences and end with a thoughtful follow-up question.`;
    const modelReply = await generateWithOptionalLocalModel(sys, lastUser);
    if (modelReply) {
      return { reply: modelReply, source: 'local-model' };
    }
  }

  // Layer 1: always-ready structured adaptive engine (€0, instant, works offline)
  const reply = generateLocalTutorReply({
    messages: payload.messages,
    scenario: payload.scenario,
    accent: payload.accent,
    mode: payload.mode,
    roleplayScenario: payload.roleplayScenario,
    userWeaknesses: payload.userWeaknesses,
  });
  return { reply, source: 'local-rules' };
}

export async function transcribeAudio(_audioBase64: string, _mimeType: string): Promise<{ transcript: string }> {
  // Zero-cost guarantee: never upload recordings to paid transcription APIs.
  // Live transcription uses browser-native SpeechRecognition in the UI; if unsupported,
  // users can replay their local audio recording and type/edit their transcript manually.
  return { transcript: '' };
}

export async function generateSpeech(_payload: {
  text: string;
  accent?: string;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  throw new Error('Paid server TTS is disabled. Using free browser-native SpeechSynthesis.');
}

export async function generateDialogueSpeech(
  _lines: ListeningLine[]
): Promise<{ audioBase64: string; mimeType: string }> {
  throw new Error('Paid dialogue TTS is disabled. Using free browser-native multi-voice SpeechSynthesis.');
}

export async function analyzeSpeech(payload: {
  transcript: string;
  prompt: string;
  mode: string;
  durationSeconds: number;
  audioBase64?: string;
  audioMimeType?: string;
  level: string;
}): Promise<SpeechAnalysisReport> {
  if (!payload.transcript.trim() || payload.transcript.trim().split(/\s+/).length < 3) {
    throw new Error('Please speak or type at least a short sentence (3+ words) for local analysis.');
  }
  return analyzeSpeechLocally({
    transcript: payload.transcript,
    prompt: payload.prompt,
    mode: payload.mode,
    durationSeconds: payload.durationSeconds,
    hasLocalAudio: Boolean(payload.audioBase64),
    level: payload.level,
  });
}

export async function lookupContextualWord(
  word: string,
  contextSentence: string,
  userVocab: VocabItem[] = []
): Promise<{
  expression: string;
  ipa?: string;
  partOfSpeech?: string;
  meaningEs: string;
  explanationEn: string;
  register: string;
  level: string;
  example: string;
  collocations?: string[];
}> {
  return lookupWordLocally(word, contextSentence, userVocab);
}

export async function evaluateProducedSentence(payload: {
  target: string;
  userSentence: string;
  context?: string;
}): Promise<{
  isCorrect: boolean;
  score: number;
  feedback: string;
  naturalUpgrade: string;
  spanishNote?: string;
}> {
  return evaluateSentenceLocally(payload);
}

export async function generateWeeklyReport(state: UserState): Promise<{
  headline: string;
  whatImproved: string;
  biggestWeaknesses: string;
  repeatingMistakes: string[];
  masteredExpressions: string[];
  fluencyVerdict: string;
  nextWeekFocus: string;
}> {
  return generateLocalWeeklyReport(state);
}

export async function generateFreshChallenge(payload: {
  topic?: string;
  level: string;
  weaknesses: string[];
}): Promise<{
  id: string;
  title: string;
  category: string;
  level: string;
  prompt: string;
  prepSeconds: number;
  speakSeconds: number;
  targetExpressions: string[];
  guidingAngles: string[];
}> {
  return generateLocalChallenge(payload);
}
