'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { getUser } from '@/lib/supabase/auth';
import { authHeader } from '@/lib/supabase/auth-header';
import { OriginInput } from '@/components/search/OriginInput';
import { DestinationInput } from '@/components/search/DestinationInput';
import { DateFlexibilityPicker } from '@/components/search/DateFlexibilityPicker';
import { TripLengthPicker } from '@/components/search/TripLengthPicker';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import type { SearchParams } from '@/types/search';
import type { User } from '@supabase/supabase-js';

type Status = 'idle' | 'submitting' | 'success' | 'error';
type Flexibility = SearchParams['flexibility'];

function AddAlertContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [origin, setOrigin] = useState(searchParams.get('origin') || '');
  const [originName, setOriginName] = useState(searchParams.get('originName') || '');
  const [destination, setDestination] = useState(searchParams.get('destination') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [flexibility, setFlexibility] = useState<Flexibility>((searchParams.get('flexibility') as Flexibility) || 'anytime');
  const [customDateStart, setCustomDateStart] = useState(searchParams.get('customDateStart') || '');
  const [customDateEnd, setCustomDateEnd] = useState(searchParams.get('customDateEnd') || '');
  const [tripDays, setTripDays] = useState<number>(Number(searchParams.get('tripDays')) || 7);
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function load() {
      const u = await getUser();
      if (!u) {
        // Come back to the same filled-in form
        router.replace(`/login?${new URLSearchParams({ next: `/account/add-alert?${searchParams}` })}`);
        return;
      }
      setUser(u);
    }
    load();
  }, [router, searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setStatus('submitting');
    setErrorMsg('');

    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...await authHeader() },
        body: JSON.stringify({
          origin,
          originName,
          destination,
          maxPrice: Number(maxPrice),
          flexibility,
          customDateStart: flexibility === 'custom' ? customDateStart : undefined,
          customDateEnd: flexibility === 'custom' ? customDateEnd : undefined,
          tripDays,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Something went wrong');
      }

      toast.success('Price alert created');
      router.push('/account/alerts');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong');
      setStatus('error');
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">

      <Nav />

      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Add a price alert</h1>
            <p className="text-[15px] text-slate-600">
              We&apos;ll email you when the price drops below your target, or when a fare is 30% or more below average.
            </p>
          </div>

          <div className="panel p-6 md:p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
                {/* Row 1: From / To */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <OriginInput
                    value={origin}
                    displayName={originName}
                    onChange={(code, name) => {
                      setOrigin(code);
                      setOriginName(name);
                    }}
                  />
                  <DestinationInput
                    value={destination}
                    displayName={destination === searchParams.get('destination') ? searchParams.get('destinationLabel') ?? undefined : undefined}
                    onChange={(val) => setDestination(val)}
                  />
                </div>

                {/* Row 2: When / Trip length */}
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
                  <label className="label">Email me when the price is below</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 text-[15px] pointer-events-none">$</span>
                    <input
                      type="number"
                      required
                      min={1}
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      placeholder="800"
                      inputMode="numeric"
                    className="field pl-8"
                    />
                  </div>
                </div>

                {status === 'error' && (
                  <p className="text-sm font-medium text-red-700">{errorMsg}</p>
                )}

                <div className="flex items-center justify-between">
                  <Link href="/account/alerts" className="link text-[15px]">
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={status === 'submitting'}
                    className="btn btn-primary"
                  >
                    {status === 'submitting' ? 'Saving…' : 'Create alert'}
                  </button>
                </div>
              </form>
          </div>
        </div>
      </section>

      <Footer />

    </div>
  );
}

export default function AddAlertPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AddAlertContent />
    </Suspense>
  );
}
