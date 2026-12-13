'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { CountTable } from '@/components/admin/count-table';
import { Section } from '@/components/layout/section';
import {
  type SocialProviderId,
  socialProviderNames,
} from '@/lib/auth/providers';
import type { Conversions } from '@/lib/db/activity-events';
import { formatCount, formatShare } from '@/lib/format';

function Step({
  label,
  count,
  note,
}: {
  label: string;
  count: number;
  note: string | null;
}) {
  const locale = useLocale();
  const labelId = useId();
  return (
    <section
      aria-labelledby={labelId}
      className="flex flex-col gap-1 rounded-lg bg-card p-4 ring-1 ring-foreground/10"
    >
      <p id={labelId} className="text-xs text-muted-foreground">
        {label}
      </p>
      <p className="font-heading text-2xl font-semibold tabular-nums">
        {formatCount(count, locale)}
      </p>
      {note && (
        <p className="text-xs text-pretty text-muted-foreground">{note}</p>
      )}
    </section>
  );
}

export type SignInMethod = 'password' | SocialProviderId;

export type SignInCount = { method: SignInMethod; events: number };

export function UsageConversions({
  conversions: { anonymousPlayers, signedUp, claimed, verified },
  signIns,
}: {
  conversions: Conversions;
  signIns: readonly SignInCount[];
}) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const methodName = (method: SignInMethod) =>
    method === 'password' ? t('methodPassword') : socialProviderNames[method];
  return (
    <Section
      title={t('conversionsTitle')}
      description={t('conversionsDescription')}
    >
      <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 lg:grid-cols-3">
        <Step label={t('stepAnonymous')} count={anonymousPlayers} note={null} />
        <Step
          label={t('stepClaimed')}
          count={claimed}
          note={t('stepClaimedNote', {
            share: formatShare(claimed, anonymousPlayers, locale),
          })}
        />
        <Step
          label={t('stepVerified')}
          count={verified}
          note={t('stepVerifiedNote', {
            share: formatShare(verified, signedUp, locale),
          })}
        />
      </div>
      <CountTable
        title={t('signInsTitle')}
        labelColumns={[t('methodColumn')]}
        countColumn={t('signInsColumn')}
        rows={signIns.map(({ method, events }) => ({
          key: method,
          labels: [methodName(method)],
          count: events,
        }))}
      />
    </Section>
  );
}
