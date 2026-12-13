import { z } from 'zod';
import {
  type ActivityEventKind,
  activeUserSeries,
  conversions,
  eventSeries,
  type SeriesWindow,
  signInCounts,
  signInMethods,
  topCities,
  topCountries,
  topFilters,
  topPages,
} from '../../db/activity-events.ts';
import {
  listsByDataVersion,
  mostBuiltArmies,
  shareOpens,
} from '../../db/list-insights.ts';
import { currentReferenceVersion } from '../../db/reference.ts';
import { usageTotals } from '../../db/usage-totals.ts';
import type { SavableGame } from '../../domain/game.ts';
import {
  collectionKinds,
  listChangeKinds,
} from '../../domain/usage/dashboard.ts';
import {
  gameOf,
  previousWindow,
  splitSeries,
  statsAudiences,
  statsBuckets,
  statsGames,
  statsRanges,
  statsWindow,
} from '../../domain/usage/stats-window.ts';
import type { TrackedRoute } from '../../domain/usage/tracked.ts';
import { adminProcedure, publicProcedure, router } from '../trpc.ts';

const topPlacesLimit = 10;

const topUsageLimit = 10;

const mostBuiltLimit = 10;

const unrankedRoutes = ['/admin'] as const satisfies readonly TrackedRoute[];

const statsInput = z.object({
  range: z.enum(statsRanges),
  bucket: z.enum(statsBuckets),
  audience: z.enum(statsAudiences),
  game: z.enum(statsGames).default('all'),
});

export const adminRouter = router({
  viewer: publicProcedure.query(({ ctx }) =>
    ctx.caller
      ? { userId: ctx.caller.userId, isAdmin: ctx.caller.isAdmin }
      : null,
  ),
  stats: adminProcedure
    .input(statsInput)
    .query(
      async ({
        ctx: { db, now },
        input: { range, bucket, audience, game: statsGame },
      }) => {
        const game = gameOf(statsGame);
        const { from, to, buckets } = statsWindow({
          range,
          bucket,
          now: now(),
        });
        const window: SeriesWindow = { range: { from, to }, bucket, audience };
        const countedSeries = async (
          kind: ActivityEventKind,
          listGame: SavableGame | null = null,
        ) =>
          splitSeries(
            buckets,
            await eventSeries(db, { ...window, kind, game: listGame }),
          );
        const kindSeries = <Kind extends ActivityEventKind>(
          kinds: readonly Kind[],
          listGame: SavableGame | null = null,
        ) =>
          Promise.all(
            kinds.map(async (kind) => ({
              kind,
              points: await countedSeries(kind, listGame),
            })),
          );
        const filter = { audience, game };

        const [
          totals,
          signUps,
          listsCreated,
          sharesMinted,
          listChanges,
          collection,
          signIns,
          activeUsers,
          converted,
          mostBuilt,
          dataVersions,
          currentDataVersion,
          opens,
          countries,
          cities,
          pages,
          filters,
        ] = await Promise.all([
          usageTotals(db, {
            ...filter,
            added: { from, to },
            addedBefore: previousWindow({ from, to }),
          }),
          countedSeries('account.signed_up'),
          countedSeries('list.created', game),
          countedSeries('share.minted', game),
          kindSeries(listChangeKinds, game),
          kindSeries(collectionKinds),
          signInCounts(db, window),
          activeUserSeries(db, window),
          conversions(db, { from, to }),
          mostBuiltArmies(db, { ...filter, limit: mostBuiltLimit }),
          listsByDataVersion(db, filter),
          currentReferenceVersion(db),
          shareOpens(db, { ...filter, range: { from, to } }),
          topCountries(db, { ...window, limit: topPlacesLimit }),
          topCities(db, { ...window, limit: topPlacesLimit }),
          topPages(db, {
            ...window,
            limit: topUsageLimit,
            excluding: unrankedRoutes,
          }),
          topFilters(db, { ...window, limit: topUsageLimit }),
        ]);

        return {
          range: { from, to },
          bucket,
          audience,
          game: statsGame,
          totals,
          series: {
            signUps,
            activeUsers: splitSeries(
              buckets,
              activeUsers.map(({ users, ...row }) => ({
                ...row,
                events: users,
              })),
            ),
            listsCreated,
            sharesMinted,
            listChanges,
            collection,
          },
          conversions: converted,
          signIns: signInMethods
            .map((method) => ({
              method,
              events: signIns.find((row) => row.method === method)?.events ?? 0,
            }))
            .sort((a, b) => b.events - a.events),
          lists: {
            mostBuilt,
            dataVersions: {
              current: currentDataVersion,
              versions: dataVersions,
            },
            shares: opens,
          },
          countries,
          cities,
          pages,
          filters,
        };
      },
    ),
});
