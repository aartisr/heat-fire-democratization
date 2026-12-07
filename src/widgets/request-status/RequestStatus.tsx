import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { Check, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * A small, global acknowledgement for asynchronous work.
 * It stays out of the way when idle, but makes background requests visible
 * so users never have to infer whether a city change or refresh was received.
 */
export function RequestStatus() {
  const fetchingCount = useIsFetching();
  const mutatingCount = useIsMutating();
  const isWorking = fetchingCount > 0 || mutatingCount > 0;
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (isWorking) {
      setShowCompleted(false);
      return;
    }

    const timer = window.setTimeout(() => setShowCompleted(true), 120);
    const hideTimer = window.setTimeout(() => setShowCompleted(false), 1700);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(hideTimer);
    };
  }, [isWorking]);

  if (!isWorking && !showCompleted) return null;

  const label = isWorking
    ? mutatingCount > 0
      ? 'Saving your changes…'
      : 'Loading the latest city data…'
    : 'Data is up to date';

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center px-4"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur-sm ${
          isWorking
            ? 'border-blue-200 bg-blue-50/95 text-blue-800'
            : 'border-emerald-200 bg-emerald-50/95 text-emerald-800'
        }`}
      >
        {isWorking ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{label}</span>
      </div>
      {isWorking && (
        <div
          className="absolute inset-x-0 top-0 h-0.5 origin-left animate-[request-progress_1.4s_ease-in-out_infinite] bg-blue-600"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
