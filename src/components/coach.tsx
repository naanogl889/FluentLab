import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export type CoachState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate';

const STATE_LABEL: Record<CoachState, string> = {
  idle: 'Your coach is ready',
  listening: 'Your coach is listening',
  thinking: 'Your coach is thinking',
  speaking: 'Your coach is speaking',
  celebrate: 'Your coach is celebrating',
};

/** Living coach presence: an orb that breathes, listens, thinks, speaks and celebrates. */
export function CoachOrb({
  state = 'idle',
  size = 120,
  onClick,
  label,
}: {
  state?: CoachState;
  size?: number;
  onClick?: () => void;
  label?: string;
}) {
  const bars = [0.45, 0.8, 1, 0.62, 0.9, 0.5, 0.75];
  const inner = (
    <>
      <span className="coach-orbit" aria-hidden="true"><i /></span>
      <span className="coach-orbit coach-orbit-2" aria-hidden="true"><i /></span>
      <span className="coach-core" aria-hidden="true">
        <span className="coach-glint" />
        {(state === 'listening' || state === 'speaking') && (
          <span className="coach-voice">
            {bars.map((h, i) => (
              <i key={i} style={{ height: `${Math.round(h * size * 0.34)}px`, animationDelay: `${i * 90}ms` }} />
            ))}
          </span>
        )}
        {state === 'thinking' && (
          <span className="coach-dots"><i /><i /><i /></span>
        )}
        {(state === 'idle' || state === 'celebrate') && (
          <span className="coach-face">
            <i className="coach-eye" /><i className="coach-eye" />
            <i className={state === 'celebrate' ? 'coach-smile coach-smile-big' : 'coach-smile'} />
          </span>
        )}
      </span>
      {state === 'listening' && <span className="coach-ping" aria-hidden="true" />}
      {state === 'celebrate' && (
        <span className="coach-rays" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <i key={i} style={{ transform: `rotate(${i * 45}deg) translateY(-${size * 0.62}px)` }} />
          ))}
        </span>
      )}
    </>
  );
  const style = { width: size, height: size } as CSSProperties;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={style}
        className={`coach-orb coach-${state} btn-press cursor-pointer`}
        aria-label={label || `${STATE_LABEL[state]}. Tap to hear today's focus.`}
      >
        {inner}
      </button>
    );
  }
  return (
    <div style={style} className={`coach-orb coach-${state}`} role="img" aria-label={label || STATE_LABEL[state]}>
      {inner}
    </div>
  );
}

/** Sober confetti burst, deterministic pieces, respects reduced motion via CSS. */
export function Confetti({ pieces = 42 }: { pieces?: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => {
        const angle = (i / pieces) * Math.PI * 2 + (i % 5) * 0.22;
        const dist = 90 + ((i * 37) % 150);
        return {
          tx: Math.round(Math.cos(angle) * dist),
          ty: Math.round(Math.sin(angle) * dist - 70),
          rot: (i * 47) % 360,
          delay: (i % 7) * 45,
          color: ['#C7F36B', '#8067F8', '#4567F5', '#FF8A75', '#FFFFFF'][i % 5],
          round: i % 3 === 0,
        };
      }),
    [pieces]
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
      {items.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={
            {
              background: p.color,
              borderRadius: p.round ? '999px' : '2px',
              animationDelay: `${p.delay}ms`,
              '--tx': `${p.tx}px`,
              '--ty': `${p.ty}px`,
              '--rot': `${p.rot}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Animated mission ring with live percentage. */
export function MissionRing({
  pct,
  size = 132,
  children,
}: {
  pct: number;
  size?: number;
  children?: ReactNode;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Session progress ${clamped}%`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="7" />
        <circle
          cx="60" cy="60" r={r} fill="none"
          stroke="url(#mission-grad)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (clamped / 100) * c}
          className="mission-ring-arc"
        />
        <defs>
          <linearGradient id="mission-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4567F5" />
            <stop offset="55%" stopColor="#8067F8" />
            <stop offset="100%" stopColor="#C7F36B" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/* ——— Optional UI sound (off by default, remembered) ——— */
const SOUND_KEY = 'fluent_ui_sound';
export function uiSoundEnabled(): boolean {
  try { return localStorage.getItem(SOUND_KEY) === 'on'; } catch { return false; }
}
export function playUiTone(kind: 'tap' | 'xp' | 'celebrate') {
  if (!uiSoundEnabled()) return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = kind === 'celebrate' ? [523.25, 659.25, 783.99, 1046.5] : kind === 'xp' ? [659.25, 987.77] : [440];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  } catch { /* sound is optional */ }
}

export function SoundToggle({ dark = false }: { dark?: boolean }) {
  const [on, setOn] = useState(uiSoundEnabled);
  useEffect(() => { setOn(uiSoundEnabled()); }, []);
  return (
    <button
      type="button"
      onClick={() => {
        const next = !on;
        setOn(next);
        try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* ignore */ }
        if (next) window.setTimeout(() => playUiTone('xp'), 30);
      }}
      aria-pressed={on}
      aria-label={on ? 'Mute interface sounds' : 'Enable interface sounds'}
      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors btn-press ${
        dark
          ? 'border border-white/12 text-slate-200 hover:bg-white/8'
          : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
      }`}
    >
      {on ? <Volume2 className="w-4 h-4 text-[#82C91E]" /> : <VolumeX className="w-4 h-4" />}
      Sound {on ? 'on' : 'off'}
    </button>
  );
}
