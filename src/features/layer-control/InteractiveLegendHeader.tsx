import { ChevronDown, ChevronUp, Layers3, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { CollapsibleTrigger } from '@/components/ui/collapsible';

export function InteractiveLegendHeader({
  open,
  visibleTracts,
  totalTracts,
  sensorCount,
  hasCustomFilters,
  onReset,
}: {
  open: boolean;
  visibleTracts: number;
  totalTracts: number;
  sensorCount: number;
  hasCustomFilters: boolean;
  onReset: () => void;
}) {
  return (
    <CardHeader className={`flex flex-row items-center justify-between gap-2 px-3.5 py-2.5 ${open ? 'border-b border-slate-200' : ''}`}>
      <div className="min-w-0">
        <CardTitle className="flex items-center gap-1.5 text-xs font-semibold tracking-tight text-slate-900">
          <Layers3 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          <span>{open ? 'Geospatial Layers & Legend' : 'Map layers'}</span>
        </CardTitle>
        <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
          {visibleTracts}/{totalTracts} tracts · {sensorCount} nodes
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {hasCustomFilters && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onReset}
            aria-label="Reset legend filters"
            title="Reset legend filters"
            className="cursor-pointer text-slate-500 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" />
          </Button>
        )}
        <CollapsibleTrigger
          aria-label={open ? 'Collapse legend' : 'Expand legend'}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </CollapsibleTrigger>
      </div>
    </CardHeader>
  );
}
