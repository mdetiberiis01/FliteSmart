'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckInbox } from '@/components/auth/CheckInbox';
import { SignupForm } from '@/components/auth/SignupForm';
import { Footer } from '@/components/ui/Footer';
import { Nav } from '@/components/ui/Nav';
import { useAuth } from '@/lib/auth-context';
import { nextPath } from '@/lib/auth/next-path';

function SignupContent() {
  const router = useRouter();
  const next = nextPath(useSearchParams().get('next'));
  const { user } = useAuth();
  const [sentTo, setSentTo] = useState('');

  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  return (
    <div className="max-w-md mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Create an account</h1>
        <p className="text-[15px] text-slate-600">It’s free. Save flights, set price alerts and get more searches each day.</p>
      </div>
      {sentTo ? (
        <CheckInbox email={sentTo} next={next}>Open it to finish creating your account.</CheckInbox>
      ) : (
        <div className="panel p-6 md:p-8">
          <SignupForm submitLabel="Create account" next={next} onDone={({ email }) => setSentTo(email)} />
          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link href={`/login?${new URLSearchParams({ next })}`} className="link">Sign in</Link>
          </p>
        </div>
      )}
    </div>
  );
}

export default function SignupPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav />
      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <Suspense fallback={<div className="max-w-md mx-auto text-center text-slate-600 text-sm">Loading…</div>}>
          <SignupContent />
        </Suspense>
      </section>
      <Footer />
    </div>
  );
}
