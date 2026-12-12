import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { commonAncestors, inbreedingCoefficient, pedigreeCompleteness } from '@avigen/shared';
import { get, type PedigreeResponse } from './api';
import { MAX_GENERATIONS } from './pedigreeLayout';

/**
 * Loads the whole pedigree (up to the generation limit) in one request, so
 * expanding branches never waits on the network and the analysis below
 * always uses the same data the tree shows.
 */
export function usePedigree(id: string) {
  return useQuery({
    queryKey: ['pedigree', id, MAX_GENERATIONS],
    queryFn: () =>
      get<PedigreeResponse>(`/birds/${encodeURIComponent(id)}/pedigree?depth=${MAX_GENERATIONS}`),
    enabled: !!id,
  });
}

export const COMPLETENESS_GENERATIONS = 4;

export function usePedigreeAnalysis(data: PedigreeResponse | undefined) {
  return useMemo(() => {
    if (!data) return null;
    const byId = new Map(data.nodes.map((n) => [n.id, n]));
    const common = [...new Set(commonAncestors(data.rootId, data.nodes))]
      .map((id) => byId.get(id))
      .filter((b) => !!b);
    return {
      coi: inbreedingCoefficient(data.rootId, data.nodes),
      common,
      completeness: pedigreeCompleteness(data.rootId, data.nodes, COMPLETENESS_GENERATIONS),
      generationsLoaded: data.depth,
    };
  }, [data]);
}
