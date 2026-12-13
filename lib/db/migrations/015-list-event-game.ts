import { type Kysely, sql } from 'kysely';

const listKinds = [
  'list.created',
  'list.edited',
  'list.renamed',
  'list.duplicated',
  'list.deleted',
];

const shareKinds = ['share.minted'];

const stampGame = (
  db: Kysely<unknown>,
  { table, kinds }: { table: 'armies' | 'shares'; kinds: readonly string[] },
) =>
  sql`update activity_events set props = json_set(props, '$.game', listed.game) from ${sql.table(table)} as listed where listed.id = activity_events.subject_id and activity_events.kind in (${sql.join(kinds)}) and json_extract(activity_events.props, '$.game') is null`.execute(
    db,
  );

export const up = async (db: Kysely<unknown>) => {
  await stampGame(db, { table: 'armies', kinds: listKinds });
  await stampGame(db, { table: 'shares', kinds: shareKinds });
};

export const down = async (db: Kysely<unknown>) => {
  await sql`update activity_events set props = json_remove(props, '$.game') where kind in (${sql.join([...listKinds, ...shareKinds])})`.execute(
    db,
  );
};
