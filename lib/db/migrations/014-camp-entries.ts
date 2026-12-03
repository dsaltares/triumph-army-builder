import { type Kysely, sql } from 'kysely';

const dropKindTriggers = async (db: Kysely<unknown>) => {
  await sql`drop trigger collection_entries_kind_on_insert`.execute(db);
  await sql`drop trigger collection_entries_kind_on_update`.execute(db);
};

const sharedRules = [
  "select raise(abort, 'collection entry needs a troop type') where new.kind = 'stands' and (new.troop_type is null or new.troop_type = '');",
  "select raise(abort, 'a hero has no troop type') where new.kind = 'hero' and new.troop_type is not null;",
  "select raise(abort, 'collection entry belongs to at least one game') where not json_valid(new.games) or json_type(new.games) <> 'array' or json_array_length(new.games) = 0 or exists (select 1 from json_each(new.games) where value not in ('triumph', 'fantasy'));",
  "select raise(abort, 'a hero belongs to Fantasy Triumph alone') where new.kind = 'hero' and exists (select 1 from json_each(new.games) where value <> 'fantasy');",
];

const withCamps = {
  watched: 'kind, troop_type, games, armies',
  rules: [
    "select raise(abort, 'collection entry is stands, a hero or a camp') where new.kind not in ('stands', 'hero', 'camp');",
    ...sharedRules,
    "select raise(abort, 'a camp has no troop type') where new.kind = 'camp' and new.troop_type is not null;",
    "select raise(abort, 'collection entry armies are a list') where not json_valid(new.armies) or json_type(new.armies) <> 'array';",
    "select raise(abort, 'only a camp names armies') where new.kind <> 'camp' and json_array_length(new.armies) > 0;",
  ],
};

const beforeCamps = {
  watched: 'kind, troop_type, games',
  rules: [
    "select raise(abort, 'collection entry is stands or a hero') where new.kind not in ('stands', 'hero');",
    ...sharedRules,
  ],
};

const createKindTriggers = async (
  db: Kysely<unknown>,
  { watched, rules }: typeof withCamps,
) => {
  for (const [event, when] of [
    ['insert', 'insert'],
    ['update', `update of ${watched}`],
  ] as const) {
    await sql`create trigger ${sql.raw(`collection_entries_kind_on_${event}`)} before ${sql.raw(when)} on collection_entries begin
      ${sql.raw(rules.join('\n      '))}
    end`.execute(db);
  }
};

export const up = async (db: Kysely<unknown>) => {
  await db.schema
    .alterTable('collection_entries')
    .addColumn('armies', 'text', (col) => col.notNull().defaultTo('[]'))
    .execute();
  await dropKindTriggers(db);
  await createKindTriggers(db, withCamps);
};

const campEntries = async (db: Kysely<unknown>) => {
  const { rows } = await sql<{
    entries: number;
  }>`select count(*) as entries from collection_entries where kind = 'camp'`.execute(
    db,
  );
  return Number(rows[0]?.entries ?? 0);
};

export const down = async (db: Kysely<unknown>) => {
  const camps = await campEntries(db);
  if (camps > 0) {
    throw new Error(
      `cannot roll back 014-camp-entries: ${camps} collection entries are camps, which the schema before it cannot hold; restore the backup taken before the deploy instead`,
    );
  }
  await dropKindTriggers(db);
  await createKindTriggers(db, beforeCamps);
  await db.schema
    .alterTable('collection_entries')
    .dropColumn('armies')
    .execute();
};
