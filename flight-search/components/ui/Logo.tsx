import Link from 'next/link';

/** The mark and wordmark. `tone="light"` is for brand blue backgrounds. The mark is also app/icon.svg. */
export function Logo({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const light = tone === 'light';
  return (
    <Link href="/" aria-label="FliteSmart home" className="inline-flex items-center gap-2 shrink-0">
      <svg width="28" height="28" viewBox="0 0 26 26" aria-hidden="true">
        <rect width="26" height="26" rx="6" fill={light ? '#fff' : 'var(--brand)'} />
        <path d="M5 17.5 21 7l-5.2 13-3.3-5.1L5 17.5Z" fill={light ? 'var(--brand)' : '#fff'} />
      </svg>
      <span className={`font-display text-[21px] font-extrabold tracking-[-0.02em] ${light ? 'text-white' : 'text-navy'}`}>
        FliteSmart
      </span>
    </Link>
  );
}
