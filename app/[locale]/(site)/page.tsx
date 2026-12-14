import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { SavedArmiesEmpty } from '@/components/army/saved-armies-empty';
import { PageHeader } from '@/components/layout/page-header';
import { ReferenceUnavailable } from '@/components/reference/reference-unavailable';
import { getAuth } from '@/lib/auth/auth';
import { serverBaseUrl } from '@/lib/base-url';
import { siteName } from '@/lib/brand';
import { servedReference } from '@/lib/data/served-bundle';
import { routes } from '@/lib/navigation';
import { canonical } from '@/lib/seo';

export const generateMetadata = async (): Promise<Metadata> => ({
  ...canonical(routes.home),
  title: { absolute: siteName },
});

const structuredData = (description: string, locale: string) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: siteName,
    url: new URL(routes.home, serverBaseUrl()).href,
    description,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    inLanguage: locale,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }).replaceAll('<', '\\u003c');

export default async function HomePage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session) {
    redirect(routes.myArmies);
  }
  const locale = await getLocale();
  const reference = await servedReference(locale);
  if (!reference) {
    return <ReferenceUnavailable />;
  }
  const t = await getTranslations('pages');
  const { armies } = await reference.bundle.readArmyIndex();
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD has to be the script's raw text, and every '<' in it is escaped
        dangerouslySetInnerHTML={{
          __html: structuredData(t('siteDescription'), locale),
        }}
      />
      <PageHeader title={siteName} />
      <SavedArmiesEmpty signedIn={false} armyCount={armies.length} />
    </>
  );
}
