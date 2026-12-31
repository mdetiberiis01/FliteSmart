import Link from 'next/link';

/** Wordmark. `tone="light"` is for navy backgrounds. */
export function Logo({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const light = tone === 'light';
  return (
    <Link href="/" aria-label="FliteSmart home" className="inline-flex items-center gap-2 shrink-0">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <rect width="26" height="26" rx="6" fill={light ? '#fff' : 'var(--brand)'} />
        <path d="M5 17.5 21 7l-5.2 13-3.3-5.1L5 17.5Z" fill={light ? 'var(--navy)' : '#fff'} />
      </svg>
      <span className={`text-[19px] font-bold tracking-[-0.02em] ${light ? 'text-white' : 'text-navy'}`}>
        FliteSmart
      </span>
    </Link>
  );
}
