import { getSupabaseAdmin } from '../supabase/client';
import { keyedHash, networkHash } from '../utils/visitor-network';

/**
 * Confirmation emails we send in any 24 hours. Resend's free plan allows 100 emails a day, so the
 * site's limit leaves room for price alerts.
 */
const PER_EMAIL = 5;
const PER_NETWORK = 10;
const WHOLE_SITE = 60;

const REASONS: Record<string, string> = {
  email: 'We’ve already sent several emails to that address today. Check your spam folder, or try again tomorrow.',
  network: 'Too many sign-ups from your internet connection today. Please try again tomorrow.',
  site: 'We can’t send any more sign-up emails today. Please try again tomorrow.',
};

/** Counts one confirmation email. Returns why it can't be sent, or null when it can. */
export async function signupLimitReached(req: Request, email: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().rpc('claim_signup_email', {
    p_email: keyedHash(`email:${email.toLowerCase()}`),
    p_network: networkHash(req),
    p_email_limit: PER_EMAIL,
    p_network_limit: PER_NETWORK,
    p_site_limit: WHOLE_SITE,
  });
  if (error) {
    // Also the case until migration 0005 has been run. Nobody should be locked out because of it.
    console.error('[signup] not limited:', error.message);
    return null;
  }
  return REASONS[data as string] ?? null;
}
