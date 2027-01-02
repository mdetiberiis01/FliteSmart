'use client';

import { useState } from 'react';
import Link from 'next/link';

interface Props {
  submitLabel: string;
  /** A price alert to save with the new account. */
  alert?: object;
  /** Where the confirmation link leads in the end. */
  next?: string;
  onDone: (result: { email: string; alertSaved: boolean }) => void;
}

export function SignupForm({ submitLabel, alert, next, onDone }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, alert, next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      onDone({ email: email.trim(), alertSaved: Boolean(data.alertSaved) });
    } catch (err) {
      setError((err instanceof Error && err.message) || 'We couldn’t create your account. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="signup-name" className="label">Name</label>
        <input id="signup-name" type="text" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" className="field" />
      </div>
      <div>
        <label htmlFor="signup-email" className="label">Email</label>
        <input id="signup-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field" />
      </div>
      <div>
        <label htmlFor="signup-password" className="label">Password</label>
        <input id="signup-password" type="password" required minLength={6} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" className="field" />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <p className="text-[13px] leading-5 text-slate-600">
        By creating an account you agree to our <Link href="/terms" target="_blank" className="link">terms</Link>. Our <Link href="/privacy" target="_blank" className="link">privacy page</Link> says what we collect.
      </p>
      <button type="submit" disabled={submitting} className="btn btn-primary w-full">
        {submitting ? 'Creating account…' : submitLabel}
      </button>
    </form>
  );
}
