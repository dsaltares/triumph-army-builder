'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useId } from 'react';
import { Section } from '@/components/layout/section';
import type { GameCounts, Tally, UsageTotals } from '@/lib/db/usage-totals';
import { savableGames } from '@/lib/domain/game';
import { formatBytes, formatCount } from '@/lib/format';

const tallyKeys = {
  users: 'tileUsers',
  lists: 'tileLists',
  shares: 'tileShares',
  collectionEntries: 'tileCollectionEntries',
} as const satisfies Record<Exclude<keyof UsageTotals, 'photos'>, string>;

type TallyKey = keyof typeof tallyKeys;

const tallies = Object.keys(tallyKeys) as TallyKey[];

function Tile({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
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
        {value}
      </p>
      {children}
    </section>
  );
}

function TileLine({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs text-pretty text-muted-foreground">{children}</p>
  );
}

function TallyTile({
  label,
  tally,
  games,
}: {
  label: string;
  tally: Tally;
  games: GameCounts | null;
}) {
  const t = useTranslations('admin');
  const tGames = useTranslations('games');
  const locale = useLocale();
  return (
    <Tile
      label={label}
      value={formatCount(tally.account + tally.anonymous, locale)}
    >
      {games && (
        <TileLine>
          {savableGames
            .map((game) =>
              t('tileGame', {
                game: tGames(game),
                count: formatCount(games[game], locale),
              }),
            )
            .join(' · ')}
        </TileLine>
      )}
      <TileLine>
        {t('tileGrowth', {
          added: formatCount(tally.added, locale),
          addedBefore: formatCount(tally.addedBefore, locale),
        })}
      </TileLine>
    </Tile>
  );
}

export function UsageTiles({
  totals,
  everyGame,
}: {
  totals: UsageTotals;
  everyGame: boolean;
}) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const gamesOf = (key: TallyKey) => {
    const tally = totals[key];
    return everyGame && 'games' in tally ? tally.games : null;
  };
  return (
    <Section title={t('totalsTitle')} description={t('totalsDescription')}>
      <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 lg:grid-cols-3">
        {tallies.map((key) => (
          <TallyTile
            key={key}
            label={t(tallyKeys[key])}
            tally={totals[key]}
            games={gamesOf(key)}
          />
        ))}
        <Tile
          label={t('tilePhotos')}
          value={formatCount(totals.photos.photos, locale)}
        >
          <TileLine>
            {t('tilePhotoBytes', {
              size: formatBytes(totals.photos.bytes, locale),
            })}
          </TileLine>
        </Tile>
      </div>
    </Section>
  );
}
