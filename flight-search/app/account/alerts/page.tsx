'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bell, Plus } from 'lucide-react';
import { getUser } from '@/lib/supabase/auth';
import { getUserAlerts, deactivateAlert, deleteAlert, reactivateAlert, UserAlert } from '@/lib/supabase/user-alerts';
import { AccountShell } from '@/components/account/AccountShell';
import { flexibilityLabel } from '@/components/search/DateFlexibilityPicker';
import { tripLengthLabel } from '@/components/search/TripLengthPicker';
import { datesHavePassed, lastCheckFailed } from '@/lib/alerts/rules';
import { MAX_ALERTS_PER_PERSON } from '@/lib/search/search-budget';
import { formatPrice } from '@/lib/utils/format-price';

export default function AlertsPage() {
  const router = useRouter();
  const [alerts, setAlerts] = useState<UserAlert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const u = await getUser();
      if (!u) { router.push('/login'); return; }
      try {
        setAlerts(await getUserAlerts());
      } catch {
        toast.error('Could not load alerts');
      }
      setLoading(false);
    }
    load();
  }, [router]);

  /** Applies a change on the server, then on the page. */
  async function change(action: () => Promise<void>, update: (list: UserAlert[]) => UserAlert[], done: string) {
    try {
      await action();
      setAlerts(update);
      toast.success(done);
    } catch {
      toast.error('Could not update the alert. Please try again.');
    }
  }

  const setActive = (id: string, is_active: boolean) => (list: UserAlert[]) =>
    list.map((a) => (a.id === id ? { ...a, is_active } : a));
  const handleDeactivate = (id: string) => change(() => deactivateAlert(id), setActive(id, false), 'Alert paused');
  const handleDelete = (id: string) => change(() => deleteAlert(id), (list) => list.filter((a) => a.id !== id), 'Alert deleted');

  const active = alerts.filter((a) => a.is_active);
  const paused = alerts.filter((a) => !a.is_active);

  function handleReactivate(id: string) {
    if (active.length >= MAX_ALERTS_PER_PERSON) {
      toast.error(`You can have ${MAX_ALERTS_PER_PERSON} active alerts at a time. Pause or delete one first.`);
      return;
    }
    change(() => reactivateAlert(id), setActive(id, true), 'Alert resumed');
  }

  return (
    <AccountShell
      title="Price alerts"
      action={
        <Link
          href="/account/add-alert"
          className="btn btn-primary btn-sm"
        >
          <Plus className="w-4 h-4" />
          New alert
        </Link>
      }
    >
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="panel h-20 animate-pulse" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="panel p-10 text-center">
          <Bell className="mx-auto mb-4 h-7 w-7 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="font-semibold text-slate-900 mb-1">No alerts yet</h2>
          <p className="text-[15px] text-slate-600 mb-6">
            Create an alert and we’ll email you when the price drops.
          </p>
          <Link
            href="/account/add-alert"
            className="btn btn-primary"
          >
            Create your first alert
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {active.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">Active ({active.length})</h2>
              {active.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onDeactivate={handleDeactivate}
                  onReactivate={handleReactivate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
          {paused.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">Paused ({paused.length})</h2>
              {paused.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onDeactivate={handleDeactivate}
                  onReactivate={handleReactivate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </AccountShell>
  );
}

function AlertCard({
  alert,
  onDeactivate,
  onReactivate,
  onDelete,
}: {
  alert: UserAlert;
  onDeactivate: (id: string) => void;
  onReactivate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const passed = datesHavePassed(alert);
  const day = (date: string) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const trip = [
    `Under ${formatPrice(alert.max_price)}`,
    flexibilityLabel(alert.flexibility ?? 'anytime', alert.custom_date_start?.slice(0, 10), alert.custom_date_end?.slice(0, 10)),
    alert.trip_days ? tripLengthLabel(alert.trip_days) : null,
  ].filter(Boolean).join(' · ');
  const activity = [
    alert.last_checked_at ? `Checked ${day(alert.last_checked_at)}` : alert.last_checked_at === null ? 'Not checked yet' : null,
    alert.last_seen_price ? `best price ${formatPrice(Number(alert.last_seen_price))}` : null,
    alert.last_alerted_at ? `last emailed ${day(alert.last_alerted_at)}` : null,
  ].filter(Boolean).join(' · ');
  const attempted = alert.last_attempted_at ? new Date(alert.last_attempted_at) : null;
  const failed = attempted && alert.is_active && lastCheckFailed(alert)
    ? `Couldn’t check ${attempted.toDateString() === new Date().toDateString() ? 'today' : `on ${day(alert.last_attempted_at!)}`}. We’ll try again soon.`
    : null;
  const actionClass = 'btn btn-secondary btn-sm';

  return (
    <div className="panel flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        <h3 className="font-semibold text-slate-900">
          {alert.origin_name || alert.origin} to <span className="capitalize">{alert.destination}</span>
        </h3>
        <p className="mt-0.5 text-sm text-slate-700">{trip}</p>
        {passed ? (
          <p className="mt-0.5 text-sm font-medium text-amber-800">These dates have passed. Edit the alert to choose new ones.</p>
        ) : (
          <>
            {failed && <p className="mt-0.5 text-sm font-medium text-amber-800">{failed}</p>}
            {activity && <p className="mt-0.5 text-sm text-slate-600">{activity}</p>}
          </>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link href={`/account/edit-alert/${alert.id}`} className={actionClass}>Edit</Link>
        {alert.is_active ? (
          <button type="button" onClick={() => onDeactivate(alert.id)} className={actionClass}>Pause</button>
        ) : (
          <button type="button" onClick={() => onReactivate(alert.id)} className={actionClass}>Resume</button>
        )}
        <button type="button" onClick={() => onDelete(alert.id)} className={`${actionClass} text-red-700`}>Delete</button>
      </div>
    </div>
  );
}
