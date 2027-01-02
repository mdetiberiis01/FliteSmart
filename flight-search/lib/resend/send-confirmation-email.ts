import { escapeHtml } from '../utils/escape-html';
import { sendEmail } from './send';

const FROM = process.env.RESEND_FROM_EMAIL || 'FliteSmart <noreply@flitesmart.com>';

export function sendConfirmationEmail(to: string, confirmUrl: string): Promise<void> {
  return sendEmail({ from: FROM, to, subject: 'Confirm your FliteSmart account', html: buildHtml(confirmUrl) });
}

/** Holds nothing the person typed, because anyone can ask for this email to go to someone else. */
function buildHtml(confirmUrl: string): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#e9edff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#e9edff;padding:40px 20px;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:480px;">
        <tr><td align="center" style="padding-bottom:24px;">
          <span style="font-size:20px;font-weight:700;color:#2440e6;letter-spacing:-0.5px;">FliteSmart</span>
        </td></tr>
        <tr><td style="background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;padding:40px 36px;">
          <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Confirm your email</h1>
          <p style="margin:0 0 24px;font-size:15px;color:#64748b;line-height:1.6;">
            Thanks for joining FliteSmart! Click the button below to confirm your email address and activate your account.
          </p>
          <a href="${escapeHtml(confirmUrl)}"
             style="display:inline-block;background:#2440e6;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 32px;border-radius:12px;">
            Confirm email
          </a>
          <p style="margin:24px 0 0;font-size:13px;color:#64748b;line-height:1.6;">
            If you didn't create a FliteSmart account, you can safely ignore this email.<br />
            This link stops working after a while. You can ask for a new one on the page it opens.
          </p>
        </td></tr>
        <tr><td align="center" style="padding-top:24px;">
          <p style="font-size:12px;color:#64748b;margin:0;">© ${year} FliteSmart &middot; Not affiliated with any airline</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
