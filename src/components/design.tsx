import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Editorial design primitives (redesign 2026-12-28).
 * Patterns adapted from Landingfolio / React Bits / CTA Gallery / Codrops:
 * mono eyebrow labels, rotating headline word, blur-in titles, count-up metrics.
 * All motion respects prefers-reduced-motion.
 */

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Mono uppercase section label, e.g. «SESSION 01 / SPEAKING». */
export function Eyebrow({
  children,
  tone = 'dark',
  className = '',
}: {
  children: ReactNode;
  tone?: 'dark' | 'light' | 'lime';
  className?: string;
}) {
  const tones = {
    dark: 'text-slate-500 dark:text-slate-400',
    light: 'text-slate-300',
    lime: 'text-[#3B6200] dark:text-[#C7F36B]',
  } as const;
  return (
    <p
      className={`font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] ${tones[tone]} ${className}`}
    >
      {children}
    </p>
  );
}

/** Word that rotates through fluency outcomes inside the hero headline. */
export function RotatingWord({ words, intervalMs = 2600 }: { words: string[]; intervalMs?: number }) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced || words.length < 2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % words.length), intervalMs);
    return () => window.clearInterval(id);
  }, [reduced, words.length, intervalMs]);

  return (
    <span className="relative inline-block align-baseline text-[#C7F36B]" aria-live="off">
      {/* Reserve width of the longest word so the headline never reflows */}
      <span className="invisible" aria-hidden="true">
        {words.reduce((a, b) => (b.length > a.length ? b : a), '')}
      </span>
      <span key={index} className="absolute left-0 top-0 whitespace-nowrap animate-word-in">
        {words[index]}
      </span>
    </span>
  );
}

/** Blur/split-style entrance for headlines only. */
export function BlurIn({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`block animate-blur-in ${className}`}>{children}</span>;
}

/** Animated number that counts up once when it enters the viewport. */
export function CountUp({
  value,
  suffix = '',
  durationMs = 1100,
  className = '',
}: {
  value: number;
  suffix?: string;
  durationMs?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(reduced ? value : 0);
  const started = useRef(false);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || started.current) return;
        started.current = true;
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          setDisplay(Math.round(value * eased));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        observer.disconnect();
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, durationMs, reduced]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

/** Scroll-reveal wrapper (Codrops): fades/rises once when entering viewport. */
export function Reveal({
  children,
  delayMs = 0,
  className = '',
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-in' : ''} ${className}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
}

/** Infinite editorial marquee strip. Duplicated content, aria-hidden copy. */
export function Marquee({ items, dark = false }: { items: string[]; dark?: boolean }) {
  const row = (hidden: boolean) => (
    <div aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
      {items.map((item, i) => (
        <span key={i} className="flex items-center whitespace-nowrap">
          <span className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.14em]">{item}</span>
          <span className={`mx-5 inline-block h-1.5 w-1.5 rounded-full ${dark ? 'bg-[#C7F36B]' : 'bg-[#82C91E]'}`} />
        </span>
      ))}
    </div>
  );
  return (
    <div
      className={`marquee-mask overflow-hidden rounded-full border py-2.5 ${
        dark
          ? 'border-white/10 bg-[#151B35] text-white'
          : 'border-slate-200/80 bg-white text-[#151B35] dark:border-white/10 dark:bg-[#111730] dark:text-white'
      }`}
    >
      <div className="animate-marquee flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/** Giant outlined watermark word behind a view header (Awwwards editorial). */
export function Watermark({ word, className = '' }: { word: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`text-outline pointer-events-none absolute -top-3 right-0 select-none font-display text-[64px] sm:text-[96px] font-extrabold uppercase leading-none tracking-tight ${className}`}
    >
      {word}
    </span>
  );
}

/** Spotlight hover tracking for cards (React Bits), pointer-fine only via CSS hover. */
export function spotlightProps() {
  return {
    onMouseMove: (e: React.MouseEvent<HTMLElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
    },
  };
}
