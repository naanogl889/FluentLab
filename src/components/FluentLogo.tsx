interface FluentLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  inverted?: boolean;
}

export function FluentLogo({ size = 'md', showWordmark = true, inverted = false }: FluentLogoProps) {
  const dim = size === 'sm' ? 30 : size === 'lg' ? 42 : 36;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="rounded-xl bg-gradient-to-br from-[#4567F5] via-[#8067F8] to-[#5B4CE6] flex items-center justify-center shrink-0 shadow-glow-blue"
        style={{ width: dim, height: dim }}
      >
        <svg
          width={dim * 0.62}
          height={dim * 0.62}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect x="3" y="9" width="3" height="6" rx="1.5" fill="#C7F36B" />
          <rect x="8.5" y="4.5" width="3" height="15" rx="1.5" fill="#FFFFFF" />
          <rect x="14" y="7" width="3" height="10" rx="1.5" fill="#FFFFFF" fillOpacity="0.9" />
          <rect x="19.5" y="10" width="2.5" height="4" rx="1.25" fill="#FF8A75" />
        </svg>
      </div>
      {showWordmark && (
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap ${textSize} ${
            inverted ? 'text-white' : 'text-[#151B35] dark:text-white'
          }`}
        >
          Fluent Lab
        </span>
      )}
    </div>
  );
}
