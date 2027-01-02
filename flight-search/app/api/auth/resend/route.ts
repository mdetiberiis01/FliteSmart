import { NextRequest, NextResponse } from 'next/server';
import { resendConfirmation } from '@/lib/auth/confirmation';
import { nextPath } from '@/lib/auth/next-path';
import { signupLimitReached } from '@/lib/auth/signup-limits';
import { isEmail } from '@/lib/utils/is-email';

/** Sends a new confirmation link. The answer is the same whether or not the address has an account. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) ?? {};
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!isEmail(email)) return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });

  try {
    const limit = await signupLimitReached(req, email);
    if (limit) return NextResponse.json({ error: limit }, { status: 429 });
    await resendConfirmation(email, nextPath(body.next, '/account/alerts'));
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[auth/resend] error:', err);
    return NextResponse.json({ error: 'We couldn’t send the email. Please try again in a few minutes.' }, { status: 500 });
  }
}
