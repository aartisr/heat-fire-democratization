import { Crosshair } from 'lucide-react';

export function ReportDialogLocationBar({
  latitude,
  longitude,
  onPickFromMap,
}: {
  latitude: number;
  longitude: number;
  onPickFromMap: () => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
      <div className="font-mono tabular-nums text-slate-700">
        Pin: {latitude.toFixed(4)}, {longitude.toFixed(4)}
      </div>
      <button
        type="button"
        onClick={onPickFromMap}
        className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
      >
        <Crosshair className="h-3.5 w-3.5 text-blue-700" />
        <span>Pick on Map</span>
      </button>
    </div>
  );
}

export function ReportDialogSubmitActions({
  pending,
  pendingLabel,
  submitLabel,
  onCancel,
}: {
  pending: boolean;
  pendingLabel: string;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end sm:gap-3">
      <button
        type="button"
        onClick={onCancel}
        className="w-full cursor-pointer whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={pending}
        className="w-full cursor-pointer whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 sm:w-auto"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </div>
  );
}
