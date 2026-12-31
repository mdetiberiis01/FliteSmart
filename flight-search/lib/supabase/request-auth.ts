import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

/**
 * Identifies the signed-in user from a request's `Authorization: Bearer <token>`
 * header. The token is verified by Supabase, and the returned client acts as that
 * user, so row-level security applies to everything it does.
 */
export async function getRequestUser(
  req: Request,
): Promise<{ user: User; client: SupabaseClient } | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, client };
}
