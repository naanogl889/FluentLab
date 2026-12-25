interface AudioWaveformProps {
  active: boolean;
  bars?: number;
  tone?: 'violet' | 'blue' | 'lime' | 'white';
  height?: number;
}

const HEIGHT_PATTERN = [0.35, 0.65, 0.9, 0.5, 1, 0.72, 0.42, 0.85, 0.6, 0.95, 0.45, 0.78, 0.38, 0.88, 0.55, 0.7];

const BAR_CLASS = {
  violet: 'bg-[#8067F8]',
  blue: 'bg-[#4567F5]',
  lime: 'bg-[#C7F36B]',
  white: 'bg-white',
};

export function AudioWaveform({ active, bars = 16, tone = 'blue', height = 34 }: AudioWaveformProps) {
  return (
    <div
      className="inline-flex items-center gap-[3px]"
      style={{ height }}
      aria-hidden="true"
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const base = HEIGHT_PATTERN[idx % HEIGHT_PATTERN.length];
        return (
          <span
            key={idx}
            className={`w-[3px] rounded-full transition-all duration-300 ${BAR_CLASS[tone]} ${
              active ? 'animate-wave-bar' : 'opacity-45'
            }`}
            style={{
              height: `${Math.round((active ? base : Math.max(0.22, base * 0.45)) * height)}px`,
              animationDelay: active ? `${(idx * 75) % 900}ms` : undefined,
              animationDuration: active ? `${850 + (idx % 4) * 180}ms` : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
