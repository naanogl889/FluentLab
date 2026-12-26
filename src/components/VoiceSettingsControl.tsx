import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import {
  getEnglishVoices,
  isSpeechPaused,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pauseSpeech,
  repeatLastSpeech,
  resumeSpeech,
  type EnglishVoiceOption,
} from '../lib/audio';
import { type VoicePreferences } from '../types';

interface VoiceSettingsControlProps {
  voicePrefs: VoicePreferences;
  accent: string;
  onChange: (patch: Partial<VoicePreferences>) => void;
  showPlaybackControls?: boolean;
  compact?: boolean;
}

export function VoiceSettingsControl({
  voicePrefs,
  accent,
  onChange,
  showPlaybackControls = false,
  compact = false,
}: VoiceSettingsControlProps) {
  const [voices, setVoices] = useState<EnglishVoiceOption[]>([]);
  const [paused, setPaused] = useState(false);

  const ttsSupported = isSpeechSynthesisSupported();
  const sttSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    if (!ttsSupported) return;
    const sync = () => setVoices(getEnglishVoices());
    sync();
    window.speechSynthesis.addEventListener?.('voiceschanged', sync);
    const fallbackTimer = window.setTimeout(sync, 450);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', sync);
      window.clearTimeout(fallbackTimer);
    };
  }, [ttsSupported]);

  const handleTogglePause = () => {
    if (isSpeechPaused()) {
      resumeSpeech();
      setPaused(false);
    } else {
      pauseSpeech();
      setPaused(true);
    }
  };

  return (
    <div className={`rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] border border-slate-200/70 dark:border-white/8 ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#151B35] dark:text-white">
          <Volume2 className="w-3.5 h-3.5 text-[#4567F5]" />
          Browser voice (€0 native)
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
          <span className={ttsSupported ? 'text-[#3B6200] dark:text-[#C7F36B]' : 'text-[#C94834]'}>
            {ttsSupported ? `${voices.length || 'System'} EN voice${voices.length === 1 ? '' : 's'}` : 'TTS unavailable'}
          </span>
          <span className="text-slate-300 dark:text-white/20">·</span>
          <span className={sttSupported ? 'text-[#4567F5] dark:text-[#86A0FF]' : 'text-amber-600 dark:text-amber-400'}>
            {sttSupported ? 'Live dictation ready' : 'Manual/audio fallback'}
          </span>
        </div>
      </div>

      {ttsSupported && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="sm:col-span-7">
            <select
              aria-label="Choose English voice"
              value={voicePrefs.selectedVoiceURI}
              onChange={(e) => onChange({ selectedVoiceURI: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141A33] text-xs text-[#151B35] dark:text-white"
            >
              <option value="">Auto ({accent})</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.accentLabel} — {v.name} {v.localService ? '(local)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5 flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
              {voicePrefs.speechRate.toFixed(2).replace('.00', '')}x
            </span>
            <input
              type="range"
              min={0.7}
              max={1.3}
              step={0.05}
              aria-label="Speaking speed"
              value={voicePrefs.speechRate}
              onChange={(e) => onChange({ speechRate: Number(e.target.value) })}
              className="w-full accent-[#4567F5] cursor-pointer"
            />
          </div>
        </div>
      )}

      {showPlaybackControls && ttsSupported && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleTogglePause}
            className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#141A33] border border-slate-200 dark:border-white/10 text-[11px] font-bold text-[#151B35] dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            onClick={() => {
              setPaused(false);
              repeatLastSpeech();
            }}
            className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#141A33] border border-slate-200 dark:border-white/10 text-[11px] font-bold text-[#151B35] dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Repeat sentence
          </button>
        </div>
      )}

      {!sttSupported && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Note: this browser does not support built-in live speech recognition. You can still record audio locally for playback and type your transcript manually — nothing is uploaded anywhere.
        </p>
      )}
    </div>
  );
}
