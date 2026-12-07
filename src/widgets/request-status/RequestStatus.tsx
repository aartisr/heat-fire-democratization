import { Check, LoaderCircle } from 'lucide-react';
import { useRequestStatus } from '../../shared/api/request-status.ts';

/**
 * Platform-level presentation for the application's async status contract.
 * Request lifecycle logic lives in shared/api/request-status.ts so every
 * surface gets the same behavior automatically.
 */
export function RequestStatus() {
  const { phase, isWorking, label } = useRequestStatus();

  if (phase === 'idle') return null;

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
