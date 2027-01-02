import { getSupabase } from './client';

export async function signIn(email: string, password: string) {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/** Uses the link from a confirmation email, which also signs the person in. */
export async function confirmEmail(tokenHash: string) {
  const { error } = await getSupabase().auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
  if (error) throw error;
}

export async function signOut() {
  const supabase = getSupabase();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function sendPasswordReset(email: string) {
  const supabase = getSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/reset-password',
  });
  if (error) throw error;
}

export async function updatePassword(newPassword: string) {
  const supabase = getSupabase();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function getUser() {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}

export async function getAccessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}

export async function updateName(fullName: string) {
  const supabase = getSupabase();
  const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
  if (error) throw error;
}

export async function updateHomeAirport(iataCode: string, airportName: string) {
  const supabase = getSupabase();
  const { error } = await supabase.auth.updateUser({
    data: { home_airport: iataCode, home_airport_name: airportName },
  });
  if (error) throw error;
}
