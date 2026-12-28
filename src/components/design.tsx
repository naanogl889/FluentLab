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
