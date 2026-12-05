import { Box, Layers } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import type { CityId, CityProfile } from '../../shared/schemas/heat.ts';

const CITY_OPTIONS: { id: CityId; shortLabel: string }[] = [
  { id: 'phoenix', shortLabel: 'Phoenix, AZ' },
  { id: 'nyc', shortLabel: 'New York, NY' },
  { id: 'la', shortLabel: 'Los Angeles, CA' },
];

export function CityToolbar({
  cities,
  showExtrusionToggle = true,
  rightActions,
}: {
  cities?: CityProfile[];
  showExtrusionToggle?: boolean;
  rightActions?: ReactNode;
}) {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const setActiveCity = useAtlasStore((s) => s.setActiveCity);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const setTemperatureUnit = useAtlasStore((s) => s.setTemperatureUnit);
  const mapExtrusion3D = useAtlasStore((s) => s.mapExtrusion3D);
  const setMapExtrusion3D = useAtlasStore((s) => s.setMapExtrusion3D);

  const activeCity = cities?.find((c) => c.id === activeCityId);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
      <div className="flex flex-wrap items-center gap-4">
        <div
          role="group"
          aria-label="Select metropolitan atlas"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          {CITY_OPTIONS.map((opt) => {
            const active = activeCityId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveCity(opt.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>

        {activeCity && (
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
            <span>{activeCity.regionLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-mono">
              Target Canopy {activeCity.targetCanopyPct}%
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {rightActions}
        {showExtrusionToggle && (
          <button
            type="button"
            onClick={() => setMapExtrusion3D(!mapExtrusion3D)}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              mapExtrusion3D
                ? 'border-blue-200 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {mapExtrusion3D ? (
              <Box className="h-3.5 w-3.5" />
            ) : (
              <Layers className="h-3.5 w-3.5" />
            )}
            <span>{mapExtrusion3D ? '3D Extrusion' : '2D Flat'}</span>
          </button>
        )}

        <div
          role="group"
          aria-label="Temperature scale"
          className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5"
        >
          {(['C', 'F'] as const).map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => setTemperatureUnit(unit)}
              className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-mono font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                temperatureUnit === unit
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              °{unit}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
