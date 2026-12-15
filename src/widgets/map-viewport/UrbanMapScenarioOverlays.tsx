import { ChevronDown, ChevronUp, Flame, LocateFixed } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { WildfireEvent, NeighborhoodTract } from '../../shared/schemas/heat.ts';

interface ScreenPosition { x: number; y: number }

interface UrbanMapScenarioOverlaysProps {
  thermalWisps: NeighborhoodTract[];
  thermalPositions: Record<string, ScreenPosition>;
  wildfires: WildfireEvent[];
  wildfirePositions: Record<string, ScreenPosition>;
  thermalVisible: boolean;
  pickPinOnMapMode: boolean;
  wildfirePanelOpen: boolean;
  setWildfirePanelOpen: Dispatch<SetStateAction<boolean>>;
  focusWildfire: (event: WildfireEvent) => void;
}

/** Renders planning-scenario overlays that float above the map canvas. */
export function UrbanMapScenarioOverlays({
  thermalWisps,
  thermalPositions,
  wildfires,
  wildfirePositions,
  thermalVisible,
  pickPinOnMapMode,
  wildfirePanelOpen,
  setWildfirePanelOpen,
  focusWildfire,
}: UrbanMapScenarioOverlaysProps) {
  return (
    <>
      {thermalVisible && thermalWisps.map((tract, index) => {
        const position = thermalPositions[tract.id];
        if (!position) return null;
        return (
          <div key={`thermal-wisp-${tract.id}`} aria-hidden="true" className="pointer-events-none absolute z-20 h-20 w-16 -translate-x-1/2 -translate-y-full" style={{ left: position.x, top: position.y }}>
            <span className="thermal-source-glow" />
            <span className="thermal-vapor thermal-vapor-one" style={{ animationDelay: `${index * -0.32}s` }} />
            <span className="thermal-vapor thermal-vapor-two" style={{ animationDelay: `${index * -0.46 - 0.25}s` }} />
            <span className="thermal-vapor thermal-vapor-three" style={{ animationDelay: `${index * -0.58 - 0.48}s` }} />
          </div>
        );
      })}

      {wildfires.map((event) => {
        const position = wildfirePositions[event.id];
        if (!position) return null;
        return (
          <button key={event.id} type="button" onClick={() => focusWildfire(event)} aria-label={`Focus ${event.name} wildfire scenario`} title={`Focus ${event.name}`} className="absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700" style={{ left: position.x, top: position.y }}>
            <span className="absolute inset-0 animate-ping rounded-full bg-red-400/35" aria-hidden="true" />
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-red-700 text-white shadow-lg shadow-red-950/30">
              <Flame className="h-5 w-5 animate-[wildfire-flame_1.1s_ease-in-out_infinite]" aria-hidden="true" />
            </span>
          </button>
        );
      })}

      {wildfires.length > 0 && !pickPinOnMapMode && (
        <div className="absolute left-3 top-3 z-20 w-[min(320px,calc(100vw-1.5rem))] sm:left-4">
          <button type="button" onClick={() => setWildfirePanelOpen((value) => !value)} aria-expanded={wildfirePanelOpen} className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-red-200 bg-white/95 px-3 py-2.5 text-left shadow-md backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700">
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
              <span className="absolute inset-0 animate-ping rounded-full bg-red-200/60" aria-hidden="true" />
              <Flame className="relative h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-red-700">Wildfire watch</span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-slate-900">{wildfires.length} planning {wildfires.length === 1 ? 'scenario' : 'scenarios'} on this atlas</span>
            </span>
            {wildfirePanelOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />}
          </button>

          {wildfirePanelOpen && (
            <div className="mt-2 max-h-[min(42dvh,360px)] overflow-y-auto rounded-xl border border-red-100 bg-white/95 p-3 shadow-lg backdrop-blur-sm">
              <div className="mb-2 text-[11px] leading-4 text-slate-600">Red rings and flame markers show demonstration planning scenarios—not live emergency dispatch.</div>
              <div className="space-y-2">
                {wildfires.map((event) => (
                  <div key={event.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">{event.name}</div>
                        <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-red-700">{event.status} · {event.containmentPct}% contained</div>
                      </div>
                      <Flame className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-red-100"><div className="h-full rounded-full bg-red-600" style={{ width: `${event.containmentPct}%` }} /></div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span>{event.acres.toLocaleString()} estimated acres</span>
                      <button type="button" onClick={() => focusWildfire(event)} className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-red-700"><LocateFixed className="h-3 w-3" aria-hidden="true" />Focus</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
