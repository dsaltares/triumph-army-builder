import type { ArmySelection } from '../army/selection.ts';
import type { FantasySelection } from '../fantasy/selection-schema.ts';
import { coverDemands } from './coverage.ts';
import type { CampKind } from './entry.ts';
import {
  type CoverageOption,
  coverageLine,
  type NamedEntry,
} from './list-coverage.ts';

export const campDemandKey = 'camp';

const campFielding: CampKind = { kind: 'camp' };

export type CampNeed = {
  army: string | null;
  description: string;
};

export const campCoverage = (
  { army, description }: CampNeed,
  entries: readonly NamedEntry[],
): CoverageOption => {
  const demand = {
    key: campDemandKey,
    fielding: campFielding,
    name: '',
    stands: 1,
    pointsPerStand: 0,
    description,
    pin: null,
    ...(army === null ? {} : { army }),
  };
  const [cover] = coverDemands([demand], entries, []);
  return {
    id: campDemandKey,
    description: '',
    lines: [coverageLine(demand, cover, entries)],
  };
};

const noCampCard = 'NC';

export const triumphNeedsCamp = (selection: ArmySelection) =>
  (selection.armyBattleCards[noCampCard] ?? 0) === 0;

const noCampFantasyCard = 'noCamp';

export const fantasyNeedsCamp = (selection: FantasySelection) =>
  !selection.armyCards.some(({ code }) => code === noCampFantasyCard);
