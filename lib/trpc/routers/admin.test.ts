import type { Insertable } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  type ActivityEvent,
  type EventActor,
  type EventOrigin,
  type ListEventKind,
  recordEvent,
} from '@/lib/db/activity-events.ts';
import { insertArmy } from '@/lib/db/armies.ts';
import { createDatabase } from '@/lib/db/client.ts';
import { insertCollectionEntry } from '@/lib/db/collection.ts';
import { insertCollectionPhoto } from '@/lib/db/collection-photos.ts';
import { migrateToLatest } from '@/lib/db/migrator.ts';
import type { UsersTable } from '@/lib/db/schema.ts';
import { insertShare } from '@/lib/db/shares.ts';
import type { Game } from '@/lib/domain/game.ts';
import type { SeriesPoint } from '@/lib/domain/usage/stats-window.ts';
import { defaultPhotoQuota } from '@/lib/photos/limits.ts';
import type { Caller } from '@/lib/trpc/context.ts';
import { createCaller } from '@/lib/trpc/root.ts';
import { absentBundles } from '@/test/bundle-source.ts';
import { carthage } from '@/test/events.ts';
import { fixtureDataVersion, fixtureSelection } from '@/test/fixtures/army.ts';
import { fantasySelection } from '@/test/fixtures/fantasy.ts';
import { absentPhotoStore } from '@/test/photo-store.ts';

let db: ReturnType<typeof createDatabase>;

const callAs = (caller: Caller | null) =>
  createCaller({
    db,
    caller,
    origin: carthage,
    photos: absentPhotoStore(),
    photoQuota: defaultPhotoQuota,
    bundles: absentBundles(),
    now: () => new Date(Date.UTC(2026, 8, 29, 10, 0)).toISOString(),
    nextId: () => 'id-1',
  });

const admin: Caller = {
  userId: 'user-scipio',
  isAnonymous: false,
  isAdmin: true,
};

const player: Caller = {
  userId: 'user-hannibal',
  isAnonymous: false,
  isAdmin: false,
};

const anonymousBrowser: Caller = {
  userId: 'user-browser',
  isAnonymous: true,
  isAdmin: false,
};

beforeEach(async () => {
  db = createDatabase(':memory:');
  await migrateToLatest(db);
});

afterEach(async () => {
  await db.destroy();
});

describe('admin.viewer', () => {
  it('says an admin is one', async () => {
    expect(await callAs(admin).admin.viewer()).toEqual({
      userId: 'user-scipio',
      isAdmin: true,
    });
  });

  it.each([
    ['a signed-in player', player],
    ['an anonymous browser', anonymousBrowser],
  ])('says %s is not', async (_, caller) => {
    expect(await callAs(caller).admin.viewer()).toEqual({
      userId: caller.userId,
      isAdmin: false,
    });
  });

  it('names nobody without a session', async () => {
    expect(await callAs(null).admin.viewer()).toBeNull();
  });
});

const hannibal: EventActor = { userId: 'user-hannibal', isAnonymous: false };

const scipio: EventActor = { userId: 'user-scipio', isAnonymous: false };

const browser: EventActor = { userId: 'user-browser', isAnonymous: true };

const utica: EventOrigin = {
  ip: '203.0.113.8',
  location: { country: 'TN', region: 'Bizerte', city: 'Utica' },
};

const rome: EventOrigin = {
  ip: '2001:db8::1',
  location: { country: 'IT', region: 'Lazio', city: 'Rome' },
};

const nowhere: EventOrigin = { ip: null, location: null };

const record = (
  event: ActivityEvent,
  actor: EventActor | null,
  day: number,
  origin: EventOrigin = carthage,
) =>
  recordEvent(db, {
    event,
    actor,
    origin,
    now: () => new Date(Date.UTC(2026, 8, day, 12)).toISOString(),
  });

const triumph = (kind: ListEventKind) =>
  ({ kind, props: { game: 'triumph' } }) as const;

const fantasy = (kind: ListEventKind) =>
  ({ kind, props: { game: 'fantasy' } }) as const;

const signedIn = (method: 'password' | 'google' | 'discord') =>
  ({ kind: 'account.signed_in', props: { method } }) as const;

const seedEvents = async () => {
  await record({ kind: 'account.signed_up' }, hannibal, 22);
  await record({ kind: 'account.signed_up' }, hannibal, 23);
  await record({ kind: 'account.signed_up' }, scipio, 28, rome);
  await record(signedIn('password'), hannibal, 24);
  await record(signedIn('google'), scipio, 24, rome);
  await record(signedIn('password'), hannibal, 29, utica);
  await record(triumph('list.created'), hannibal, 23);
  await record(triumph('list.created'), browser, 23, nowhere);
  await record(triumph('list.created'), browser, 29, rome);
  await record(triumph('list.edited'), hannibal, 24);
  await record(triumph('list.edited'), hannibal, 24);
  await record(triumph('share.minted'), browser, 25, rome);
  await record({ kind: 'page.viewed', props: { route: '/' } }, null, 26);
  await record(triumph('list.created'), hannibal, 30);
};

const dailyDays = ['23', '24', '25', '26', '27', '28', '29'];

const daily = (
  counts: Record<string, [account: number, anonymous: number]> = {},
): SeriesPoint[] =>
  dailyDays.map((day) => {
    const [account, anonymous] = counts[day] ?? [0, 0];
    return { bucket: `2026-09-${day}`, account, anonymous };
  });

const stats = (
  input: Partial<Parameters<ReturnType<typeof callAs>['admin']['stats']>[0]>,
) =>
  callAs(admin).admin.stats({
    range: '7d',
    bucket: 'day',
    audience: 'all',
    ...input,
  });

describe('admin.stats', () => {
  it.each([
    ['a signed-in player', player],
    ['an anonymous browser', anonymousBrowser],
    ['a visitor with no session', null],
  ])('does not exist for %s', async (_, caller) => {
    await expect(
      callAs(caller).admin.stats({
        range: '7d',
        bucket: 'day',
        audience: 'all',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses a range, a bucket or an audience it does not know', async () => {
    await expect(
      stats({ range: '1y' } as unknown as Parameters<typeof stats>[0]),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      stats({ bucket: 'month' } as unknown as Parameters<typeof stats>[0]),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      stats({ audience: 'admins' } as unknown as Parameters<typeof stats>[0]),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('returns every bucket as zero when nothing happened', async () => {
    const result = await stats({});

    expect(result.range).toEqual({
      from: '2026-09-23T00:00:00.000Z',
      to: '2026-09-30T00:00:00.000Z',
    });
    expect(result.series).toEqual({
      signUps: daily(),
      activeUsers: daily(),
      listsCreated: daily(),
      sharesMinted: daily(),
      listChanges: [
        { kind: 'list.edited', points: daily() },
        { kind: 'list.duplicated', points: daily() },
        { kind: 'list.renamed', points: daily() },
        { kind: 'list.deleted', points: daily() },
      ],
      collection: [
        { kind: 'collection.entry_added', points: daily() },
        { kind: 'collection.entry_edited', points: daily() },
        { kind: 'collection.entry_removed', points: daily() },
        { kind: 'collection.photo_uploaded', points: daily() },
      ],
    });
    expect(result.signIns).toEqual([
      { method: 'password', events: 0 },
      { method: 'google', events: 0 },
      { method: 'discord', events: 0 },
    ]);
    expect(result.conversions).toEqual({
      anonymousPlayers: 0,
      signedUp: 0,
      claimed: 0,
      verified: 0,
    });
    expect(result.lists).toEqual({
      mostBuilt: [],
      dataVersions: { current: null, versions: [] },
      shares: { shares: 0, openedInRange: 0, neverReopened: 0 },
    });
    expect(result.countries).toEqual([]);
    expect(result.cities).toEqual([]);
  });

  it('draws each series a day over the last seven, split by account and anonymous', async () => {
    await seedEvents();

    expect((await stats({})).series).toEqual({
      signUps: daily({ '23': [1, 0], '28': [1, 0] }),
      activeUsers: daily({
        '23': [1, 1],
        '24': [2, 0],
        '25': [0, 1],
        '28': [1, 0],
        '29': [1, 1],
      }),
      listsCreated: daily({ '23': [1, 1], '29': [0, 1] }),
      sharesMinted: daily({ '25': [0, 1] }),
      listChanges: [
        { kind: 'list.edited', points: daily({ '24': [2, 0] }) },
        { kind: 'list.duplicated', points: daily() },
        { kind: 'list.renamed', points: daily() },
        { kind: 'list.deleted', points: daily() },
      ],
      collection: [
        { kind: 'collection.entry_added', points: daily() },
        { kind: 'collection.entry_edited', points: daily() },
        { kind: 'collection.entry_removed', points: daily() },
        { kind: 'collection.photo_uploaded', points: daily() },
      ],
    });
  });

  it('draws the list changes and the collection by kind', async () => {
    await record(triumph('list.duplicated'), hannibal, 24);
    await record(fantasy('list.deleted'), browser, 25);
    await record(triumph('list.deleted'), hannibal, 25);
    await record({ kind: 'collection.entry_added' }, hannibal, 26);
    await record({ kind: 'collection.photo_uploaded' }, hannibal, 26);
    await record({ kind: 'collection.photo_uploaded' }, scipio, 27);

    const { series } = await stats({});

    expect(series.listChanges).toEqual([
      { kind: 'list.edited', points: daily() },
      { kind: 'list.duplicated', points: daily({ '24': [1, 0] }) },
      { kind: 'list.renamed', points: daily() },
      { kind: 'list.deleted', points: daily({ '25': [1, 1] }) },
    ]);
    expect(series.collection).toEqual([
      { kind: 'collection.entry_added', points: daily({ '26': [1, 0] }) },
      { kind: 'collection.entry_edited', points: daily() },
      { kind: 'collection.entry_removed', points: daily() },
      {
        kind: 'collection.photo_uploaded',
        points: daily({ '26': [1, 0], '27': [1, 0] }),
      },
    ]);
  });

  it('counts only the lists and shares of the game asked for', async () => {
    await seedEvents();
    await record(fantasy('list.created'), hannibal, 24);
    await record(fantasy('list.deleted'), hannibal, 25);
    await record(fantasy('share.minted'), browser, 26);

    const result = await stats({ game: 'fantasy' });

    expect(result.game).toBe('fantasy');
    expect(result.series.listsCreated).toEqual(daily({ '24': [1, 0] }));
    expect(result.series.listChanges[0]).toEqual({
      kind: 'list.edited',
      points: daily(),
    });
    expect(result.series.sharesMinted).toEqual(daily({ '26': [0, 1] }));
    expect(result.series.listChanges[3]).toEqual({
      kind: 'list.deleted',
      points: daily({ '25': [1, 0] }),
    });
    expect(result.series.signUps).toEqual(
      daily({ '23': [1, 0], '28': [1, 0] }),
    );
    expect((await stats({ game: 'triumph' })).series.listsCreated).toEqual(
      daily({ '23': [1, 1], '29': [0, 1] }),
    );
    expect((await stats({})).series.listsCreated).toEqual(
      daily({ '23': [1, 1], '24': [1, 0], '29': [0, 1] }),
    );
  });

  it('counts sign-ins by method, most used first', async () => {
    await seedEvents();
    await record(signedIn('discord'), scipio, 27, rome);
    await record(signedIn('discord'), scipio, 28, rome);
    await record(signedIn('discord'), scipio, 29, rome);

    expect((await stats({})).signIns).toEqual([
      { method: 'discord', events: 3 },
      { method: 'password', events: 2 },
      { method: 'google', events: 1 },
    ]);
  });

  it('counts how anonymous players turned into accounts, whatever the audience', async () => {
    await seedEvents();
    await record({ kind: 'account.claimed' }, scipio, 28);
    await record({ kind: 'account.email_verified' }, scipio, 28);

    for (const audience of ['all', 'account'] as const) {
      expect((await stats({ audience })).conversions).toEqual({
        anonymousPlayers: 1,
        signedUp: 2,
        claimed: 1,
        verified: 1,
      });
    }
  });

  it('buckets a week from its Monday, widening the range to it', async () => {
    await seedEvents();

    const result = await stats({ bucket: 'week' });

    expect(result.range).toEqual({
      from: '2026-09-21T00:00:00.000Z',
      to: '2026-09-30T00:00:00.000Z',
    });
    expect(result.series.signUps).toEqual([
      { bucket: '2026-09-21', account: 2, anonymous: 0 },
      { bucket: '2026-09-28', account: 1, anonymous: 0 },
    ]);
    expect(result.series.activeUsers).toEqual([
      { bucket: '2026-09-21', account: 2, anonymous: 1 },
      { bucket: '2026-09-28', account: 2, anonymous: 1 },
    ]);
    expect(result.series.listsCreated).toEqual([
      { bucket: '2026-09-21', account: 1, anonymous: 1 },
      { bucket: '2026-09-28', account: 0, anonymous: 1 },
    ]);
  });

  it('reaches back as far as the range asks', async () => {
    await seedEvents();

    const result = await stats({ range: '30d', bucket: 'week' });

    expect(result.range).toEqual({
      from: '2026-08-31T00:00:00.000Z',
      to: '2026-09-30T00:00:00.000Z',
    });
    expect(result.series.signUps).toEqual([
      { bucket: '2026-08-31', account: 0, anonymous: 0 },
      { bucket: '2026-09-07', account: 0, anonymous: 0 },
      { bucket: '2026-09-14', account: 0, anonymous: 0 },
      { bucket: '2026-09-21', account: 2, anonymous: 0 },
      { bucket: '2026-09-28', account: 1, anonymous: 0 },
    ]);
  });

  it('counts only the audience asked for', async () => {
    await seedEvents();

    const anonymous = await stats({ audience: 'anonymous' });
    expect(anonymous.series.listsCreated).toEqual(
      daily({ '23': [0, 1], '29': [0, 1] }),
    );
    expect(anonymous.series.signUps).toEqual(daily());
    expect(anonymous.countries).toEqual([
      { country: 'IT', events: 2 },
      { country: 'TN', events: 1 },
    ]);

    const account = await stats({ audience: 'account' });
    expect(account.series.listsCreated).toEqual(daily({ '23': [1, 0] }));
    expect(account.series.activeUsers).toEqual(
      daily({ '23': [1, 0], '24': [2, 0], '28': [1, 0], '29': [1, 0] }),
    );
    expect(account.series.sharesMinted).toEqual(daily());
  });

  it('ranks where events came from, leaving out what resolved nowhere', async () => {
    await seedEvents();

    const { countries, cities } = await stats({});

    expect(countries).toEqual([
      { country: 'TN', events: 7 },
      { country: 'IT', events: 4 },
    ]);
    expect(cities).toEqual([
      { country: 'TN', region: 'Tunis', city: 'Carthage', events: 6 },
      { country: 'IT', region: 'Lazio', city: 'Rome', events: 4 },
      { country: 'TN', region: 'Bizerte', city: 'Utica', events: 1 },
    ]);
  });

  it('ranks the pages viewed and the filters chosen, under the audience asked for', async () => {
    const viewed = (route: string) =>
      ({ kind: 'page.viewed', props: { route } }) as const;
    const filtered = (key: string, value: string) =>
      ({ kind: 'filter.used', props: { key, value } }) as const;
    await seedEvents();
    await record(viewed('/armies'), browser, 27);
    await record(viewed('/armies'), hannibal, 27);
    await record(viewed('/armies/[id]'), null, 28);
    await record(viewed('/armies'), hannibal, 10);
    await record(viewed('/admin'), scipio, 27);
    await record(viewed('/admin'), scipio, 28);
    await record(filtered('armies.topography', 'Hilly'), browser, 27);
    await record(filtered('armies.topography', 'Hilly'), hannibal, 28);
    await record(filtered('collection.status', 'painted'), hannibal, 28);

    const all = await stats({});
    expect(all.pages).toEqual([
      { route: '/armies', events: 2 },
      { route: '/', events: 1 },
      { route: '/armies/[id]', events: 1 },
    ]);
    expect(all.filters).toEqual([
      { key: 'armies.topography', value: 'Hilly', events: 2 },
      { key: 'collection.status', value: 'painted', events: 1 },
    ]);

    const account = await stats({ audience: 'account' });
    expect(account.pages).toEqual([{ route: '/armies', events: 1 }]);
    expect(account.filters).toEqual([
      { key: 'armies.topography', value: 'Hilly', events: 1 },
      { key: 'collection.status', value: 'painted', events: 1 },
    ]);
  });

  describe('totals', () => {
    const joined = (day: number) =>
      new Date(Date.UTC(2026, 8, day)).toISOString();

    const user = (
      id: string,
      isAnonymous: number | null,
      day: number,
    ): Insertable<UsersTable> => ({
      id,
      name: id,
      email: `${id}@example.test`,
      image: null,
      isAnonymous,
      createdAt: joined(day),
      updatedAt: joined(day),
    });

    const at = new Date(Date.UTC(2026, 8, 20)).toISOString();

    const inRange = new Date(Date.UTC(2026, 8, 25)).toISOString();

    const olderDataVersion = '2026-08-01.00000000';

    const fixtureArmyListId = fixtureSelection().army;

    const entry = (
      id: string,
      userId: string,
      {
        games = ['triumph'],
        at: added = at,
      }: { games?: Game[]; at?: string } = {},
    ) =>
      insertCollectionEntry(db, {
        id,
        userId,
        name: id,
        count: 4,
        troopType: 'SPR',
        tags: [],
        games,
        status: 'painted',
        notes: '',
        at: added,
      });

    beforeEach(async () => {
      await db
        .insertInto('users')
        .values([
          user('user-hannibal', 0, 24),
          user('user-scipio', 0, 20),
          user('user-legacy', null, 1),
          user('user-browser', 1, 25),
          user('user-pyrrhus', 1, 25),
          user('user-gone', 1, 25),
        ])
        .execute();
      const selection = fixtureSelection();
      for (const [id, userId] of [
        ['army-1', 'user-hannibal'],
        ['army-2', 'user-hannibal'],
        ['army-3', 'user-scipio'],
        ['army-4', 'user-browser'],
      ] as const) {
        await insertArmy(db, { id, userId, name: id, selection, at });
      }
      await insertArmy(db, {
        id: 'army-old',
        userId: 'user-browser',
        name: 'army-old',
        selection: fixtureSelection({ dataVersion: olderDataVersion }),
        at,
      });
      await insertArmy(db, {
        id: 'army-goblins',
        userId: 'user-scipio',
        name: 'Goblin raid',
        game: 'fantasy',
        selection: fantasySelection(),
        at: inRange,
      });
      for (const [name, userId] of [
        ['Zama', 'user-scipio'],
        ['Heraclea', 'user-pyrrhus'],
        ['Asculum', 'user-gone'],
      ] as const) {
        await insertShare(db, { userId, name, selection, at });
      }
      await insertShare(db, {
        userId: 'user-hannibal',
        name: 'Goblin raid',
        game: 'fantasy',
        selection: fantasySelection(),
        at: inRange,
      });
      await db
        .updateTable('shares')
        .set({ last_seen_at: new Date(Date.UTC(2026, 8, 26)).toISOString() })
        .where('name', '=', 'Zama')
        .execute();
      await db
        .updateTable('shares')
        .set({ last_seen_at: new Date(Date.UTC(2026, 8, 21)).toISOString() })
        .where('name', '=', 'Heraclea')
        .execute();
      await db.deleteFrom('users').where('id', '=', 'user-gone').execute();
      await entry('entry-1', 'user-hannibal');
      await entry('entry-2', 'user-scipio', {
        games: ['triumph', 'fantasy'],
        at: inRange,
      });
      for (const [id, bytes] of [
        ['photo-1', 2048],
        ['photo-2', 1024],
      ] as const) {
        await insertCollectionPhoto(db, {
          id,
          entryId: 'entry-1',
          userId: 'user-hannibal',
          position: 0,
          width: 800,
          height: 600,
          bytes,
          at,
        });
      }
    });

    it('counts the real tables, whatever the log holds', async () => {
      expect((await stats({})).totals).toEqual({
        users: { account: 3, anonymous: 2, added: 3, addedBefore: 1 },
        lists: {
          account: 4,
          anonymous: 2,
          added: 1,
          addedBefore: 5,
          games: { triumph: 5, fantasy: 1 },
        },
        shares: {
          account: 2,
          anonymous: 2,
          added: 1,
          addedBefore: 3,
          games: { triumph: 3, fantasy: 1 },
        },
        collectionEntries: {
          account: 2,
          anonymous: 0,
          added: 1,
          addedBefore: 1,
          games: { triumph: 2, fantasy: 1 },
        },
        photos: { photos: 2, bytes: 3072 },
      });
    });

    it('counts only the audience asked for', async () => {
      const account = (await stats({ audience: 'account' })).totals;
      expect(account.users).toEqual({
        account: 3,
        anonymous: 0,
        added: 1,
        addedBefore: 1,
      });
      expect(account.lists).toEqual({
        account: 4,
        anonymous: 0,
        added: 1,
        addedBefore: 3,
        games: { triumph: 3, fantasy: 1 },
      });
      const anonymous = (await stats({ audience: 'anonymous' })).totals;
      expect(anonymous.users).toEqual({
        account: 0,
        anonymous: 2,
        added: 2,
        addedBefore: 0,
      });
      expect(anonymous.shares).toEqual({
        account: 0,
        anonymous: 2,
        added: 0,
        addedBefore: 2,
        games: { triumph: 2, fantasy: 0 },
      });
      expect(anonymous.collectionEntries).toEqual({
        account: 0,
        anonymous: 0,
        added: 0,
        addedBefore: 0,
        games: { triumph: 0, fantasy: 0 },
      });
    });

    it('counts only the game asked for, but every player', async () => {
      const { totals } = await stats({ game: 'fantasy' });

      expect(totals.users).toEqual((await stats({})).totals.users);
      expect(totals.lists).toEqual({
        account: 1,
        anonymous: 0,
        added: 1,
        addedBefore: 0,
        games: { triumph: 0, fantasy: 1 },
      });
      expect(totals.shares).toMatchObject({ account: 1, anonymous: 0 });
      expect(totals.collectionEntries).toMatchObject({
        account: 1,
        anonymous: 0,
        games: { triumph: 1, fantasy: 1 },
      });
    });

    it('ranks the armies built most, the data versions lists are on, and how shares are opened', async () => {
      const { lists } = await stats({});

      expect(lists.mostBuilt).toEqual([
        { armyListId: fixtureArmyListId, lists: 5 },
      ]);
      expect(lists.dataVersions).toEqual({
        current: null,
        versions: [
          { dataVersion: fixtureDataVersion, lists: 5 },
          { dataVersion: olderDataVersion, lists: 1 },
        ],
      });
      expect(lists.shares).toEqual({
        shares: 4,
        openedInRange: 1,
        neverReopened: 2,
      });
    });

    it('keeps the list insights to the audience and the game asked for', async () => {
      const anonymous = (await stats({ audience: 'anonymous' })).lists;
      expect(anonymous.mostBuilt).toEqual([
        { armyListId: fixtureArmyListId, lists: 2 },
      ]);
      expect(anonymous.shares).toEqual({
        shares: 2,
        openedInRange: 0,
        neverReopened: 1,
      });

      const goblins = (await stats({ game: 'fantasy' })).lists;
      expect(goblins.mostBuilt).toEqual([]);
      expect(goblins.dataVersions.versions).toEqual([
        { dataVersion: fixtureDataVersion, lists: 1 },
      ]);
    });
  });

  it('never returns a user id, an address or an email', async () => {
    await seedEvents();

    const returned = JSON.stringify(await stats({ range: '90d' }));

    for (const secret of [
      'user-hannibal',
      'user-scipio',
      'user-browser',
      '203.0.113',
      '2001:db8',
      '@',
    ]) {
      expect(returned).not.toContain(secret);
    }
  });
});
