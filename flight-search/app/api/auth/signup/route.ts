import { NextRequest, NextResponse } from 'next/server';
import { readAlert, type AlertInput } from '@/lib/alerts/input';
import { createAccount } from '@/lib/auth/confirmation';
import { nextPath } from '@/lib/auth/next-path';
import { signupLimitReached } from '@/lib/auth/signup-limits';
import { AlertLimitError, saveAlert } from '@/lib/supabase/alerts';
import { MAX_ALERTS_UNCONFIRMED } from '@/lib/search/search-budget';
import { isEmail } from '@/lib/utils/is-email';

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Creates an account, with a first price alert if one was filled in. Both wait for the email to be confirmed. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) ?? {};
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const name = typeof body.name === 'string' ? body.name.replace(/[\s\p{C}]+/gu, ' ').trim() : '';
  const { password } = body;

  if (!name || name.length > 80) return refuse('Enter your name, in 80 characters or fewer');
  if (!isEmail(email)) return refuse('Enter a valid email address');
  // Only the first 72 bytes of a password are ever checked.
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
    return refuse('Choose a password of 6 to 72 characters');
  }
  let alert: AlertInput | undefined;
  if (body.alert) {
    const read = readAlert(body.alert);
    if ('error' in read) return refuse(read.error);
    alert = read.alert;
  }

  try {
    const limit = await signupLimitReached(req, email);
    if (limit) return refuse(limit, 429);

    const account = await createAccount({ email, password, name });
    let alertSaved = false;
    if (alert) {
      try {
        await saveAlert({ ...alert, email, user_id: account.userId }, MAX_ALERTS_UNCONFIRMED);
        alertSaved = true;
      } catch (err) {
        // The account still works, so finish signing up and say that the alert is missing.
        if (!(err instanceof AlertLimitError)) console.error('[auth/signup] alert not saved:', err);
      }
    }
    await account.sendEmail(nextPath(body.next, '/account/alerts'));
    return NextResponse.json({ alertSaved });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'email_exists' || code === 'user_already_exists') {
      return refuse('You already have an account with this email. Sign in instead.', 409);
    }
    if (code === 'weak_password') return refuse('That password is too easy to guess. Please choose another.');
    if (code === 'email_address_invalid') return refuse('Enter a valid email address');
    console.error('[auth/signup] error:', err);
    return refuse('We couldn’t create your account. Please try again in a few minutes.', 500);
  }
}
