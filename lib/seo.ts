import type { Metadata } from 'next';
import { routes } from './navigation.ts';

export const indexedRoutes = [
  routes.home,
  routes.armies,
  routes.categories,
  routes.reference,
  routes.troopTypes,
  routes.battleCards,
  routes.fantasyTroopTypes,
  routes.fantasyBattleCards,
  routes.privacy,
  routes.terms,
  routes.cookies,
] as const;

export const crawlerDisallowed = ['/api/'] as const;

export const canonical = (path: string): Metadata => ({
  alternates: { canonical: path },
});

export const unlisted: Metadata = {
  robots: { index: false, follow: true },
};
