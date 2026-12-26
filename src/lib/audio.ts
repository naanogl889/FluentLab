import { type EnglishAccent, type ListeningLine, type VoicePreferences } from '../types';

export interface EnglishVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  accentLabel: string;
  localService: boolean;
  voice: SpeechSynthesisVoice;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function getBrowserSpeechRecognition():
  | (new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      processLocally?: boolean;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
      onerror: ((event: { error: string; message?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort?: () => void;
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

export function isSpeechRecognitionSupported(): boolean {
  return getBrowserSpeechRecognition() !== null;
}

export function isMediaRecorderSupported(): boolean {
  return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

export function accentToLangCode(accent?: string): string {
  const a = (accent || 'british').toLowerCase();
  if (a.includes('american') || a.includes('us')) return 'en-US';
  if (a.includes('australian') || a.includes('au')) return 'en-AU';
  if (a.includes('irish') || a.includes('ie')) return 'en-IE';
  if (a.includes('scottish') || a.includes('scot')) return 'en-GB';
  return 'en-GB';
}

function classifyLang(lang: string, name: string): string {
  const l = lang.toLowerCase();
  const n = name.toLowerCase();
  if (l.includes('en-gb') || n.includes('uk') || n.includes('british') || n.includes('serena') || n.includes('daniel') || n.includes('martha')) {
    return n.includes('scott') || n.includes('fiona') ? 'Scottish' : 'British';
  }
  if (l.includes('en-us') || n.includes('us ') || n.includes('united states') || n.includes('samantha') || n.includes('alex')) return 'American';
  if (l.includes('en-au') || n.includes('austral') || n.includes('karen') || n.includes('lee')) return 'Australian';
  if (l.includes('en-ie') || n.includes('irish') || n.includes('moira')) return 'Irish';
  if (l.includes('en-in')) return 'Indian';
  if (l.includes('en-ca')) return 'Canadian';
  if (l.includes('en-za')) return 'South African';
  return 'English';
}

export function getEnglishVoices(): EnglishVoiceOption[] {
  if (!isSpeechSynthesisSupported()) return [];
  const raw = window.speechSynthesis.getVoices() || [];
  return raw
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      accentLabel: classifyLang(v.lang, v.name),
      localService: Boolean(v.localService),
      voice: v,
    }))
    .sort((a, b) => {
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      if (a.accentLabel !== b.accentLabel) return a.accentLabel.localeCompare(b.accentLabel);
      return a.name.localeCompare(b.name);
    });
}

export function pickVoice(options: {
  accent?: string;
  voiceURI?: string;
  preferAlternateIndex?: number;
}): SpeechSynthesisVoice | null {
  const voices = getEnglishVoices();
  if (voices.length === 0) return null;

  if (options.voiceURI) {
    const exact = voices.find((v) => v.voiceURI === options.voiceURI);
    if (exact && !options.preferAlternateIndex) return exact.voice;
  }

  const targetLang = accentToLangCode(options.accent).toLowerCase();
  const sameAccent = voices.filter((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 5)));
  const pool = sameAccent.length > 0 ? sameAccent : voices;

  if (typeof options.preferAlternateIndex === 'number') {
    return pool[options.preferAlternateIndex % pool.length].voice;
  }

  // Prefer offline local voices when available
  return pool[0].voice;
}

// Track active browser speech playback state cleanly
let dialogueCancelled = false;
let activeAudioElement: HTMLAudioElement | null = null;
let lastSpokenText = '';
let lastSpokenOptions: SpeakOptions = {};

export interface SpeakOptions {
  accent?: EnglishAccent | string;
  rate?: number;
  voiceURI?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}

export function stopAllAudio() {
  dialogueCancelled = true;
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
    activeAudioElement = null;
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function pauseSpeech(): void {
  if (isSpeechSynthesisSupported() && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
    window.speechSynthesis.pause();
  }
}

export function resumeSpeech(): void {
  if (isSpeechSynthesisSupported() && window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
}

export function isSpeechPaused(): boolean {
  return isSpeechSynthesisSupported() ? window.speechSynthesis.paused : false;
}

export function repeatLastSpeech(): void {
  if (lastSpokenText) {
    void speakWithGeminiOrBrowser(lastSpokenText, lastSpokenOptions);
  }
}

/**
 * 100% Free browser-native SpeechSynthesis wrapper (keeps exported function name for backward compatibility).
 * Never calls paid TTS APIs.
 */
export async function speakWithGeminiOrBrowser(
  text: string,
  options: SpeakOptions = {}
): Promise<{ usedFallback: boolean; voiceName?: string }> {
  stopAllAudio();
  dialogueCancelled = false;

  const clean = text.replace(/\|\w+\||<\w+>/g, '').trim();
  if (!clean) {
    options.onEnd?.();
    return { usedFallback: false };
  }

  lastSpokenText = clean;
  lastSpokenOptions = options;

  if (!isSpeechSynthesisSupported()) {
    options.onError?.('Your browser does not support native text-to-speech.');
    options.onEnd?.();
    return { usedFallback: true };
  }

  return new Promise((resolve) => {
    try {
      const utterance = new SpeechSynthesisUtterance(clean);
      const selectedVoice = pickVoice({ accent: options.accent, voiceURI: options.voiceURI });
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      } else {
        utterance.lang = accentToLangCode(options.accent);
      }
      utterance.rate = Math.max(0.65, Math.min(1.4, options.rate ?? 1));
      utterance.pitch = 1;

      utterance.onstart = () => options.onStart?.();
      utterance.onend = () => {
        options.onEnd?.();
        resolve({ usedFallback: false, voiceName: selectedVoice?.name });
      };
      utterance.onerror = () => {
        options.onEnd?.();
        resolve({ usedFallback: true, voiceName: selectedVoice?.name });
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      options.onError?.('Speech playback failed on this browser.');
      options.onEnd?.();
      resolve({ usedFallback: true });
    }
  });
}

/**
 * Plays a multi-speaker dialogue sequentially using browser-native SpeechSynthesis.
 * Uses distinct English voices per speaker whenever the system provides more than one English voice.
 */
export function speakDialogueLines(
  lines: ListeningLine[],
  options: {
    accent?: string;
    rate?: number;
    voiceURI?: string;
    onLineChange?: (index: number) => void;
    onStart?: () => void;
    onEnd?: () => void;
  } = {}
): { speakerCountVoices: number } {
  stopAllAudio();
  dialogueCancelled = false;

  if (!isSpeechSynthesisSupported() || lines.length === 0) {
    options.onEnd?.();
    return { speakerCountVoices: 0 };
  }

  const speakers = Array.from(new Set(lines.map((l) => l.speaker)));
  const voices = getEnglishVoices();
  const targetLang = accentToLangCode(options.accent).toLowerCase();
  const accentMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 5)));
  const pool = accentMatches.length >= 2 ? accentMatches : voices.length > 0 ? voices : [];

  const speakerVoiceMap = new Map<string, SpeechSynthesisVoice>();
  speakers.forEach((speaker, i) => {
    if (i === 0 && options.voiceURI) {
      const exact = voices.find((v) => v.voiceURI === options.voiceURI);
      if (exact) {
        speakerVoiceMap.set(speaker, exact.voice);
        return;
      }
    }
    if (pool.length > 0) {
      speakerVoiceMap.set(speaker, pool[i % pool.length].voice);
    }
  });

  options.onStart?.();
  let idx = 0;

  const speakNext = () => {
    if (dialogueCancelled || idx >= lines.length) {
      options.onLineChange?.(-1);
      options.onEnd?.();
      return;
    }

    const line = lines[idx];
    options.onLineChange?.(idx);
    const clean = line.text.replace(/\|\w+\||<\w+>/g, '').trim();
    const utterance = new SpeechSynthesisUtterance(clean);
    const v = speakerVoiceMap.get(line.speaker);
    if (v) {
      utterance.voice = v;
      utterance.lang = v.lang;
    } else {
      utterance.lang = accentToLangCode(options.accent);
    }
    // Slight subtle pitch offset per speaker if only 1 system voice is installed
    utterance.pitch = pool.length < 2 ? (idx % 2 === 0 ? 1.0 : 0.92) : 1.0;
    utterance.rate = Math.max(0.65, Math.min(1.4, options.rate ?? 1));
    utterance.onend = () => {
      idx += 1;
      if (!dialogueCancelled) {
        window.setTimeout(speakNext, 180);
      }
    };
    utterance.onerror = () => {
      idx += 1;
      if (!dialogueCancelled) {
        window.setTimeout(speakNext, 80);
      }
    };
    window.speechSynthesis.speak(utterance);
  };

  speakNext();
  return { speakerCountVoices: Math.min(speakers.length, pool.length) };
}

export function getDefaultVoicePrefs(): VoicePreferences {
  return {
    selectedVoiceURI: '',
    speechRate: 1.0,
    preferOnDeviceRecognition: true,
  };
}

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

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function formatSpeechRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was blocked. Allow microphone permission in your browser settings or type your answer instead.';
    case 'no-speech':
      return 'No speech was picked up. Try speaking a bit closer to the microphone, or type your response.';
    case 'audio-capture':
      return 'No microphone was found on this device. You can still type your response below.';
    case 'network':
      return 'Your browser could not reach its built-in speech recognition service (likely offline). You can record local playback or type your response below.';
    case 'language-not-supported':
      return 'This browser does not have an English recognition pack installed. Try switching accent or typing your response.';
    default:
      return 'Live speech recognition paused unexpectedly. You can replay your local audio or type your answer below.';
  }
}
