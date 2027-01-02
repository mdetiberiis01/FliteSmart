import { sendConfirmationEmail } from '../resend/send-confirmation-email';
import { SITE_URL } from '../site';
import { getSupabaseAdmin } from '../supabase/client';

/** Preview deployments link back to themselves. */
function appUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.VERCEL_ENV === 'production') return SITE_URL;
  return process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000';
}

interface Link {
  userId: string;
  tokenHash: string;
}

/** A new link replaces the last one. Without a password, this fails if there is no account yet. */
async function makeLink(email: string, password = '', name?: string): Promise<Link> {
  const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
    type: 'signup', email, password, options: name ? { data: { full_name: name } } : undefined,
  });
  if (error) throw error;
  return { userId: data.user.id, tokenHash: data.properties.hashed_token };
}

/**
 * The link opens our own page, which confirms the address and says what happened. Supabase's own
 * link would also be used up by mail scanners that open every link in an email.
 */
function sendLink(email: string, { tokenHash }: Link, next?: string): Promise<void> {
  const query = new URLSearchParams({ token_hash: tokenHash, ...(next ? { next } : {}) });
  return sendConfirmationEmail(email, `${appUrl()}/auth/confirm?${query}`);
}

/** Creates an account that can't be used until its email is confirmed. Throws if the address has one. */
export async function createAccount({ email, password, name }: { email: string; password: string; name: string }) {
  const { userId } = await makeLink(email, password, name);
  // If someone else signed up with this address before and never confirmed it, Supabase keeps
  // their password. It must be this person's, or the other could sign in once it is confirmed.
  const { error } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { password });
  if (error) throw error;
  // Changing the password cancels the first link.
  const link = await makeLink(email, password, name);
  return { userId, sendEmail: (next?: string) => sendLink(email, link, next) };
}

/** Sends a new link if an account is waiting to be confirmed. Otherwise does nothing. */
export async function resendConfirmation(email: string, next?: string): Promise<void> {
  const link = await makeLink(email).catch((err) => {
    if (['email_exists', 'user_already_exists', 'validation_failed'].includes(err?.code)) return null;
    throw err;
  });
  if (link) await sendLink(email, link, next);
}
