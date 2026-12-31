'use client';

import { useState } from 'react';
import { sendPasswordReset } from '@/lib/supabase/auth';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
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
            <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Reset password</h1>
            <p className="text-[15px] text-slate-600">We&apos;ll send you a link to reset your password.</p>
          </div>

          <div className="panel p-6 md:p-8">
            {sent ? (
              <div className="text-center">
                <p className="text-slate-900 font-medium mb-2">Check your email</p>
                <p className="text-[15px] text-slate-600">We sent a reset link to <strong>{email}</strong>.</p>
              </div>
            ) : (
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

                {error && <p className="text-sm font-medium text-red-700">{error}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary w-full"
                >
                  {loading ? 'Sending…' : 'Send reset link'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <Footer />

    </div>
  );
}
