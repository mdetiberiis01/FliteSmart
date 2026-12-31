import { createHmac, timingSafeEqual } from 'crypto';

/** Signs an alert's id, so an email link can pause that one alert without signing in. */
function sign(alertId: string): string | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  return createHmac('sha256', secret).update(`pause-alert:${alertId}`).digest('hex');
}

export function isValidPauseToken(alertId: string, token: string): boolean {
  const expected = sign(alertId);
  if (!expected || token.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** `page` asks the person to confirm. `oneClick` is what mail apps call from their own unsubscribe button. */
export function pauseLinks(appUrl: string, alertId: string): { page: string; oneClick: string } | null {
  const token = sign(alertId);
  if (!token) return null;
  const query = new URLSearchParams({ id: alertId, token });
  return { page: `${appUrl}/alerts/pause?${query}`, oneClick: `${appUrl}/api/alerts/pause?${query}` };
}
