import { Expand, LocateFixed, Minimize } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { InteractiveMapLegend } from '../../features/layer-control/InteractiveMapLegend.tsx';
import type { CitizenReport, CityProfile, NeighborhoodTract, SensorNode, WildfireEvent } from '../../shared/schemas/heat.ts';

interface UrbanMapControlsOverlayProps {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  wildfires: WildfireEvent[];
  showInteractiveLegend: boolean;
  pickPinOnMapMode: boolean;
  isFullscreen: boolean;
  setIsFullscreen: Dispatch<SetStateAction<boolean>>;
  setPickPinOnMapMode: (enabled: boolean) => void;
  fitCityToBounds: () => void;
}

/** Owns map navigation controls, focus mode, legend placement, and pin prompt UI. */
export function UrbanMapControlsOverlay({ city, tracts, sensors, reports, wildfires, showInteractiveLegend, pickPinOnMapMode, isFullscreen, setIsFullscreen, setPickPinOnMapMode, fitCityToBounds }: UrbanMapControlsOverlayProps) {
  return (
    <>
      <button type="button" onClick={fitCityToBounds} aria-label={`Fit ${city.name} boundary in map`} title={`Fit ${city.name} boundary`} className="absolute right-14 top-3 z-30 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-sm transition-colors hover:bg-white hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
        <LocateFixed className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => setIsFullscreen((value) => !value)} aria-pressed={isFullscreen} aria-label={isFullscreen ? 'Exit map focus mode' : 'Open map focus mode'} title={isFullscreen ? 'Exit map focus mode (Esc)' : 'Open map focus mode'} className="absolute right-3 top-3 z-30 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-sm transition-colors hover:bg-white hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
        {isFullscreen ? <Minimize className="h-4 w-4" aria-hidden="true" /> : <Expand className="h-4 w-4" aria-hidden="true" />}
      </button>

      {showInteractiveLegend && !pickPinOnMapMode && <div className="absolute bottom-[calc(8rem+env(safe-area-inset-bottom))] left-3 z-10 max-h-[calc(100%-10rem)] overflow-y-auto rounded-lg sm:bottom-4 sm:left-4 sm:max-h-[calc(100%-2rem)]"><InteractiveMapLegend city={city} tracts={tracts} sensors={sensors} reports={reports} wildfires={wildfires} /></div>}

      {pickPinOnMapMode && <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-blue-200 bg-white px-4 py-2.5 shadow-md"><span className="text-xs font-medium text-slate-800">Click anywhere on the map to set telemetry coordinates</span><button type="button" onClick={() => setPickPinOnMapMode(false)} className="cursor-pointer whitespace-nowrap shrink-0 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Cancel</button></div>}
    </>
  );
}
