import type { MetadataRoute } from 'next';
import { serverBaseUrl } from '@/lib/base-url';
import { servedReference } from '@/lib/data/served-bundle';
import { defaultLocale } from '@/lib/i18n/locales';
import { armyUrl, categoryUrl } from '@/lib/navigation';
import { indexedRoutes } from '@/lib/seo';

const referencePaths = async () => {
  const reference = await servedReference(defaultLocale);
  if (!reference) {
    return [];
  }
  const [{ armies }, categories] = await Promise.all([
    reference.bundle.readArmyIndex(),
    reference.bundle.readThematicCategories(),
  ]);
  return [
    ...categories.map(({ id }) => categoryUrl(id)),
    ...armies.map(({ id }) => armyUrl(id)),
  ];
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = serverBaseUrl();
  return [...indexedRoutes, ...(await referencePaths())].map((path) => ({
    url: new URL(path, base).href,
  }));
}
