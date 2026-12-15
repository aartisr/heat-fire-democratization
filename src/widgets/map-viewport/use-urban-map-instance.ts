import { MapboxOverlay } from '@deck.gl/mapbox';
import { AttributionControl, Map as MapLibreMap, type IControl } from 'maplibre-gl';
import { useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { CityProfile, CivicCartographyFeature, CitizenReport, NeighborhoodTract, SensorNode } from '../../shared/schemas/heat.ts';
import type { FeatureCollection, Geometry } from 'geojson';
import { MapOrientationControl } from '../../components/map/MapControl.tsx';
import { attachUrbanMapLifecycle } from './urban-map-lifecycle.ts';
import { createUrbanMapStyle } from './urban-map-style.ts';

interface UseUrbanMapInstanceOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  mapRef: RefObject<MapLibreMap | null>;
  overlayRef: RefObject<MapboxOverlay | null>;
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  cartography: CivicCartographyFeature[];
  projectedTempByTractId?: Map<string, number>;
  authoritativeBoundary?: Geometry;
  officialTracts: FeatureCollection;
  landsatThermal: FeatureCollection;
  ecostressThermal: FeatureCollection;
  thermalComparison: FeatureCollection;
  mapExtrusion3D: boolean;
  setMapReady: Dispatch<SetStateAction<boolean>>;
  setUseNativeFallback: Dispatch<SetStateAction<boolean>>;
}

/** Creates one city-scoped MapLibre/deck.gl instance and owns its controls. */
export function useUrbanMapInstance({ containerRef, mapRef, overlayRef, city, tracts, sensors, reports, cartography, projectedTempByTractId, authoritativeBoundary, officialTracts, landsatThermal, ecostressThermal, thermalComparison, mapExtrusion3D, setMapReady, setUseNativeFallback }: UseUrbanMapInstanceOptions) {
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: createUrbanMapStyle({ city, tracts, sensors, reports, cartography, projectedTempByTractId, authoritativeBoundary, officialTracts, landsatThermal, ecostressThermal, thermalComparison, mapExtrusion3D }),
      center: city.center,
      zoom: city.zoom,
      pitch: mapExtrusion3D ? city.pitch : 0,
      bearing: mapExtrusion3D ? city.bearing : 0,
      attributionControl: false,
    });
    map.addControl(new MapOrientationControl({ defaultPitch: city.pitch }) as unknown as IControl, 'top-right');
    map.addControl(new AttributionControl({ compact: true, customAttribution: 'U.S. Census Bureau TIGERweb Incorporated Places (2026) · Landsat 8/9 Collection 2 · NASA ECOSTRESS · ACS' }), 'bottom-right');
    const overlay = new MapboxOverlay({ interleaved: false, layers: [], onError: () => setUseNativeFallback(true) });
    mapRef.current = map;
    const cleanup = attachUrbanMapLifecycle({ map, container: containerRef.current, overlay, overlayRef, setMapReady, setUseNativeFallback });
    return () => {
      cleanup();
      mapRef.current = null;
    };
    // Map initialization is intentionally one-shot; reactive data is synchronized by dedicated hooks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
