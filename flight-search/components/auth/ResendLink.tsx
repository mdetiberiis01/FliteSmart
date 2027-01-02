'use client';

import { useState } from 'react';

interface Props {
  /** Filled in when we already know it. Otherwise the person types it. */
  email?: string;
  next?: string;
}

/** Sends a new confirmation link. */
export function ResendLink({ email: known, next }: Props) {
  const [email, setEmail] = useState(known ?? '');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setError('');
    try {
      const res = await fetch('/api/auth/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      setStatus('sent');
    } catch (err) {
      setError((err instanceof Error && err.message) || 'We couldn’t send the email. Please try again.');
      setStatus('idle');
    }
  }

  if (status === 'sent') {
    return <p role="status" className="text-sm font-medium text-green-800">If {email} is waiting to be confirmed, a new link is on its way. Only the newest link works.</p>;
  }
  return (
    <form onSubmit={send} className="space-y-3 text-left">
      {!known && (
        <div>
          <label htmlFor="resend-email" className="label">Email</label>
          <input id="resend-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field" />
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <button type="submit" disabled={status === 'sending'} className="btn btn-secondary w-full">
        {status === 'sending' ? 'Sending…' : 'Send a new link'}
      </button>
    </form>
  );
}
