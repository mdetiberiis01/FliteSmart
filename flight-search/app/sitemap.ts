import type { MetadataRoute } from 'next';
import { getCityRoutes } from '@/lib/supabase/route-fares';
import { SITE_URL } from '@/lib/site';

// Built on request, so a deploy never publishes an empty list of routes.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = await getCityRoutes();
  return [
    { url: SITE_URL },
    { url: `${SITE_URL}/how-it-works` },
    { url: `${SITE_URL}/alerts` },
    { url: `${SITE_URL}/signup` },
    { url: `${SITE_URL}/about` },
    { url: `${SITE_URL}/privacy` },
    { url: `${SITE_URL}/terms` },
    ...(routes.length ? [{ url: `${SITE_URL}/flights` }] : []),
    ...routes.map(({ route, lastSeen }) => ({
      url: `${SITE_URL}/flights/${route.slug}`,
      lastModified: new Date(lastSeen),
    })),
  ];
}
