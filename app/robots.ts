import type { MetadataRoute } from 'next';
import { serverBaseUrl } from '@/lib/base-url';
import { crawlerDisallowed } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: [...crawlerDisallowed] },
    sitemap: new URL('/sitemap.xml', serverBaseUrl()).href,
  };
}
