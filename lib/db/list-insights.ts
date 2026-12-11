import { type Kysely, type NotNull, sql } from 'kysely';
import type { SavableGame } from '../domain/game.ts';
import type { EventAudience, EventRange } from './activity-events.ts';
import {
  audienceFlag,
  orphanIsAnonymous,
  userIsAnonymous,
} from './audience.ts';
import type { Database } from './schema.ts';

export type InsightsFilter = {
  audience: EventAudience;
  game: SavableGame | null;
};

export type ArmyListCount = { armyListId: string; lists: number };

export type DataVersionCount = { dataVersion: string; lists: number };

export type ShareOpens = {
  shares: number;
  openedInRange: number;
  neverReopened: number;
};

const savedLists = (
  db: Kysely<Database>,
  { audience, game }: InsightsFilter,
) => {
  const flag = audienceFlag(audience);
  return db
    .selectFrom('armies')
    .innerJoin('users', 'users.id', 'armies.user_id')
    .$call((query) =>
      flag === null ? query : query.where(userIsAnonymous, '=', flag),
    )
    .$call((query) =>
      game === null ? query : query.where('armies.game', '=', game),
    );
};

export const mostBuiltArmies = async (
  db: Kysely<Database>,
  { limit, ...filter }: InsightsFilter & { limit: number },
): Promise<ArmyListCount[]> =>
  (
    await savedLists(db, filter)
      .where('armies.army_list_id', 'is not', null)
      .select(({ fn }) => [
        'armies.army_list_id',
        fn.countAll<number>().as('lists'),
      ])
      .$narrowType<{ army_list_id: NotNull }>()
      .groupBy('armies.army_list_id')
      .orderBy('lists', 'desc')
      .orderBy('armies.army_list_id')
      .limit(limit)
      .execute()
  ).map((row) => ({
    armyListId: row.army_list_id,
    lists: Number(row.lists),
  }));

export const listsByDataVersion = async (
  db: Kysely<Database>,
  filter: InsightsFilter,
): Promise<DataVersionCount[]> =>
  (
    await savedLists(db, filter)
      .select(({ fn }) => [
        'armies.data_version',
        fn.countAll<number>().as('lists'),
      ])
      .groupBy('armies.data_version')
      .orderBy('armies.data_version', 'desc')
      .execute()
  ).map((row) => ({
    dataVersion: row.data_version,
    lists: Number(row.lists),
  }));

export const shareOpens = async (
  db: Kysely<Database>,
  { range, audience, game }: InsightsFilter & { range: EventRange },
): Promise<ShareOpens> => {
  const flag = audienceFlag(audience);
  const row = await db
    .selectFrom('shares')
    .leftJoin('users', 'users.id', 'shares.user_id')
    .$call((query) =>
      flag === null ? query : query.where(orphanIsAnonymous, '=', flag),
    )
    .$call((query) =>
      game === null ? query : query.where('shares.game', '=', game),
    )
    .select([
      sql<number>`count(*)`.as('shares'),
      sql<number>`coalesce(sum("last_seen_at" > "shares"."created_at" and "last_seen_at" >= ${range.from} and "last_seen_at" < ${range.to}), 0)`.as(
        'openedInRange',
      ),
      sql<number>`coalesce(sum("last_seen_at" = "shares"."created_at"), 0)`.as(
        'neverReopened',
      ),
    ])
    .executeTakeFirstOrThrow();
  return {
    shares: Number(row.shares),
    openedInRange: Number(row.openedInRange),
    neverReopened: Number(row.neverReopened),
  };
};
