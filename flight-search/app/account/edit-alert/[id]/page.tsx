'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { getAccessToken, getUser } from '@/lib/supabase/auth';
import { getUserAlerts, UserAlert } from '@/lib/supabase/user-alerts';
import { OriginInput } from '@/components/search/OriginInput';
import { DestinationInput } from '@/components/search/DestinationInput';
import { DateFlexibilityPicker } from '@/components/search/DateFlexibilityPicker';
import { TripLengthPicker } from '@/components/search/TripLengthPicker';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import type { SearchParams } from '@/types/search';
import type { User } from '@supabase/supabase-js';

type Status = 'idle' | 'submitting' | 'error';
type Flexibility = SearchParams['flexibility'];

export default function EditAlertPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [user, setUser] = useState<User | null>(null);
  const [origin, setOrigin] = useState('');
  const [originName, setOriginName] = useState('');
  const [destination, setDestination] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [flexibility, setFlexibility] = useState<Flexibility>('anytime');
  const [customDateStart, setCustomDateStart] = useState('');
  const [customDateEnd, setCustomDateEnd] = useState('');
  const [tripDays, setTripDays] = useState<number>(7);
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function load() {
      const u = await getUser();
      if (!u) { router.push('/login'); return; }
      setUser(u);

      const alerts = await getUserAlerts();
      const alert = alerts.find((a: UserAlert) => a.id === id);
      if (!alert) { router.push('/account'); return; }

      setOrigin(alert.origin);
      setOriginName(alert.origin_name ?? '');
      setDestination(alert.destination);
      setMaxPrice(String(alert.max_price));
      if (alert.flexibility) setFlexibility(alert.flexibility as Flexibility);
      if (alert.custom_date_start) setCustomDateStart(alert.custom_date_start);
      if (alert.custom_date_end) setCustomDateEnd(alert.custom_date_end);
      if (alert.trip_days) setTripDays(alert.trip_days);
    }
    load();
  }, [router, id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setStatus('submitting');
    setErrorMsg('');

    try {
      const token = await getAccessToken();
      if (!token) { router.push('/login'); return; }

      const res = await fetch('/api/alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id,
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

      router.push('/account/alerts');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong');
      setStatus('error');
    }
  }

  return (
    <div className="min-h-screen flex flex-col">

      <Nav />

      <section className="bg-slate-100 px-4 py-10 md:py-14 flex-1">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-bold text-navy tracking-tight mb-1.5">Edit alert</h1>
            <p className="text-[15px] text-slate-600">
              Update your route or price target.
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
                  {status === 'submitting' ? 'Saving…' : 'Save changes'}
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
