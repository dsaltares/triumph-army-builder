'use client';

import { parseAsStringLiteral, useQueryStates } from 'nuqs';
import {
  statsAudiences,
  statsGames,
  statsRanges,
} from '@/lib/domain/usage/stats-window';

export const defaultRange = '30d';

export const dashboardParsers = {
  range: parseAsStringLiteral(statsRanges).withDefault(defaultRange),
  audience: parseAsStringLiteral(statsAudiences).withDefault('all'),
  game: parseAsStringLiteral(statsGames).withDefault('all'),
};

export const useDashboardParams = () => useQueryStates(dashboardParsers);
