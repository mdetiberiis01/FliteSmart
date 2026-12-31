const API_URL = 'https://api.travelpayouts.com/links/v1/create';
const TIMEOUT_MS = 2500;
const MAX_REMEMBERED = 500;

// The same search always gets the same partner link, so repeat clicks skip the API call.
const remembered = new Map<string, string>();

/**
 * Turns an Aviasales page into a link that credits our Travelpayouts account.
 * Returns null if the settings are missing or the API doesn't give us a link.
 * API: https://support.travelpayouts.com/hc/en-us/articles/25289759198226
 */
export async function createPartnerLink(url: string, subId: string): Promise<string | null> {
  const token = process.env.AVIASALES_TOKEN?.trim();
  const marker = Number(process.env.TRAVELPAYOUTS_MARKER);
  const project = Number(process.env.TRAVELPAYOUTS_PROJECT_ID);
  if (!token || !marker || !project) return null;

  const key = `${subId}|${url}`;
  const known = remembered.get(key);
  if (known) return known;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Access-Token': token },
      body: JSON.stringify({ trs: project, marker, shorten: false, links: [{ url, sub_id: subId }] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
    const data = await response.json().catch(() => null);
    const link = data?.result?.links?.[0];
    if (!response.ok || link?.code !== 'success' || !String(link.partner_url).startsWith('https://')) {
      console.error('[book] no partner link:', response.status, link?.message ?? data?.error ?? data?.code);
      return null;
    }
    if (remembered.size >= MAX_REMEMBERED) remembered.clear();
    remembered.set(key, link.partner_url);
    return link.partner_url;
  } catch (err) {
    console.error('[book] partner link request failed:', err);
    return null;
  }
}
