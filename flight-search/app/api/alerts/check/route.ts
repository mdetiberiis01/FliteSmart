import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { runDailyChecks } from '@/lib/alerts/daily-run';
import { sendRunProblems } from '@/lib/resend/send-run-problems';

/** The longest Vercel allows on every plan. The run stops starting searches well before this. */
export const maxDuration = 300;

function isAuthorized(req: NextRequest): boolean {
  // Each run spends paid searches and sends email, so a deployed build must have a secret.
  if (!process.env.CRON_SECRET) return process.env.NODE_ENV !== 'production';
  const bearer = req.headers.get('authorization');
  const legacy = req.headers.get('x-cron-secret');
  return bearer === `Bearer ${process.env.CRON_SECRET}` || legacy === process.env.CRON_SECRET;
}

async function run(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let problems: string[];
  let response: NextResponse;
  try {
    const report = await runDailyChecks();
    problems = report.problems;
    response = NextResponse.json(report);
  } catch (err) {
    console.error('[alerts/check] error:', err);
    problems = ['The run stopped before it could check any alerts.'];
    response = NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
  if (problems.length) {
    await sendRunProblems(problems).catch((err) => console.error('[alerts/check] owner not told:', err));
  }

  // On a quiet day nobody would trigger the homepage's own refresh, and it could show departed trips.
  revalidatePath('/');
  return response;
}

export { run as GET, run as POST };
