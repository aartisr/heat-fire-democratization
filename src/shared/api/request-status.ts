import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

export type RequestStatusPhase = 'idle' | 'working' | 'completed';

export interface RequestStatusSnapshot {
  phase: RequestStatusPhase;
  isWorking: boolean;
  fetchingCount: number;
  mutatingCount: number;
  label: string;
}

/**
 * Application-wide async activity contract.
 *
 * Features should use TanStack Query for server work; this hook observes that
 * single runtime and turns it into a stable UX state. This keeps request
 * acknowledgement consistent across pages, retries, city changes, and future
 * data sources without coupling feature components to spinner behavior.
 */
export function useRequestStatus(): RequestStatusSnapshot {
  const fetchingCount = useIsFetching();
  const mutatingCount = useIsMutating();
  const isWorking = fetchingCount > 0 || mutatingCount > 0;
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (isWorking) {
      setShowCompleted(false);
      return;
    }

    const showTimer = window.setTimeout(() => setShowCompleted(true), 120);
    const hideTimer = window.setTimeout(() => setShowCompleted(false), 1700);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [isWorking]);

  const phase: RequestStatusPhase = isWorking
    ? 'working'
    : showCompleted
      ? 'completed'
      : 'idle';

  return {
    phase,
    isWorking,
    fetchingCount,
    mutatingCount,
    label: isWorking
      ? mutatingCount > 0
        ? 'Saving your changes…'
        : 'Loading the latest city data…'
      : 'Data is up to date',
  };
}
