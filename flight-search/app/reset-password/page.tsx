'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { updatePassword } from '@/lib/supabase/auth';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

export default function ResetPasswordPage() {
  const router = useRouter();
  // The link in the email signs the person in. Without that, it has expired or was already used.
  const { user, loading: checking } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await updatePassword(password);
      router.push('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">

      <Nav />

      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <div className="max-w-md mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Set new password</h1>
            <p className="text-[15px] text-slate-600">Choose a new password for your account.</p>
          </div>

          <div className="panel p-6 md:p-8">
            {checking ? (
              <p role="status" className="text-[15px] text-slate-600">Checking your link…</p>
            ) : !user ? (
              <div>
                <h2 className="mb-1 font-semibold text-slate-900">This link no longer works</h2>
                <p className="mb-5 text-[15px] text-slate-600">It has expired or was already used. You can get a new one in a moment.</p>
                <Link href="/forgot-password" className="btn btn-primary w-full">Send a new link</Link>
              </div>
            ) : <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">New password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="field"
                />
              </div>
              <div>
                <label className="label">Confirm password</label>
                <input
                  type="password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="field"
                />
              </div>

              {error && <p className="text-sm font-medium text-red-700">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full"
              >
                {loading ? 'Updating…' : 'Update password'}
              </button>
            </form>}
          </div>
        </div>
      </section>

      <Footer />

    </div>
  );
}
