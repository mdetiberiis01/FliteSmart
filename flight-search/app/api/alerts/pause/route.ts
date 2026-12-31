import { NextRequest, NextResponse } from 'next/server';
import { isValidPauseToken } from '@/lib/alerts/pause-link';
import { pauseAlert } from '@/lib/supabase/alerts';

// POST only: mail scanners open links in emails, and that must not pause anything.
export async function POST(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const token = req.nextUrl.searchParams.get('token') ?? '';
  if (!id || !isValidPauseToken(id, token)) {
    return NextResponse.json({ error: 'This link is not valid' }, { status: 403 });
  }
  try {
    await pauseAlert(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[alerts/pause] error:', err);
    return NextResponse.json({ error: 'Could not pause the alert' }, { status: 500 });
  }
}
