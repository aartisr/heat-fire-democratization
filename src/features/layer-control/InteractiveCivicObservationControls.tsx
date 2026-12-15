import { Switch } from '@/components/ui/switch';

export function InteractiveCivicObservationControls({
  reportCount,
  reportsVisible,
  onReportsVisibleChange,
  wildfireCount,
  wildfiresVisible,
  onWildfiresVisibleChange,
}: {
  reportCount: number;
  reportsVisible: boolean;
  onReportsVisibleChange: (visible: boolean) => void;
  wildfireCount: number;
  wildfiresVisible: boolean;
  onWildfiresVisibleChange: (visible: boolean) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-end gap-2 text-[11px] text-slate-700">
        <span className="inline-flex items-center gap-1.5 text-slate-600">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-white bg-red-700 shadow-2xs" />
          <span className="font-mono tabular-nums">{reportCount} reports</span>
        </span>
        <Switch
          size="sm"
          checked={reportsVisible}
          onCheckedChange={onReportsVisibleChange}
          aria-label="Toggle citizen heat reports"
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-md border border-red-100 bg-red-50/70 px-2.5 py-2 text-[11px]">
        <div className="min-w-0">
          <div className="font-semibold text-red-900">Wildfire incident zones</div>
          <div className="truncate text-red-800/70">
            {wildfireCount} planning {wildfireCount === 1 ? 'scenario' : 'scenarios'} · not live emergency data
          </div>
        </div>
        <Switch
          size="sm"
          checked={wildfiresVisible}
          onCheckedChange={onWildfiresVisibleChange}
          aria-label="Toggle wildfire incident zones"
        />
      </div>
    </>
  );
}
