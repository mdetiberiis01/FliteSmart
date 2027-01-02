import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from './client';

export interface UserAlert {
  id: string;
  email: string;
  origin: string;
  origin_name?: string;
  destination: string;
  max_price: number;
  flexibility?: string;
  custom_date_start?: string;
  custom_date_end?: string;
  trip_days?: number;
  created_at: string;
  last_alerted_at: string | null;
  is_active: boolean;
  last_checked_at?: string | null;
  last_seen_price?: number | null;
  last_attempted_at?: string | null;
}

export async function getUserAlerts(): Promise<UserAlert[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('price_alerts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as UserAlert[];
}

export async function deactivateAlert(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('price_alerts')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
}

export async function deleteAlert(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('price_alerts')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

export async function reactivateAlert(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('price_alerts')
    .update({ is_active: true })
    .eq('id', id);

  if (error) throw error;
}

/** Updates an alert only if it belongs to `userId`. Returns false when no such alert exists. */
export async function updateAlert(
  client: SupabaseClient,
  userId: string,
  id: string,
  fields: { origin: string; origin_name?: string; destination: string; max_price: number; flexibility?: string; custom_date_start?: string; custom_date_end?: string; trip_days?: number },
): Promise<boolean> {
  const { data, error } = await client
    .from('price_alerts')
    .update({
      ...fields,
      // Clear old custom dates, and let the changed alert email again straight away
      custom_date_start: fields.custom_date_start ?? null,
      custom_date_end: fields.custom_date_end ?? null,
      last_alerted_at: null,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');

  if (error) throw error;
  return (data ?? []).length > 0;
}
