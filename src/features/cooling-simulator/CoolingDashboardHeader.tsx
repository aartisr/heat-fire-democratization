import { Download, RotateCcw } from 'lucide-react';

export function CoolingDashboardHeader({
  cityName,
  state,
  onReset,
  onExport,
}: {
  cityName: string;
  state: string;
  onReset: () => void;
  onExport: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
      <div>
        <div className="flex items-center gap-2"><h1 className="text-xl font-bold tracking-tight text-slate-900">Cooling Intervention Dashboard</h1><span className="text-xs text-slate-400 font-medium">·</span><span className="text-xs text-slate-600 font-medium">{cityName}, {state}</span></div>
        <p className="mt-1 text-xs text-slate-600">Simulate neighborhood-level thermal reduction and microclimate cooling via urban tree canopy expansion.</p>
      </div>
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={onReset} className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"><RotateCcw className="h-3.5 w-3.5" /><span>Reset Baseline</span></button>
        <button type="button" onClick={onExport} className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"><Download className="h-3.5 w-3.5" /><span>Export CSV</span></button>
      </div>
    </div>
  );
}
