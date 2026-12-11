'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { CountTable } from '@/components/admin/count-table';
import { useArmyNames } from '@/components/collection/use-army-names';
import { EmptyState, EmptyStateText } from '@/components/empty-state';
import { Section } from '@/components/layout/section';
import type {
  ArmyListCount,
  DataVersionCount,
  ShareOpens,
} from '@/lib/db/list-insights';
import { formatCount } from '@/lib/format';

export type ListInsights = {
  mostBuilt: readonly ArmyListCount[];
  dataVersions: {
    current: string | null;
    versions: readonly DataVersionCount[];
  };
  shares: ShareOpens;
};

export function UsageLists({
  lists: { mostBuilt, dataVersions, shares },
  widen,
}: {
  lists: ListInsights;
  widen: ReactNode;
}) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const { nameOf } = useArmyNames();
  const versionLabel = (dataVersion: string) =>
    dataVersion === dataVersions.current
      ? t('currentVersion', { version: dataVersion })
      : dataVersion;
  return (
    <Section title={t('listsTitle')} description={t('listsDescription')}>
      <p className="text-sm text-pretty">
        {t('shareOpens', {
          shares: formatCount(shares.shares, locale),
          opened: formatCount(shares.openedInRange, locale),
          never: formatCount(shares.neverReopened, locale),
        })}
      </p>
      {dataVersions.versions.length === 0 ? (
        <EmptyState title={t('noListsTitle')} actions={widen}>
          <EmptyStateText>{t('noListsText')}</EmptyStateText>
        </EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {mostBuilt.length === 0 ? (
            <EmptyState title={t('noMostBuiltTitle')} actions={widen}>
              <EmptyStateText>{t('noMostBuiltText')}</EmptyStateText>
            </EmptyState>
          ) : (
            <CountTable
              title={t('mostBuiltTitle')}
              labelColumns={[t('armyColumn')]}
              countColumn={t('listsColumn')}
              rows={mostBuilt.map(({ armyListId, lists }) => ({
                key: armyListId,
                labels: [nameOf(armyListId) ?? armyListId],
                count: lists,
              }))}
            />
          )}
          <CountTable
            title={t('dataVersionsTitle')}
            labelColumns={[t('dataVersionColumn')]}
            countColumn={t('listsColumn')}
            rows={dataVersions.versions.map(({ dataVersion, lists }) => ({
              key: dataVersion,
              labels: [versionLabel(dataVersion)],
              count: lists,
            }))}
          />
        </div>
      )}
    </Section>
  );
}
