import type { AlertInput } from '../alerts/input';
import { isSameAlert } from '../alerts/rules';
import { getSupabaseAdmin } from './client';

export interface PriceAlert {
  id?: string;
  email: string;
  origin: string;
  origin_name?: string;
  destination: string;
  max_price: number;
  user_id?: string;
  flexibility?: string;
  custom_date_start?: string;
  custom_date_end?: string;
  trip_days?: number;
  created_at?: string;
  last_alerted_at?: string | null;
  is_active?: boolean;
  // Added by migration 0002, so absent until it has been run
  last_alerted_price?: number | null;
  last_checked_at?: string | null;
  last_seen_price?: number | null;
  check_count?: number;
  // Added by migration 0005
  last_attempted_at?: string | null;
}

/** True when the database does not have a migration's columns yet. */
function isMissingColumn(error: { code?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204';
}

/** The address to email about someone's alerts, or null if they haven't confirmed it or have no account. */
export async function getConfirmedEmail(userId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(userId);
  if (error && error.status !== 404) throw error;
  return data.user?.email_confirmed_at ? data.user.email ?? null : null;
}

/** Thrown when someone already has as many active alerts as they may. The message is for them. */
export class AlertLimitError extends Error {
  constructor(max: number) {
    super(`You can have ${max} active alerts at a time. Pause or delete one to add another.`);
  }
}

/** Saves an alert, unless the same one is already active. */
export async function saveAlert(alert: AlertInput & { email: string; user_id: string }, maxActive: number) {
  const supabase = getSupabaseAdmin();

  const existing = await supabase.from('price_alerts').select('*').eq('user_id', alert.user_id).eq('is_active', true);
  if (existing.error) throw existing.error;
  const active = existing.data as PriceAlert[];
  // Saving the same alert twice would check it, and email about it, twice.
  const same = active.find((saved) => isSameAlert(saved, alert));
  if (same) return same;
  if (active.length >= maxActive) throw new AlertLimitError(maxActive);

  const { data, error } = await supabase
    .from('price_alerts')
    .insert({
      email: alert.email,
      origin: alert.origin,
      origin_name: alert.origin_name,
      destination: alert.destination,
      max_price: alert.max_price,
      user_id: alert.user_id,
      flexibility: alert.flexibility ?? null,
      custom_date_start: alert.custom_date_start ?? null,
      custom_date_end: alert.custom_date_end ?? null,
      trip_days: alert.trip_days ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as PriceAlert;
}

const PAGE_SIZE = 1000; // Supabase returns at most 1,000 rows per request

export async function getActiveAlerts(): Promise<PriceAlert[]> {
  const alerts: PriceAlert[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getSupabaseAdmin()
      .from('price_alerts')
      .select('*')
      .eq('is_active', true)
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    alerts.push(...data as PriceAlert[]);
    if (data.length < PAGE_SIZE) return alerts;
  }
}

/**
 * Marks alerts as being checked, and returns the ones no other run got to first today.
 * This stops two deployments with the same daily job from paying for the same lookups.
 */
export async function claimChecks(ids: string[], now = new Date()): Promise<string[]> {
  const cutoff = new Date(now.getTime() - 20 * 60 * 60 * 1000).toISOString();
  // Before migration 0005, the time of the last check is all there is to go by.
  for (const column of ['last_attempted_at', 'last_checked_at']) {
    const { data, error } = await getSupabaseAdmin()
      .from('price_alerts')
      .update({ [column]: now.toISOString() })
      .in('id', ids)
      .or(`${column}.is.null,${column}.lt.${cutoff}`)
      .select('id');
    if (!error) return data.map((row) => row.id as string);
    if (!isMissingColumn(error)) throw error;
  }
  return ids;
}

/**
 * Records that prices came back. `checkCount` moves the alerts on to their next dates, so leave it
 * out to look at the same dates again tomorrow.
 */
export async function recordChecked(ids: string[], { price, checkCount }: { price?: number; checkCount?: number }) {
  if (!ids.length) return;
  const { error } = await getSupabaseAdmin()
    .from('price_alerts')
    .update({
      last_checked_at: new Date().toISOString(),
      ...(price !== undefined && { last_seen_price: price }),
      ...(checkCount !== undefined && { check_count: checkCount }),
    })
    .in('id', ids);

  if (error && !isMissingColumn(error)) throw error;
}

export async function markAlerted(id: string, price: number) {
  const supabase = getSupabaseAdmin();
  const last_alerted_at = new Date().toISOString();
  const { error } = await supabase
    .from('price_alerts')
    .update({ last_alerted_at, last_alerted_price: price })
    .eq('id', id);

  if (!error) return;
  if (!isMissingColumn(error)) throw error;
  const retry = await supabase.from('price_alerts').update({ last_alerted_at }).eq('id', id);
  if (retry.error) throw retry.error;
}

export async function pauseAlert(id: string) {
  const { error } = await getSupabaseAdmin()
    .from('price_alerts')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
}
