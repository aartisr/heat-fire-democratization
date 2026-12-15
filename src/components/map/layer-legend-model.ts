import type { MapLayerControlState } from '../../shared/map/map-contracts.ts';

export type GeoLayerId = 'heatIsland' | 'treeCanopy' | 'sensors';

export type LayerControlState = MapLayerControlState;

export type GeoLayerControls = Record<GeoLayerId, LayerControlState>;

export const DEFAULT_GEO_LAYER_CONTROLS: GeoLayerControls = {
  heatIsland: { visible: true, opacity: 0.72 },
  treeCanopy: { visible: true, opacity: 0.8 },
  sensors: { visible: true, opacity: 0.92 },
};

const GEO_LAYER_IDS: readonly GeoLayerId[] = [
  'heatIsland',
  'treeCanopy',
  'sensors',
];

export function updateGeoLayerControls(
  controls: GeoLayerControls,
  layerId: GeoLayerId,
  patch: Partial<LayerControlState>,
): GeoLayerControls {
  return {
    ...controls,
    [layerId]: {
      ...controls[layerId],
      ...patch,
    },
  };
}

export function countVisibleGeoLayers(controls: GeoLayerControls): number {
  return GEO_LAYER_IDS.filter((layerId) => controls[layerId].visible).length;
}

export function hasModifiedGeoLayerControls(
  controls: GeoLayerControls,
  defaults: GeoLayerControls = DEFAULT_GEO_LAYER_CONTROLS,
): boolean {
  return GEO_LAYER_IDS.some(
    (layerId) =>
      controls[layerId].visible !== defaults[layerId].visible ||
      Math.abs(controls[layerId].opacity - defaults[layerId].opacity) > 0.01,
  );
}
