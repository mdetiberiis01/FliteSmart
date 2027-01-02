import { escapeHtml } from '../utils/escape-html';
import { sendEmail } from './send';

const MAX_LISTED = 20;

/** Tells the site's owner what went wrong in the daily alert run. Names trips, never people. */
export async function sendRunProblems(problems: string[]): Promise<void> {
  const more = problems.length - MAX_LISTED;
  const lines = [...problems.slice(0, MAX_LISTED), ...(more > 0 ? [`And ${more} more.`] : [])];
  await sendEmail({
    from: 'FliteSmart <alerts@flitesmart.com>',
    to: process.env.ALERTS_OWNER_EMAIL || 'hello@flitesmart.com',
    subject: 'FliteSmart: today’s price alert check had problems',
    html: `<div style="font-family:sans-serif;max-width:520px;color:#0f172a;font-size:15px;line-height:1.6;">
      <p>Some price alerts weren’t checked or sent today:</p>
      <ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
      <p>They’ll be tried again on a later day. If this keeps happening, look at your SerpApi and Resend accounts, then the site’s logs in Vercel.</p>
    </div>`,
  });
}
