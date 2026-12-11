import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboard } from '@/components/admin/admin-dashboard';
import { bundlePaths } from '@/lib/data/bundle';
import {
  type ActivityEvent,
  type EventActor,
  type EventOrigin,
  type ListEventKind,
  recordEvent,
} from '@/lib/db/activity-events';
import { insertArmy } from '@/lib/db/armies';
import { serveApi } from '@/test/api';
import {
  armyIndexEntry,
  fixtureDataVersion,
  fixtureSelection,
} from '@/test/fixtures/army';
import { fantasySelection } from '@/test/fixtures/fantasy';
import { renderUi, type UiOptions } from '@/test/ui';

vi.mock('next/navigation', () => import('@/test/next-navigation'));

const api = serveApi({
  bundle: {
    [bundlePaths.index]: {
      meta: {
        source: 'https://meshwesh.example.test',
        fetchedAt: '2026-09-17T00:00:00.000Z',
        contentHash: 'abcdef01',
      },
      armies: [armyIndexEntry()],
    },
  },
});

const admin = 'user-scipio';

const hannibal: EventActor = { userId: admin, isAnonymous: false };

const browser: EventActor = { userId: 'user-browser', isAnonymous: true };

const carthage: EventOrigin = {
  ip: '203.0.113.7',
  location: { country: 'TN', region: 'Tunis', city: 'Carthage' },
};

const rome: EventOrigin = {
  ip: '2001:db8::1',
  location: { country: 'IT', region: 'Lazio', city: 'Rome' },
};

const triumph = (kind: ListEventKind) =>
  ({ kind, props: { game: 'triumph' } }) as const;

const fantasy = (kind: ListEventKind) =>
  ({ kind, props: { game: 'fantasy' } }) as const;

const record = (
  event: ActivityEvent,
  actor: EventActor | null,
  month: number,
  day: number,
  origin: EventOrigin = carthage,
) =>
  recordEvent(api.database(), {
    event,
    actor,
    origin,
    now: () => new Date(Date.UTC(2026, month - 1, day, 12)).toISOString(),
  });

const at = new Date(Date.UTC(2026, 8, 10)).toISOString();

const seedTotals = async () => {
  await api
    .database()
    .insertInto('users')
    .values([
      {
        id: 'user-browser',
        name: 'user-browser',
        email: 'user-browser@example.test',
        image: null,
        isAnonymous: 1,
      },
    ])
    .execute();
  const selection = fixtureSelection();
  for (const [id, userId] of [
    ['army-1', admin],
    ['army-2', admin],
    ['army-3', 'user-browser'],
  ] as const) {
    await insertArmy(api.database(), { id, userId, name: id, selection, at });
  }
};

const open = (options: UiOptions = {}) =>
  renderUi(<AdminDashboard />, { wrap: api.wrap, ...options });

const tile = async (name: string) =>
  within(await screen.findByRole('region', { name }));

const chart = async (name: string) => screen.findByRole('figure', { name });

beforeEach(async () => {
  await api.signInAsAdmin(admin);
});

describe('the admin dashboard', () => {
  it('tiles the totals', async () => {
    await seedTotals();
    open();

    expect((await tile('Players')).getByText('2')).toBeInTheDocument();
    expect((await tile('Saved lists')).getByText('3')).toBeInTheDocument();
    expect((await tile('Shares')).getByText('0')).toBeInTheDocument();
    expect(
      (await tile('Collection entries')).getByText('0'),
    ).toBeInTheDocument();
  });

  it('splits the lists by game, counts what was added in range, and sizes the photos', async () => {
    await seedTotals();
    await insertArmy(api.database(), {
      id: 'army-goblins',
      userId: admin,
      name: 'Goblin raid',
      game: 'fantasy',
      selection: fantasySelection(),
      at,
    });
    open();

    const lists = await tile('Saved lists');
    expect(
      lists.getByText('Triumph! 3 · Fantasy Triumph 1'),
    ).toBeInTheDocument();
    expect(
      lists.getByText('+4 in range · +0 the range before'),
    ).toBeInTheDocument();
    const photos = await tile('Collection photos');
    expect(photos.getByText('0')).toBeInTheDocument();
    expect(photos.getByText('0 byte stored')).toBeInTheDocument();
  });

  it('narrows to one game and keeps it in the URL', async () => {
    await seedTotals();
    await record(triumph('list.created'), hannibal, 9, 10);
    await record(fantasy('list.created'), hannibal, 9, 11);
    await record(fantasy('list.created'), browser, 9, 12);
    const onUrlUpdate = vi.fn();
    const { user } = open({ onUrlUpdate });
    expect(await chart('Lists created')).toHaveTextContent('3 in range');

    await user.click(screen.getByRole('button', { name: 'Fantasy Triumph' }));

    expect(
      await screen.findByText(
        /Lists, shares and list changes count Fantasy Triumph alone/,
      ),
    ).toBeInTheDocument();
    expect(await chart('Lists created')).toHaveTextContent('2 in range');
    expect(
      (await tile('Saved lists')).queryByText(/Triumph! \d/),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('No saved lists')).toBeInTheDocument();
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe('?game=fantasy');
  });

  it('charts list and collection changes by kind', async () => {
    await record(triumph('list.duplicated'), hannibal, 9, 10);
    await record(triumph('list.deleted'), browser, 9, 11);
    await record({ kind: 'collection.entry_added' }, hannibal, 9, 12);
    await record({ kind: 'collection.photo_uploaded' }, hannibal, 9, 12);
    await record({ kind: 'collection.photo_uploaded' }, hannibal, 9, 13);
    open();

    expect(await chart('List changes')).toHaveTextContent('2 in range');
    expect(await chart('Collection changes')).toHaveTextContent('3 in range');
  });

  it('counts anonymous players who claimed an account and sign-ups who confirmed', async () => {
    await record(triumph('list.created'), browser, 9, 10);
    await record(
      triumph('list.created'),
      { userId: 'user-pyrrhus', isAnonymous: true },
      9,
      10,
    );
    await record({ kind: 'account.signed_up' }, hannibal, 9, 11);
    await record({ kind: 'account.claimed' }, hannibal, 9, 11);
    await record({ kind: 'account.email_verified' }, hannibal, 9, 12);
    open();

    const anonymous = await tile('Anonymous players');
    expect(anonymous.getByText('2')).toBeInTheDocument();
    expect(
      (await tile('Claimed an account')).getByText('50% of anonymous players'),
    ).toBeInTheDocument();
    expect(
      (await tile('Confirmed their email')).getByText('100% of sign-ups'),
    ).toBeInTheDocument();
  });

  it('ranks the armies built most by name, and the data versions lists are on', async () => {
    await seedTotals();
    await insertArmy(api.database(), {
      id: 'army-old',
      userId: admin,
      name: 'army-old',
      selection: fixtureSelection({ dataVersion: '2026-08-01.00000000' }),
      at,
    });
    open();

    const armies = await screen.findByRole('region', {
      name: 'Armies built most',
    });
    expect(await within(armies).findByText('Fixture Army')).toBeInTheDocument();
    const versions = screen.getByRole('region', {
      name: 'Lists by data version',
    });
    expect(
      within(versions)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([
      `Data version${fixtureDataVersion} · currentLists3`,
      'Data version2026-08-01.00000000Lists1',
    ]);
    expect(
      screen.getByText(
        '0 shares · 0 opened in range · 0 never opened after the day they were made',
      ),
    ).toBeInTheDocument();
  });

  it('charts the series and ranks the countries activity came from', async () => {
    await record(triumph('list.created'), hannibal, 9, 10);
    await record(triumph('list.created'), browser, 9, 12, rome);
    await record(triumph('list.edited'), hannibal, 9, 12);
    await record(
      { kind: 'account.signed_in', props: { method: 'google' } },
      hannibal,
      9,
      14,
    );
    open();

    expect(await chart('Lists created')).toHaveTextContent('2 in range');
    expect(await chart('List changes')).toHaveTextContent('1 in range');
    const signIns = screen.getByRole('region', { name: 'Sign-ins by method' });
    expect(
      within(signIns)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([
      'MethodGoogleSign-ins1',
      'MethodEmail and passwordSign-ins0',
      'MethodDiscordSign-ins0',
    ]);
    expect(await chart('Shares minted')).toHaveTextContent('0 in range');
    expect(
      screen.getByText(
        '20 August 2026 – 18 September 2026 · counted per day from the activity log.',
      ),
    ).toBeInTheDocument();
    const countries = screen.getByRole('region', { name: 'Countries' });
    expect(
      within(countries)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['CountryTunisiaEvents3', 'CountryItalyEvents1']);
    expect(
      within(screen.getByRole('region', { name: 'Cities' })).getByText(
        'Carthage, Tunis, Tunisia',
      ),
    ).toBeInTheDocument();
  });

  it('leaves views of the dashboard itself out of the top pages', async () => {
    await record(
      { kind: 'page.viewed', props: { route: '/admin' } },
      hannibal,
      9,
      10,
    );
    await record(
      { kind: 'page.viewed', props: { route: '/armies' } },
      browser,
      9,
      10,
    );
    open();

    const pages = await screen.findByRole('region', { name: 'Top pages' });
    expect(
      within(pages)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Page/armiesViews1']);
  });

  it('ranks the pages viewed and the filters chosen', async () => {
    const viewed = (route: string) =>
      ({ kind: 'page.viewed', props: { route } }) as const;
    const filtered = (key: string, value: string) =>
      ({ kind: 'filter.used', props: { key, value } }) as const;
    await record(viewed('/armies'), null, 9, 10);
    await record(viewed('/armies'), browser, 9, 11);
    await record(viewed('/armies/[id]/build'), hannibal, 9, 12);
    await record(filtered('armies.topography', 'Hilly'), null, 9, 12);
    await record(filtered('armies.topography', 'Hilly'), browser, 9, 13);
    await record(filtered('collection.status', 'painted'), hannibal, 9, 13);
    open();

    const pages = await screen.findByRole('region', { name: 'Top pages' });
    expect(
      within(pages)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Page/armiesViews2', 'Page/armies/[id]/buildViews1']);
    const filters = screen.getByRole('region', { name: 'Filters used' });
    expect(
      within(filters)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([
      'FilterArmy topographyValueHillyUses2',
      'FilterCollection statusValuepaintedUses1',
    ]);
  });

  it('says when nothing was viewed or filtered, while other activity shows', async () => {
    await record(triumph('list.created'), hannibal, 9, 10);
    open();

    expect(
      await screen.findByText('No page views or filters'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Top pages' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the page and filter tables under the audience asked for', async () => {
    await record(
      { kind: 'page.viewed', props: { route: '/collection' } },
      hannibal,
      9,
      10,
    );
    await record(
      { kind: 'page.viewed', props: { route: '/armies' } },
      browser,
      9,
      10,
    );
    open({ searchParams: '?audience=anonymous' });

    const pages = await screen.findByRole('region', { name: 'Top pages' });
    expect(
      within(pages)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Page/armiesViews1']);
  });

  it('widens the range and keeps it in the URL', async () => {
    await record(triumph('list.created'), hannibal, 9, 10);
    await record(triumph('list.created'), hannibal, 7, 1);
    const onUrlUpdate = vi.fn();
    const { user } = open({ onUrlUpdate });
    expect(await chart('Lists created')).toHaveTextContent('1 in range');

    await user.click(screen.getByRole('button', { name: '90 days' }));

    expect(await screen.findByText(/counted per week/)).toBeInTheDocument();
    expect(await chart('Lists created')).toHaveTextContent('2 in range');
    expect(screen.getByRole('button', { name: '90 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe('?range=90d');
  });

  it('narrows to one audience and keeps it in the URL', async () => {
    await seedTotals();
    await record(triumph('list.created'), hannibal, 9, 10);
    await record(triumph('list.created'), browser, 9, 11);
    await record(triumph('list.created'), browser, 9, 12);
    const onUrlUpdate = vi.fn();
    const { user } = open({ onUrlUpdate });
    expect(await chart('Lists created')).toHaveTextContent('3 in range');

    await user.click(screen.getByRole('button', { name: 'Anonymous' }));

    expect(
      await (await tile('Saved lists')).findByText('1'),
    ).toBeInTheDocument();
    expect(await chart('Lists created')).toHaveTextContent('2 in range');
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe(
      '?audience=anonymous',
    );
  });

  it('reads the range and audience from the URL', async () => {
    await record(triumph('list.created'), hannibal, 9, 10);
    await record(triumph('list.created'), browser, 9, 17);
    open({ searchParams: '?range=7d&audience=anonymous' });

    expect(await chart('Lists created')).toHaveTextContent('1 in range');
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Anonymous' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says when nothing happened, and offers the widest view', async () => {
    await record(triumph('list.created'), hannibal, 1, 10);
    const onUrlUpdate = vi.fn();
    const { user } = open({ searchParams: '?audience=account', onUrlUpdate });

    expect(
      await screen.findByText('Nothing happened in this range'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Where players are' }),
    ).not.toBeInTheDocument();

    const [widen] = screen.getAllByRole('button', {
      name: 'Show 12 months of everyone and every game',
    });
    expect(widen).toBeDefined();
    await user.click(widen as HTMLElement);

    expect(await chart('Lists created')).toHaveTextContent('1 in range');
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe('?range=12m');
  });

  it('offers no wider view when it already shows the widest', async () => {
    open({ searchParams: '?range=12m' });

    expect(
      await screen.findByText('Nothing happened in this range'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Show 12 months of everyone and every game',
      }),
    ).not.toBeInTheDocument();
  });

  it('says when the usage did not load', async () => {
    api.fails('admin.stats');
    open();

    expect(await screen.findByText('Usage did not load')).toBeInTheDocument();
  });
});
