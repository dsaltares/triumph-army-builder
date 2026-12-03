import { describe, expect, it } from 'vitest';
import type { Game } from '@/lib/data/schema.ts';
import { armyDetail, fixtureSelection } from '@/test/fixtures/army.ts';
import {
  sampleBattleCardCosts,
  sampleCuration,
  sampleTroopTypes,
} from '@/test/sample.ts';
import {
  troopTypeCosts,
  troopTypeFactors,
  troopTypeNames,
} from '../troop-types.ts';
import { buildArmyList } from './army-list.ts';
import {
  type ArmySelection,
  emptySelection,
  withArmyBattleCard,
} from './selection.ts';
import { type CollectedEntry, collectionReading } from './shared-view.ts';
import { armySheet } from './sheet.ts';

const armyList = buildArmyList(armyDetail());

const reading = (
  collection: readonly CollectedEntry[],
  selection: ArmySelection = fixtureSelection(),
) =>
  collectionReading(
    selection,
    armyList,
    armySheet({
      listName: 'My list',
      armyList,
      selection,
      costs: {
        troopTypes: troopTypeCosts(sampleTroopTypes),
        battleCards: sampleBattleCardCosts,
      },
      names: troopTypeNames(sampleTroopTypes),
      factors: troopTypeFactors(sampleTroopTypes),
      movement: sampleCuration.movement,
      cardNames: {},
    }),
    collection,
    [],
  );

const camp = (
  id: string,
  overrides: Partial<{ armies: string[]; tags: string[]; games: Game[] }> = {},
): CollectedEntry => ({
  id,
  name: id,
  kind: 'camp',
  count: 1,
  armies: [],
  tags: [],
  games: ['triumph'],
  status: 'painted',
  ...overrides,
});

const campLines = (
  collection: readonly CollectedEntry[],
  selection?: ArmySelection,
) => {
  const read = reading(collection, selection);
  return read.kind === 'coverage'
    ? read.camp.flatMap(({ lines }) =>
        lines.map(({ kind, stands, covered, toBuy, sources }) => ({
          kind,
          stands,
          covered,
          toBuy,
          sources: sources.map(({ entry, fit }) => ({ entry, fit })),
        })),
      )
    : [];
};

describe('the camp of a Triumph! list', () => {
  it('needs one camp, counted with the stands still to buy', () => {
    const read = reading([]);

    expect(campLines([])).toEqual([
      { kind: 'camp', stands: 1, covered: 0, toBuy: 1, sources: [] },
    ]);
    expect(read).toMatchObject({ stands: 5, toBuy: 5, armyListId: 'army-1' });
  });

  it('matches a camp that names the army', () => {
    expect(
      campLines([camp('baggage', { armies: ['army-9', 'army-1'] })]),
    ).toEqual([
      {
        kind: 'camp',
        stands: 1,
        covered: 1,
        toBuy: 0,
        sources: [{ entry: 'baggage', fit: 'match' }],
      },
    ]);
  });

  it('matches a camp whose tag is a word of the army name', () => {
    expect(
      campLines([camp('tents', { tags: ['fixture'] })])[0]?.sources,
    ).toEqual([{ entry: 'tents', fit: 'match' }]);
  });

  it('prefers the camp that names the army over a stand-in', () => {
    expect(
      campLines([camp('wagons'), camp('baggage', { armies: ['army-1'] })])[0]
        ?.sources,
    ).toEqual([{ entry: 'baggage', fit: 'match' }]);
  });

  it('takes any other camp kept for Triumph! as a stand-in', () => {
    expect(
      campLines([camp('wagons', { armies: ['army-9'] })])[0]?.sources,
    ).toEqual([{ entry: 'wagons', fit: 'standIn' }]);
  });

  it('never takes a camp kept for Fantasy Triumph alone', () => {
    expect(
      campLines([camp('tents', { armies: ['army-1'], games: ['fantasy'] })])[0]
        ?.sources,
    ).toEqual([]);
  });

  it('never spends a camp on stands', () => {
    const read = reading([camp('baggage', { armies: ['army-1'] })]);

    expect(read).toMatchObject({ covered: 1, toBuy: 4 });
  });

  it('needs no camp when the list took No Camp, or has no stands yet', () => {
    expect(
      campLines([], withArmyBattleCard(fixtureSelection(), 'NC', 1)),
    ).toEqual([]);
    expect(
      campLines(
        [],
        emptySelection({
          army: armyList.id,
          dataVersion: fixtureSelection().dataVersion,
          year: -2900,
        }),
      ),
    ).toEqual([]);
  });
});
