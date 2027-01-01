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
}

/** True when the database does not have migration 0002's columns yet. */
function isMissingColumn(error: { code?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204';
}

/** Confirms that an account exists and uses this email, so nobody can add alerts for someone else. */
export async function accountHasEmail(userId: string, email: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(userId);
  if (error || !data.user?.email) return false;
  return data.user.email.toLowerCase() === email.trim().toLowerCase();
}

export async function saveAlert(alert: Omit<PriceAlert, 'id' | 'created_at' | 'last_alerted_at' | 'is_active'>) {
  const supabase = getSupabaseAdmin();

  // Saving the same alert twice would check it, and email about it, twice.
  if (alert.user_id) {
    const existing = await supabase
      .from('price_alerts')
      .select('*')
      .eq('user_id', alert.user_id)
      .eq('is_active', true)
      .eq('destination', alert.destination);
    if (existing.error) throw existing.error;
    const same = (existing.data as PriceAlert[]).find((saved) => isSameAlert(saved, alert));
    if (same) return same;
  }

  const { data, error } = await supabase
    .from('price_alerts')
    .insert({
      email: alert.email,
      origin: alert.origin,
      origin_name: alert.origin_name,
      destination: alert.destination,
      max_price: alert.max_price,
      user_id: alert.user_id ?? null,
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

export async function getActiveAlerts(): Promise<PriceAlert[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('price_alerts')
    .select('*')
    .eq('is_active', true);

  if (error) throw error;
  return (data ?? []) as PriceAlert[];
}

/**
 * Marks an alert as checked, and returns false if another run got to it first today.
 * This stops two deployments with the same daily job from paying for the same lookups.
 */
export async function claimCheck(alert: PriceAlert, now = new Date()): Promise<boolean> {
  const cutoff = new Date(now.getTime() - 20 * 60 * 60 * 1000).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('price_alerts')
    .update({ last_checked_at: now.toISOString(), check_count: (alert.check_count ?? 0) + 1 })
    .eq('id', alert.id!)
    .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
    .select('id');

  if (error) {
    if (isMissingColumn(error)) return true;
    throw error;
  }
  return (data ?? []).length > 0;
}

export async function recordSeenPrice(id: string, price: number) {
  const { error } = await getSupabaseAdmin()
    .from('price_alerts')
    .update({ last_seen_price: price })
    .eq('id', id);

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
