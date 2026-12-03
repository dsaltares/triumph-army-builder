'use client';

import { parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import {
  type Game,
  games,
  type TroopTypeCode,
  troopTypeCodes,
} from '@/lib/data/schema';
import { campEntryParam, heroEntryParam } from '@/lib/navigation';

export type NewEntry =
  | { kind: 'stands'; troopType: TroopTypeCode | null; game?: Game }
  | { kind: 'hero' }
  | { kind: 'camp'; game?: Game; army?: string };

const isTroopType = (code: string): code is TroopTypeCode =>
  (troopTypeCodes as readonly string[]).includes(code);

const newEntryOf = (
  param: string | null,
  game: Game | null,
  army: string | null,
): NewEntry | undefined => {
  if (param === null) {
    return undefined;
  }
  if (param === heroEntryParam) {
    return { kind: 'hero' };
  }
  if (param === campEntryParam) {
    return {
      kind: 'camp',
      ...(game === null ? {} : { game }),
      ...(army === null || army === '' ? {} : { army }),
    };
  }
  return {
    kind: 'stands',
    troopType: isTroopType(param) ? param : null,
    ...(game === null ? {} : { game }),
  };
};

const paramsOf = (next: NewEntry | undefined) => {
  if (next === undefined) {
    return { new: null, game: null, army: null };
  }
  switch (next.kind) {
    case 'hero':
      return { new: heroEntryParam, game: null, army: null };
    case 'camp':
      return {
        new: campEntryParam,
        game: next.game ?? null,
        army: next.army ?? null,
      };
    case 'stands':
      return { new: next.troopType ?? '', game: next.game ?? null, army: null };
  }
};

const newEntryParams = {
  new: parseAsString,
  game: parseAsStringLiteral(games),
  army: parseAsString,
};

export const useNewEntryParam = () => {
  const [params, setParams] = useQueryStates(newEntryParams);
  const setNewEntry = (next: NewEntry | undefined) => setParams(paramsOf(next));
  return [
    newEntryOf(params.new, params.game, params.army),
    setNewEntry,
  ] as const;
};
