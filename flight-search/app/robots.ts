import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    // Opening /results starts a paid search, so crawlers stay out of it.
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/results', '/account'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
