/** Where to go after signing in. Only paths on this site: "//host" and full URLs would send people elsewhere. */
export function nextPath(next: unknown, fallback = '/account'): string {
  return typeof next === 'string' && next.length <= 1000 && /^\/[a-z]/i.test(next) ? next : fallback;
}
