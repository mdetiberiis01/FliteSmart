'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { OriginInput } from '@/components/search/OriginInput';
import { DestinationInput } from '@/components/search/DestinationInput';
import { DateFlexibilityPicker, flexibilityLabel } from '@/components/search/DateFlexibilityPicker';
import { TripLengthPicker } from '@/components/search/TripLengthPicker';
import { useAuth } from '@/lib/auth-context';
import { signIn } from '@/lib/supabase/auth';
import type { SearchParams } from '@/types/search';

type Step = 'form' | 'auth' | 'pending' | 'success';
type AuthMode = 'signin' | 'signup';
type Flexibility = SearchParams['flexibility'];
type Status = 'idle' | 'submitting' | 'error';

function AlertsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();

  // ── Alert form state ──────────────────────────────────────────────────────
  const [origin, setOrigin] = useState(searchParams.get('origin') || '');
  const [originName, setOriginName] = useState(searchParams.get('originName') || '');
  const [destination, setDestination] = useState(searchParams.get('destination') || '');
  const [destinationLabel, setDestinationLabel] = useState(searchParams.get('destinationLabel') || '');
  const [flexibility, setFlexibility] = useState<Flexibility>((searchParams.get('flexibility') as Flexibility) || 'anytime');
  const [customDateStart, setCustomDateStart] = useState(searchParams.get('customDateStart') || '');
  const [customDateEnd, setCustomDateEnd] = useState(searchParams.get('customDateEnd') || '');
  const [tripDays, setTripDays] = useState(Number(searchParams.get('tripDays')) || 7);
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [formError, setFormError] = useState('');

  // ── Auth state ────────────────────────────────────────────────────────────
  const [step, setStep] = useState<Step>('form');
  const [authMode, setAuthMode] = useState<AuthMode>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authStatus, setAuthStatus] = useState<Status>('idle');
  const [authError, setAuthError] = useState('');

  // Signed-in people use the account's own form, with anything filled in so far. Signing in
  // further on must not leave this page, because the alert is still being saved.
  useEffect(() => {
    if (loading || !user || step !== 'form') return;
    router.replace(`/account/add-alert?${new URLSearchParams({
      origin, originName, destination, destinationLabel, flexibility, customDateStart, customDateEnd, tripDays: String(tripDays), maxPrice,
    })}`);
  }, [user, loading, step, router, origin, originName, destination, destinationLabel, flexibility, customDateStart, customDateEnd, tripDays, maxPrice]);

  // ── Step 1: validate form and advance ────────────────────────────────────
  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!origin) { setFormError('Please enter a departure airport.'); return; }
    if (!destination) { setFormError('Please enter a destination.'); return; }
    if (flexibility === 'custom' && !(customDateStart && customDateEnd)) { setFormError('Please pick your earliest and latest dates.'); return; }
    if (!maxPrice || Number(maxPrice) <= 0) { setFormError('Please enter a max price.'); return; }
    setFormError('');
    setStep('auth');
  }

  // ── Step 2: save alert after auth ─────────────────────────────────────────
  async function saveAlert(userId: string, userEmail: string) {
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: userEmail,
        origin,
        originName,
        destination,
        maxPrice: Number(maxPrice),
        userId,
        flexibility,
        customDateStart: flexibility === 'custom' ? customDateStart : undefined,
        customDateEnd: flexibility === 'custom' ? customDateEnd : undefined,
        tripDays,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Could not save alert');
    }
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAuthStatus('submitting');
    setAuthError('');
    try {
      const data = await signIn(email, password);
      const userId = data.user?.id;
      if (!userId) throw new Error('Sign in failed');
      await saveAlert(userId, email);
      setStep('success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Something went wrong');
      setAuthStatus('error');
    } finally {
      if (authStatus !== 'error') setAuthStatus('idle');
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setAuthStatus('submitting');
    setAuthError('');
    try {
      const signupRes = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      if (!signupRes.ok) {
        const data = await signupRes.json().catch(() => ({}));
        throw new Error(data.error || 'Could not create account');
      }
      const { userId, pendingConfirmation } = await signupRes.json();
      await saveAlert(userId, email);
      setStep(pendingConfirmation ? 'pending' : 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Something went wrong');
      setAuthStatus('error');
    } finally {
      if (authStatus !== 'error') setAuthStatus('idle');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav activePage="alerts" />

      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <div className="max-w-2xl mx-auto">

          {/* Hero text */}
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">
              Price alerts
            </h1>
            <p className="text-[15px] text-slate-600">
              Set your route and target price, and we’ll email you when a fare drops below it. We’ll also tell you about fares 30% or more below average.
            </p>
          </div>

            {/* ── Step 1: Alert form ─────────────────────────────────────── */}
            {step === 'form' && (
              <div
                key="form"
              >
                <div className="panel p-6 md:p-8">
                  <form onSubmit={handleFormSubmit} className="space-y-5">

                    {/* From / To */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <OriginInput
                        value={origin}
                        displayName={originName}
                        onChange={(code, name) => { setOrigin(code); setOriginName(name); }}
                      />
                      <DestinationInput
                        value={destination}
                        displayName={destinationLabel}
                        onChange={(value, label) => { setDestination(value); setDestinationLabel(label); }}
                      />
                    </div>

                    {/* When / Trip length */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-5 border-b border-slate-200">
                      <DateFlexibilityPicker
                        value={flexibility}
                        customStart={customDateStart}
                        customEnd={customDateEnd}
                        onChange={(f, start, end) => {
                          setFlexibility(f);
                          if (start !== undefined) setCustomDateStart(start);
                          if (end !== undefined) setCustomDateEnd(end);
                        }}
                      />
                      <TripLengthPicker value={tripDays} onChange={setTripDays} />
                    </div>

                    {/* Max price */}
                    <div>
                      <label className="label">Alert me when price drops below</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 text-[15px] pointer-events-none">$</span>
                        <input
                          type="number"
                          min={1}
                          value={maxPrice}
                          onChange={(e) => setMaxPrice(e.target.value)}
                          placeholder="800"
                          inputMode="numeric"
                    className="field pl-8"
                        />
                      </div>
                    </div>

                    {formError && <p className="text-sm font-medium text-red-700">{formError}</p>}

                    <button
                      type="submit"
                      className="btn btn-primary w-full"
                    >
                      Create alert
                    </button>
                  </form>
                </div>

              </div>
            )}

            {/* ── Step 2: Auth prompt ───────────────────────────────────── */}
            {step === 'auth' && (
              <div
                key="auth"
              >
                {/* Alert summary pill */}
                <div className="mb-6 bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium text-slate-900">{originName || origin} → <span className="capitalize">{destinationLabel || destination}</span></span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-600">{flexibilityLabel(flexibility, customDateStart, customDateEnd)}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-600">{tripDays} days</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-600">Under ${Number(maxPrice).toLocaleString()}</span>
                  <button
                    onClick={() => setStep('form')}
                    className="ml-auto text-xs text-slate-600 hover:text-brand transition"
                  >
                    Edit
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl  overflow-hidden">
                  {/* Tabs */}
                  <div className="flex border-b border-slate-200">
                    {(['signup', 'signin'] as AuthMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => { setAuthMode(mode); setAuthError(''); }}
                        className={`flex-1 py-3.5 text-sm font-medium transition-colors ${
                          authMode === mode
                            ? 'text-slate-900 border-b-2 border-brand bg-white'
                            : 'text-slate-600 hover:text-slate-900 bg-slate-50'
                        }`}
                      >
                        {mode === 'signup' ? 'Create account' : 'Sign in'}
                      </button>
                    ))}
                  </div>

                  <div className="p-8">
                    <p className="text-sm text-slate-600 mb-5">
                      {authMode === 'signup'
                        ? 'Create a free account to save this alert and manage it any time.'
                        : 'Sign in to attach this alert to your existing account.'}
                    </p>

                    {authMode === 'signup' ? (
                      <form onSubmit={handleSignUp} className="space-y-4">
                        <div>
                          <label className="label">Name</label>
                          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" className="field" />
                        </div>
                        <div>
                          <label className="label">Email</label>
                          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field" />
                        </div>
                        <div>
                          <label className="label">Password</label>
                          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" className="field" />
                        </div>
                        {authError && <p className="text-sm font-medium text-red-700">{authError}</p>}
                        <p className="text-[13px] leading-5 text-slate-600">
                          By creating an account you agree to our <Link href="/terms" target="_blank" className="link">terms</Link>. Our <Link href="/privacy" target="_blank" className="link">privacy page</Link> says what we collect.
                        </p>
                        <button
                          type="submit"
                          disabled={authStatus === 'submitting'}
                          className="btn btn-primary w-full"
                        >
                          {authStatus === 'submitting' ? 'Creating account…' : 'Create account & save alert'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleSignIn} className="space-y-4">
                        <div>
                          <label className="label">Email</label>
                          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field" />
                        </div>
                        <div>
                          <label className="label">Password</label>
                          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="field" />
                        </div>
                        {authError && <p className="text-sm font-medium text-red-700">{authError}</p>}
                        <button
                          type="submit"
                          disabled={authStatus === 'submitting'}
                          className="btn btn-primary w-full"
                        >
                          {authStatus === 'submitting' ? 'Signing in…' : 'Sign in & save alert'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── Step 3: Pending email confirmation ───────────────────── */}
            {step === 'pending' && (
              <div
                key="pending"
                className="panel p-6 md:p-8 text-center"
              >
                <div className="w-14 h-14 rounded-full bg-brand/10 flex items-center justify-center mx-auto mb-5">
                  <Mail className="w-7 h-7 text-brand" strokeWidth={1.75} />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Check your inbox</h2>
                <p className="text-[15px] text-slate-600">
                  We sent a confirmation link to{' '}
                  <span className="font-medium text-slate-700">{email}</span>.
                </p>
                <p className="text-slate-600 text-xs mt-1 mb-6">
                  Click the link in the email to confirm your account. Your alert is already saved.
                </p>
                <a
                  href="/login"
                  className="btn btn-secondary"
                >
                  Go to sign in
                </a>
              </div>
            )}

            {/* ── Step 4: Success ───────────────────────────────────────── */}
            {step === 'success' && (
              <div
                key="success"
                className="panel p-6 md:p-8 text-center"
              >
                <div className="w-14 h-14 rounded-full bg-brand/10 flex items-center justify-center mx-auto mb-5">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-brand">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Alert saved!</h2>
                <p className="text-[15px] text-slate-600">
                  We&apos;ll email <span className="font-medium text-slate-700">{email}</span> when{' '}
                  <span className="font-medium text-slate-700 capitalize">{originName || origin} → {destinationLabel || destination}</span> drops below{' '}
                  <span className="font-medium text-slate-700">${Number(maxPrice).toLocaleString()}</span>.
                </p>
                <p className="text-slate-600 text-xs mt-1 mb-6">We check a few of your dates every day.</p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => router.push('/account')}
                    className="btn btn-primary"
                  >
                    My account
                  </button>
                  <button
                    onClick={() => { setStep('form'); setOrigin(''); setOriginName(''); setDestination(''); setDestinationLabel(''); setMaxPrice(''); setFlexibility('anytime'); setTripDays(7); setName(''); setEmail(''); setPassword(''); }}
                    className="btn btn-secondary"
                  >
                    Add another alert
                  </button>
                </div>
              </div>
            )}
        </div>
      </section>

      <Footer />
    </div>
  );
}

export default function AlertsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AlertsContent />
    </Suspense>
  );
}
