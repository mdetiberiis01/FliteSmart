import { NextRequest, NextResponse } from 'next/server';
import { readAlert } from '@/lib/alerts/input';
import { MAX_ALERTS_PER_PERSON } from '@/lib/search/search-budget';
import { AlertLimitError, saveAlert } from '@/lib/supabase/alerts';
import { updateAlert } from '@/lib/supabase/user-alerts';
import { getRequestUser } from '@/lib/supabase/request-auth';

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  try {
    const auth = await getRequestUser(req);
    if (!auth?.user.email) return refuse('Please sign in to create an alert', 401);

    const read = readAlert(await req.json());
    if ('error' in read) return refuse(read.error, 400);

    await saveAlert({ ...read.alert, email: auth.user.email, user_id: auth.user.id }, MAX_ALERTS_PER_PERSON);
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AlertLimitError) return refuse(err.message, 409);
    console.error('[alerts] POST error:', err);
    return refuse('We couldn’t save your alert. Please try again.', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getRequestUser(req);
    if (!auth) return refuse('Please sign in to edit this alert', 401);

    const body = await req.json();
    const read = readAlert(body);
    if ('error' in read) return refuse(read.error, 400);
    if (typeof body.id !== 'string' || !(await updateAlert(auth.client, auth.user.id, body.id, read.alert))) {
      return refuse('Alert not found', 404);
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[alerts] PATCH error:', err);
    return refuse('We couldn’t save your alert. Please try again.', 500);
  }
}
