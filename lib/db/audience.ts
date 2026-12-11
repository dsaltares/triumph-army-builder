import { sql } from 'kysely';
import type { EventAudience } from './activity-events.ts';

export const userIsAnonymous = sql<number>`coalesce("users"."isAnonymous", 0)`;

export const orphanIsAnonymous = sql<number>`coalesce("users"."isAnonymous", 1)`;

export const audienceFlag = (audience: EventAudience) => {
  if (audience === 'all') {
    return null;
  }
  return audience === 'anonymous' ? 1 : 0;
};
