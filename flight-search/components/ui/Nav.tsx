'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { signOut } from '@/lib/supabase/auth';
import { Logo } from './Logo';

interface NavProps {
  activePage?: 'flights' | 'alerts' | 'how-it-works';
}

const MAIN_LINKS = [
  { key: 'flights', label: 'Flights', href: '/' },
  { key: 'alerts', label: 'Price alerts', href: '/alerts' },
  { key: 'how-it-works', label: 'How it works', href: '/how-it-works' },
] as const;

const ACCOUNT_LINKS = [
  { label: 'Price alerts', href: '/account/alerts' },
  { label: 'Trips', href: '/account/trips' },
  { label: 'Saved flights', href: '/account/saved' },
  { label: 'Notifications', href: '/account/notifications' },
  { label: 'Account details', href: '/account' },
];

export function Nav({ activePage }: NavProps) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email;

  async function handleSignOut() {
    await signOut();
    setMenuOpen(false);
    setAccountOpen(false);
    router.push('/');
  }

  useEffect(() => {
    if (!accountOpen && !menuOpen) return;
    function onPointer(e: MouseEvent) {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { setAccountOpen(false); setMenuOpen(false); }
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen, menuOpen]);

  return (
    <header className="relative z-40 bg-white border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-6">
        <div className="flex items-center gap-8 h-full">
          <Logo />
          <nav aria-label="Main" className="hidden md:flex items-stretch gap-6 h-full text-[15px] font-medium">
            {MAIN_LINKS.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                aria-current={activePage === link.key ? 'page' : undefined}
                className="flex items-center border-b-2 border-transparent text-slate-600 hover:text-navy aria-[current=page]:border-brand aria-[current=page]:text-navy"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className={`hidden md:flex items-center gap-2 ${loading ? 'invisible' : ''}`}>
          {user ? (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountOpen((o) => !o)}
                aria-expanded={accountOpen}
                className="flex items-center gap-1.5 h-10 px-3 rounded-lg text-[15px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <span className="max-w-44 truncate">{name}</span>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>
              {accountOpen && (
                <div className="menu-surface absolute right-0 top-full mt-1 w-52 py-1.5 z-50">
                  {ACCOUNT_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setAccountOpen(false)}
                      className="block px-4 py-2 text-[15px] text-slate-700 hover:bg-slate-100"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full mt-1.5 pt-1.5 border-t border-slate-200 text-left px-4 py-2 text-[15px] text-slate-700 hover:bg-slate-100"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="btn btn-secondary btn-sm">Sign in</Link>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="md:hidden -mr-2 w-11 h-11 grid place-items-center rounded-lg text-slate-700 hover:bg-slate-100"
        >
          {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {menuOpen && (
        <nav aria-label="Menu" className="md:hidden absolute inset-x-0 top-full bg-white border-b border-slate-200 shadow-lg px-4 py-2">
          {MAIN_LINKS.map((link) => (
            <MobileLink key={link.key} href={link.href} current={activePage === link.key} onClick={() => setMenuOpen(false)}>
              {link.label}
            </MobileLink>
          ))}
          <div className="border-t border-slate-200 my-2" />
          {user ? (
            <>
              <p className="px-2 pt-2 pb-1 text-[13px] text-slate-500 truncate">{name}</p>
              {ACCOUNT_LINKS.map((item) => (
                <MobileLink key={item.href} href={item.href} current={pathname === item.href} onClick={() => setMenuOpen(false)}>
                  {item.label}
                </MobileLink>
              ))}
              <button type="button" onClick={handleSignOut} className="w-full h-11 px-2 text-left font-medium text-slate-700">
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" onClick={() => setMenuOpen(false)} className="btn btn-secondary w-full my-2">Sign in</Link>
          )}
        </nav>
      )}
    </header>
  );
}

function MobileLink({ href, current, onClick, children }: { href: string; current: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      className="flex items-center h-11 px-2 rounded-lg font-medium text-slate-700 aria-[current=page]:text-brand"
    >
      {children}
    </Link>
  );
}
