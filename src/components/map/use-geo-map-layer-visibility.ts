import { useEffect } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { GeoLayerControls } from './LayerLegend.tsx';
import { getGeoMapLayerPlan } from './geo-map-layer-plan.ts';

export function useGeoMapLayerVisibility({ map, mapReady, interactive, controls }: { map: MapLibreMap | null; mapReady: boolean; interactive: boolean; controls: GeoLayerControls }) {
  useEffect(() => {
    if (!map || !mapReady) return;
    const plan = getGeoMapLayerPlan(controls, interactive);
    if (map.getLayer('api-tracts-fill')) { map.setLayoutProperty('api-tracts-fill', 'visibility', plan.heat.visible ? 'visible' : 'none'); map.setPaintProperty('api-tracts-fill', 'fill-opacity', plan.heat.opacity); }
    if (map.getLayer('api-tracts-outline')) { map.setLayoutProperty('api-tracts-outline', 'visibility', plan.heat.visible ? 'visible' : 'none'); map.setPaintProperty('api-tracts-outline', 'line-opacity', Math.min(1, plan.heat.opacity + 0.15)); }
    if (map.getLayer('api-canopy-circle')) { map.setLayoutProperty('api-canopy-circle', 'visibility', plan.canopy.visible ? 'visible' : 'none'); map.setPaintProperty('api-canopy-circle', 'circle-opacity', plan.canopy.opacity); map.setPaintProperty('api-canopy-circle', 'circle-stroke-opacity', plan.canopy.opacity); }
    if (map.getLayer('civic-parks-fill')) { map.setLayoutProperty('civic-parks-fill', 'visibility', plan.canopy.civicVisible ? 'visible' : 'none'); map.setPaintProperty('civic-parks-fill', 'fill-opacity', plan.canopy.opacity); }
    if (map.getLayer('api-sensors-circle')) { map.setLayoutProperty('api-sensors-circle', 'visibility', plan.sensors.visible ? 'visible' : 'none'); map.setPaintProperty('api-sensors-circle', 'circle-opacity', plan.sensors.opacity); map.setPaintProperty('api-sensors-circle', 'circle-stroke-opacity', plan.sensors.opacity); }
    if (map.getLayer('api-reports-circle')) map.setLayoutProperty('api-reports-circle', 'visibility', plan.reportsVisible ? 'visible' : 'none');
  }, [map, mapReady, interactive, controls]);
}
