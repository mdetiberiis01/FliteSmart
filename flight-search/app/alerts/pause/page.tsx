'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

function PauseAlert() {
  const params = useSearchParams();
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  async function pause() {
    setStatus('saving');
    const query = new URLSearchParams({ id: params.get('id') ?? '', token: params.get('token') ?? '' });
    const res = await fetch(`/api/alerts/pause?${query}`, { method: 'POST' }).catch(() => null);
    setStatus(res?.ok ? 'done' : 'error');
  }

  if (status === 'done') {
    return (
      <>
        <h1 className="text-2xl font-bold tracking-tight text-navy">Alert paused</h1>
        <p className="mt-2 text-[15px] text-slate-600">
          We won’t email you about this trip. You can resume the alert from your account.
        </p>
        <Link href="/account/alerts" className="btn btn-secondary mt-6">See your alerts</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-navy">Pause this price alert?</h1>
      <p className="mt-2 text-[15px] text-slate-600">
        You’ll stop getting emails about this trip. Your other alerts stay on.
      </p>
      {status === 'error' && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          We couldn’t pause it from this link. Sign in and pause it from your alerts instead.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={pause} disabled={status === 'saving'} className="btn btn-primary">
          {status === 'saving' ? 'Pausing…' : 'Pause alert'}
        </button>
        <Link href="/account/alerts" className="btn btn-secondary">See your alerts</Link>
      </div>
    </>
  );
}

export default function PauseAlertPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Nav />
      <main className="flex-1 px-4 py-16">
        <div className="panel mx-auto max-w-md p-8 text-center">
          <Suspense><PauseAlert /></Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
