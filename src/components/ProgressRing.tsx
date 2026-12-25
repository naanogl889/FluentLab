interface ProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  tone?: 'blue' | 'violet' | 'lime' | 'coral' | 'white';
  trackClassName?: string;
  labelClassName?: string;
}

const TONE_COLORS = {
  blue: '#4567F5',
  violet: '#8067F8',
  lime: '#C7F36B',
  coral: '#FF8A75',
  white: '#FFFFFF',
};

export function ProgressRing({
  value,
  max = 100,
  size = 64,
  stroke = 5,
  label,
  sublabel,
  tone = 'blue',
  trackClassName,
  labelClassName,
}: ProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const offset = circumference * (1 - ratio);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className={trackClassName || 'text-slate-200/80 dark:text-slate-700/70'}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={TONE_COLORS[tone]}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`font-display text-sm font-bold tabular-nums leading-none ${
            labelClassName || 'text-[#151B35] dark:text-white'
          }`}
        >
          {label ?? value}
        </span>
        {sublabel && (
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-none mt-0.5">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
