import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';

interface LayerLegendSectionProps {
  title: string;
  infoTitle: string;
  infoDescription: string;
  visible: boolean;
  opacity: number;
  onVisibleChange: (visible: boolean) => void;
  onOpacityChange: (opacity: number) => void;
  children: ReactNode;
}

export function LayerLegendSection({
  title,
  infoTitle,
  infoDescription,
  visible,
  opacity,
  onVisibleChange,
  onOpacityChange,
  children,
}: LayerLegendSectionProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-900">{title}</span>
          <Popover>
            <PopoverTrigger
              aria-label={`${title} methodology & source origin`}
              className="inline-flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
            >
              <Info className="h-3 w-3" />
            </PopoverTrigger>
            <PopoverContent side="right" className="w-72 space-y-2">
              <div className="font-semibold text-slate-900">{infoTitle}</div>
              <p className="text-slate-600 leading-relaxed text-[11px]">
                {infoDescription}
              </p>
            </PopoverContent>
          </Popover>
        </div>
        <Switch
          size="sm"
          checked={visible}
          onCheckedChange={onVisibleChange}
          aria-label={`Toggle ${title}`}
        />
      </div>

      {children}

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-600">Layer Opacity</span>
          <span className="font-mono tabular-nums font-medium text-slate-900">
            {Math.round(opacity * 100)}%
          </span>
        </div>
        <Slider
          aria-label={`${title} opacity`}
          min={0}
          max={100}
          step={5}
          disabled={!visible}
          value={[Math.round(opacity * 100)]}
          onValueChange={(value) => {
            const next = Array.isArray(value) ? value[0] : value;
            onOpacityChange(next / 100);
          }}
        />
      </div>
    </div>
  );
}
