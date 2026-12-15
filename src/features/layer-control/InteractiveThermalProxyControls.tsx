import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { formatTemp, type TemperatureUnit } from '../../shared/lib/format.ts';
import type { CityProfile } from '../../shared/schemas/heat.ts';

export function InteractiveThermalProxyControls({
  city,
  temperatureUnit,
  minHviFilter,
  onMinHviChange,
  layerOpacity,
  onOpacityChange,
  plumeActive,
  onPlumeChange,
}: {
  city: CityProfile;
  temperatureUnit: TemperatureUnit;
  minHviFilter: number;
  onMinHviChange: (value: number) => void;
  layerOpacity: number;
  onOpacityChange: (value: number) => void;
  plumeActive: boolean;
  onPlumeChange: (enabled: boolean) => void;
}) {
  return (
    <>
      <div>
        <div
          className="h-2 w-full rounded-xs"
          style={{
            opacity: layerOpacity,
            background: 'linear-gradient(90deg, #0D9488 0%, #38BDF8 28%, #F59E0B 55%, #EA580C 78%, #DC2626 100%)',
          }}
        />
        <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
          <span>Cool {formatTemp(city.baselineMeanTempC - 3, temperatureUnit)}</span>
          <span>Base {formatTemp(city.baselineMeanTempC, temperatureUnit)}</span>
          <span>UHI {formatTemp(city.baselineMeanTempC + 5, temperatureUnit)}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-0.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Min HVI</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {minHviFilter === 0 ? 'All' : `≥ ${minHviFilter}`}
            </span>
          </div>
          <Slider
            aria-label="Filter tracts by minimum heat vulnerability index"
            min={0}
            max={80}
            step={5}
            value={[minHviFilter]}
            onValueChange={(value) => onMinHviChange(Array.isArray(value) ? value[0] : value)}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Opacity</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {Math.round(layerOpacity * 100)}%
            </span>
          </div>
          <Slider
            aria-label="Adjust thermal layer opacity"
            min={25}
            max={100}
            step={5}
            value={[Math.round(layerOpacity * 100)]}
            onValueChange={(value) => onOpacityChange((Array.isArray(value) ? value[0] : value) / 100)}
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-0.5 text-[11px]">
        <span className="text-slate-600">Thermal plume field</span>
        <Switch
          size="sm"
          checked={plumeActive}
          onCheckedChange={onPlumeChange}
          aria-label="Toggle thermal plume heatmap"
        />
      </div>
    </>
  );
}
