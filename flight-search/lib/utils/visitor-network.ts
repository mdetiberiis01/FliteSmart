import { createHmac } from 'node:crypto';

/** Addresses, visitor ids and account ids are only ever stored as keyed hashes. */
export function keyedHash(value: string): string {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').update(value).digest('base64url').slice(0, 24);
}

/** One home or office. An IPv6 connection hands out many addresses that share their first four groups. */
export function networkOf(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address.split(':').pop()!;
  const [start, end] = address.toLowerCase().split('::');
  const head = start ? start.split(':') : [];
  const tail = end ? end.split(':') : [];
  const gap = end === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  const groups = [...head, ...Array<string>(gap).fill('0'), ...tail];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

/** The hashed network a request came from. */
export function networkHash(req: Request): string {
  // Vercel sets this header itself, so a visitor can't choose what it says.
  const address = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  return keyedHash(`network:${networkOf(address)}`);
}
