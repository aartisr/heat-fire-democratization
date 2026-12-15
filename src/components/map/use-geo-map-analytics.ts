import { useEffect, useState, type RefObject } from 'react';
import type { CityAnalyticsSummary, CityId } from '../../shared/schemas/heat.ts';
import { fetchCityAnalytics } from '../../shared/api/client.ts';

export function useGeoMapAnalytics({ cityId, provided, onError }: { cityId?: CityId; provided?: CityAnalyticsSummary; onError: RefObject<((error: Error) => void) | undefined> }) {
  const [fetched, setFetched] = useState<CityAnalyticsSummary | null>(null);
  useEffect(() => {
    if (!cityId || provided) { if (!cityId) setFetched(null); return; }
    let cancelled = false;
    void fetchCityAnalytics(cityId).then((summary) => { if (!cancelled) setFetched(summary); }).catch((error: unknown) => { if (!cancelled && error instanceof Error) onError.current?.(error); });
    return () => { cancelled = true; };
  }, [cityId, provided, onError]);
  return selectGeoMapAnalytics(provided, fetched);
}

export function selectGeoMapAnalytics(provided?: CityAnalyticsSummary, fetched?: CityAnalyticsSummary | null) {
  return provided ?? fetched ?? null;
}
