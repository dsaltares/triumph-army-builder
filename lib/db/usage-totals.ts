import { type Kysely, type RawBuilder, sql } from 'kysely';
import { type SavableGame, savableGames } from '../domain/game.ts';
import type { EventAudience, EventRange } from './activity-events.ts';
import {
  audienceFlag,
  orphanIsAnonymous,
  userIsAnonymous,
} from './audience.ts';
import type { Database } from './schema.ts';

export type AudienceSplit = { account: number; anonymous: number };

export type Growth = { added: number; addedBefore: number };

export type Tally = AudienceSplit & Growth;

export type GameCounts = Record<SavableGame, number>;

export type GameTally = Tally & { games: GameCounts };

export type PhotoStorage = { photos: number; bytes: number };

export type UsageTotals = {
  users: Tally;
  lists: GameTally;
  shares: GameTally;
  collectionEntries: GameTally;
  photos: PhotoStorage;
};

export type TotalsFilter = {
  audience: EventAudience;
  game: SavableGame | null;
  added: EventRange;
  addedBefore: EventRange;
};

type TallyRow = {
  anonymous: number;
  total: number;
  added: number;
  addedBefore: number;
};

const sumOf = (condition: RawBuilder<unknown>) =>
  sql<number>`coalesce(sum(${condition}), 0)`;

const createdWithin = (created: string, { from, to }: EventRange) =>
  sumOf(sql`${sql.ref(created)} >= ${from} and ${sql.ref(created)} < ${to}`);

const tallyColumns = (
  anonymous: RawBuilder<number>,
  created: string,
  { added, addedBefore }: TotalsFilter,
) =>
  [
    sumOf(anonymous).as('anonymous'),
    sql<number>`count(*)`.as('total'),
    createdWithin(created, added).as('added'),
    createdWithin(created, addedBefore).as('addedBefore'),
  ] as const;

const gameColumns = (inGame: (game: SavableGame) => RawBuilder<unknown>) =>
  savableGames.map((game) => sumOf(inGame(game)).as(game));

const listInGame = (table: 'armies' | 'shares') => (game: SavableGame) =>
  sql`${sql.ref(`${table}.game`)} = ${game}`;

const entryInGame = (game: SavableGame) =>
  sql<boolean>`exists (select 1 from json_each("collection_entries"."games") where value = ${game})`;

const toTally = ({ anonymous, total, added, addedBefore }: TallyRow) => ({
  account: Number(total) - Number(anonymous),
  anonymous: Number(anonymous),
  added: Number(added),
  addedBefore: Number(addedBefore),
});

const toGameTally = (row: TallyRow & Record<SavableGame, number>) => ({
  ...toTally(row),
  games: Object.fromEntries(
    savableGames.map((game) => [game, Number(row[game])]),
  ) as GameCounts,
});

export const usageTotals = async (
  db: Kysely<Database>,
  filter: TotalsFilter,
): Promise<UsageTotals> => {
  const { game } = filter;
  const flag = audienceFlag(filter.audience);
  const [users, lists, shares, collectionEntries, photos] = await Promise.all([
    db
      .selectFrom('users')
      .select(tallyColumns(userIsAnonymous, 'users.createdAt', filter))
      .$call((query) =>
        flag === null ? query : query.where(userIsAnonymous, '=', flag),
      )
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('armies')
      .innerJoin('users', 'users.id', 'armies.user_id')
      .select(tallyColumns(userIsAnonymous, 'armies.created_at', filter))
      .select(gameColumns(listInGame('armies')))
      .$call((query) =>
        flag === null ? query : query.where(userIsAnonymous, '=', flag),
      )
      .$call((query) =>
        game === null ? query : query.where('armies.game', '=', game),
      )
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('shares')
      .leftJoin('users', 'users.id', 'shares.user_id')
      .select(tallyColumns(orphanIsAnonymous, 'shares.created_at', filter))
      .select(gameColumns(listInGame('shares')))
      .$call((query) =>
        flag === null ? query : query.where(orphanIsAnonymous, '=', flag),
      )
      .$call((query) =>
        game === null ? query : query.where('shares.game', '=', game),
      )
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('collection_entries')
      .innerJoin('users', 'users.id', 'collection_entries.user_id')
      .select(
        tallyColumns(userIsAnonymous, 'collection_entries.created_at', filter),
      )
      .select(gameColumns(entryInGame))
      .$call((query) =>
        flag === null ? query : query.where(userIsAnonymous, '=', flag),
      )
      .$call((query) =>
        game === null ? query : query.where(entryInGame(game)),
      )
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('collection_photos')
      .select([
        sql<number>`count(*)`.as('photos'),
        sumOf(sql`bytes`).as('bytes'),
      ])
      .executeTakeFirstOrThrow(),
  ]);
  return {
    users: toTally(users),
    lists: toGameTally(lists),
    shares: toGameTally(shares),
    collectionEntries: toGameTally(collectionEntries),
    photos: { photos: Number(photos.photos), bytes: Number(photos.bytes) },
  };
};
