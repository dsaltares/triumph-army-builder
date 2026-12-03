import type { Game, TroopTypeCode } from '../../data/schema.ts';

export const collectionStatuses = [
  'unpainted',
  'inProgress',
  'painted',
] as const;

export type CollectionStatus = (typeof collectionStatuses)[number];

export const collectionEntryKinds = ['stands', 'hero', 'camp'] as const;

export type CollectionEntryKind = (typeof collectionEntryKinds)[number];

type EntryFields = {
  id: string;
  name: string;
  count: number;
  tags: string[];
  games: Game[];
  status: CollectionStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type StandsEntry = EntryFields & {
  kind: 'stands';
  troopType: TroopTypeCode;
};

export type HeroEntry = EntryFields & { kind: 'hero' };

export type CampEntry = EntryFields & { kind: 'camp'; armies: string[] };

export type CollectionEntry = StandsEntry | HeroEntry | CampEntry;

export type HeroKind = { kind: 'hero' };

export type CampKind = { kind: 'camp' };

export type NotStandsKind = HeroKind | CampKind;

export const isHeroEntry = (entry: object): entry is HeroKind =>
  'kind' in entry && entry.kind === 'hero';

export const isCampEntry = (entry: object): entry is CampKind =>
  'kind' in entry && entry.kind === 'camp';

export const isStandsEntry = (entry: object) =>
  !isHeroEntry(entry) && !isCampEntry(entry);

export const standsOnly = <Entry extends object>(
  entries: readonly Entry[],
): Exclude<Entry, NotStandsKind>[] =>
  entries.filter((entry): entry is Exclude<Entry, NotStandsKind> =>
    isStandsEntry(entry),
  );

export const heroGames: readonly Game[] = ['fantasy'];

export const standsGames: readonly Game[] = ['triumph'];

export const defaultGamesOf = (kind: CollectionEntryKind | undefined) =>
  kind === 'hero' ? heroGames : standsGames;

type GamedEntry = {
  kind?: CollectionEntryKind;
  games?: readonly Game[];
};

export const belongsTo = ({ kind, games }: GamedEntry, game: Game) =>
  (games ?? defaultGamesOf(kind)).includes(game);

export const triumphStands = <Entry extends object>(
  entries: readonly Entry[],
): Exclude<Entry, NotStandsKind>[] =>
  standsOnly(entries).filter((entry) => belongsTo(entry, 'triumph'));

export const triumphCamps = <Entry extends object>(
  entries: readonly Entry[],
): Extract<Entry, CampKind>[] =>
  entries.filter(
    (entry): entry is Extract<Entry, CampKind> =>
      isCampEntry(entry) && belongsTo(entry, 'triumph'),
  );
