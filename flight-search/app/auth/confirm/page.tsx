'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, MailWarning } from 'lucide-react';
import { ResendLink } from '@/components/auth/ResendLink';
import { nextPath } from '@/lib/auth/next-path';
import { confirmEmail } from '@/lib/supabase/auth';

type Result = 'checking' | 'confirmed' | 'expired' | 'failed';

/** Links in older emails go through Supabase, which reports the outcome after the # in our address. */
function resultFromHash(): Result {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  return hash.has('access_token') ? 'confirmed' : 'expired';
}

function ConfirmContent() {
  const params = useSearchParams();
  const tokenHash = params.get('token_hash');
  const next = nextPath(params.get('next'), '/account/alerts');
  const [result, setResult] = useState<Result>('checking');
  const used = useRef(false);

  async function confirm() {
    setResult('checking');
    try {
      if (tokenHash) await confirmEmail(tokenHash);
      setResult(tokenHash ? 'confirmed' : resultFromHash());
    } catch (err) {
      // Anything else, such as a dropped connection, leaves the link good for another try.
      setResult((err as { code?: string }).code === 'otp_expired' ? 'expired' : 'failed');
    }
  }

  useEffect(() => {
    if (used.current) return; // a link works once
    used.current = true;
    confirm();
  });

  if (result === 'checking') return <p role="status" className="text-[15px] text-slate-600">Confirming your email…</p>;

  if (result === 'confirmed') {
    return (
      <>
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
          <Check className="size-7 text-green-700" strokeWidth={2.5} aria-hidden="true" />
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Email confirmed</h1>
        <p className="mb-6 text-[15px] text-slate-600">Your account is ready and you’re signed in. Any price alert you set up starts now.</p>
        <Link href={next} className="btn btn-primary">Continue</Link>
      </>
    );
  }

  return (
    <>
      <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-6">
        <MailWarning className="size-7 text-amber-800" aria-hidden="true" />
      </div>
      {result === 'failed' ? (
        <>
          <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">We couldn’t confirm your email</h1>
          <p className="mb-6 text-[15px] text-slate-600">Something went wrong on the way. Your link may still work.</p>
          <button type="button" onClick={confirm} className="btn btn-primary">Try again</button>
        </>
      ) : (
        <>
          <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">This link no longer works</h1>
          <p className="mb-6 text-[15px] text-slate-600">
            It has expired, was already used, or a newer one replaced it. If you’ve already confirmed your email, <Link href={`/login?${new URLSearchParams({ next })}`} className="link">sign in</Link>. If not, we can send a new link.
          </p>
          <ResendLink next={next} />
        </>
      )}
    </>
  );
}

export default function ConfirmPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="panel w-full max-w-md p-6 md:p-8 text-center">
        <Suspense fallback={<p className="text-[15px] text-slate-600">Confirming your email…</p>}>
          <ConfirmContent />
        </Suspense>
      </div>
      <p className="mt-6 text-xs text-slate-600">© {new Date().getFullYear()} FliteSmart</p>
    </div>
  );
}
