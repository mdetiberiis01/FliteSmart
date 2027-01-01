import { within } from '../utils/within';
import { getSupabase } from './client';

/** Tells our own API who is signed in. Empty for visitors, or if the sign-in can't be refreshed quickly. */
export async function authHeader(): Promise<Record<string, string>> {
  const session = await within(3_000, getSupabase().auth.getSession());
  const token = session?.data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
