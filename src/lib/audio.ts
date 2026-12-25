import { generateSpeech } from './api';

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function base64WavToObjectUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

// Cache generated TTS URLs inside session memory to avoid redundant API calls
const ttsUrlCache = new Map<string, string>();
let activeAudioElement: HTMLAudioElement | null = null;

export function stopAllAudio() {
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakWithGeminiOrBrowser(
  text: string,
  options: { accent?: string; rate?: number; onEnd?: () => void; onStart?: () => void } = {}
): Promise<{ usedFallback: boolean }> {
  stopAllAudio();
  const cacheKey = `${options.accent || 'British English'}::${text}`;

  try {
    let objectUrl = ttsUrlCache.get(cacheKey);
    if (!objectUrl) {
      const { audioBase64, mimeType } = await generateSpeech({
        text,
        accent: options.accent,
      });
      objectUrl = base64WavToObjectUrl(audioBase64, mimeType);
      ttsUrlCache.set(cacheKey, objectUrl);
    }

    const audio = new Audio(objectUrl);
    audio.playbackRate = options.rate || 1;
    activeAudioElement = audio;
    audio.onplay = () => options.onStart?.();
    audio.onended = () => {
      activeAudioElement = null;
      options.onEnd?.();
    };
    audio.onerror = () => {
      activeAudioElement = null;
      options.onEnd?.();
    };
    await audio.play();
    return { usedFallback: false };
  } catch {
    // Graceful browser Web Speech fallback if server TTS is unreachable or quota hit
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = (options.accent || '').toLowerCase().includes('american') ? 'en-US' : 'en-GB';
      utterance.rate = options.rate || 1;
      utterance.onstart = () => options.onStart?.();
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = () => options.onEnd?.();
      window.speechSynthesis.speak(utterance);
      return { usedFallback: true };
    }
    options.onEnd?.();
    return { usedFallback: true };
  }
}

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function getBrowserSpeechRecognition():
  | (new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((event: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    })
  | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => unknown;
    webkitSpeechRecognition?: new () => unknown;
  };
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as ReturnType<
    typeof getBrowserSpeechRecognition
  >;
}
