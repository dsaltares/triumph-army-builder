'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { referenceStaleTime, useReference } from '@/components/use-reference';
import { formatYearSpan } from '@/lib/format';
import { useTRPC } from '@/lib/trpc/client';

export type ArmyNames = {
  ids: readonly string[];
  nameOf: (id: string) => string | undefined;
  labelOf: (id: string) => string;
};

export const useArmyNames = (): ArmyNames => {
  const trpc = useTRPC();
  const locale = useLocale();
  const { reference } = useReference();
  const index = useQuery(
    trpc.reference.index.queryOptions(reference ?? skipToken, {
      staleTime: referenceStaleTime,
    }),
  );
  return useMemo(() => {
    const armies = index.data?.armies ?? [];
    const byId = new Map(armies.map((army) => [army.id, army]));
    return {
      ids: armies.map(({ id }) => id),
      nameOf: (id) => byId.get(id)?.name,
      labelOf: (id) => {
        const army = byId.get(id);
        return army ? `${army.name} · ${formatYearSpan(army, locale)}` : id;
      },
    };
  }, [index.data, locale]);
};
