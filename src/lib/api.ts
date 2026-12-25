import { type EnglishAccent, type ListeningLine, type SpeechAnalysisReport } from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function checkHealth(): Promise<{ ok: boolean; aiReady: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiReady: false };
    return await res.json();
  } catch {
    return { ok: false, aiReady: false };
  }
}

export async function sendChatTurn(payload: {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  scenario: string;
  accent: EnglishAccent;
  level: string;
  mode: 'conversation' | 'roleplay';
  roleplayRole?: string;
  userWeaknesses?: string[];
}): Promise<{ reply: string }> {
  return postJson('/api/chat', payload);
}

export async function transcribeAudio(audioBase64: string, mimeType: string): Promise<{ transcript: string }> {
  return postJson('/api/transcribe', { audioBase64, mimeType });
}

export async function generateSpeech(payload: {
  text: string;
  accent?: string;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  return postJson('/api/tts', payload);
}

export async function generateDialogueSpeech(
  lines: ListeningLine[]
): Promise<{ audioBase64: string; mimeType: string }> {
  const speakerMap = new Map<string, string>();
  lines.forEach((l) => {
    if (!speakerMap.has(l.speaker)) speakerMap.set(l.speaker, l.voice);
  });
  return postJson('/api/tts-dialogue', {
    lines: lines.map((l) => ({ speaker: l.speaker, text: l.text, style: l.style })),
    speakers: Array.from(speakerMap.entries()).map(([speaker, voice]) => ({ speaker, voice })),
  });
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
  return postJson('/api/analyze-speech', payload);
}

export async function lookupContextualWord(
  word: string,
  contextSentence: string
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
  return postJson('/api/lookup-word', { word, contextSentence });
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
  return postJson('/api/evaluate-sentence', payload);
}

export async function generateWeeklyReport(historySummary: Record<string, unknown>): Promise<{
  headline: string;
  whatImproved: string;
  biggestWeaknesses: string;
  repeatingMistakes: string[];
  masteredExpressions: string[];
  fluencyVerdict: string;
  nextWeekFocus: string;
}> {
  return postJson('/api/weekly-report', { historySummary });
}

export async function generateFreshChallenge(payload: {
  topic: string;
  level: string;
  weaknesses: string[];
}): Promise<{
  title: string;
  category: string;
  level: string;
  prompt: string;
  prepSeconds: number;
  speakSeconds: number;
  targetExpressions: string[];
  guidingAngles: string[];
}> {
  return postJson('/api/generate-challenge', payload);
}
