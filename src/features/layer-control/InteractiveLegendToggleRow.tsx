import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function InteractiveLegendToggleRow({
  title,
  ariaLabel,
  checked,
  onCheckedChange,
  swatchClassName,
  tooltip,
}: {
  title: string;
  ariaLabel: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  swatchClassName: string;
  tooltip: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <span className={`inline-block h-2.5 w-2.5 rounded-xs ${swatchClassName}`} aria-hidden="true" />
        <span className="text-xs font-semibold text-slate-900">{title}</span>
        <Tooltip>
          <TooltipTrigger
            aria-label={`${title} details`}
            className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700"
          >
            <Info className="h-3 w-3" />
          </TooltipTrigger>
          <TooltipContent side="right">{tooltip}</TooltipContent>
        </Tooltip>
      </div>
      <Switch size="sm" checked={checked} onCheckedChange={onCheckedChange} aria-label={ariaLabel} />
    </div>
  );
}
