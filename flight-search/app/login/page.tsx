'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResendLink } from '@/components/auth/ResendLink';
import { nextPath } from '@/lib/auth/next-path';
import { signIn } from '@/lib/supabase/auth';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = nextPath(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setUnconfirmed(false);
    setLoading(true);
    try {
      await signIn(email, password);
      router.push(next);
    } catch (err) {
      setUnconfirmed((err as { code?: string }).code === 'email_not_confirmed');
      setError(err instanceof Error ? err.message : 'Invalid email or password');
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Sign in</h1>
        <p className="text-[15px] text-slate-600">Manage your price alerts and saved flights.</p>
      </div>

      <div className="panel p-6 md:p-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="field"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[13px] font-medium text-slate-700">Password</label>
              <Link href="/forgot-password" className="text-xs text-slate-600 hover:text-slate-900 transition">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="field"
            />
          </div>

          {error && !unconfirmed && <p className="text-sm font-medium text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {unconfirmed && (
          <div className="mt-6 border-t border-slate-200 pt-6">
            <p className="mb-3 text-sm text-slate-700">You need to confirm your email before you can sign in. Open the link we sent you, or get a new one.</p>
            <ResendLink key={email} email={email} next={next} />
          </div>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link href={`/signup?${new URLSearchParams({ next })}`} className="text-slate-900 underline underline-offset-2">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">

      <Nav />

      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <Suspense fallback={<div className="max-w-md mx-auto text-center text-slate-600 text-sm">Loading…</div>}>
          <LoginForm />
        </Suspense>
      </section>

      <Footer />

    </div>
  );
}
