export type MapCoordinate = [longitude: number, latitude: number];

export interface MapViewportState {
  center: MapCoordinate;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface MapFocusPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapFocusOptions {
  padding: MapFocusPadding;
  maxZoom?: number;
  duration?: number;
  essential?: boolean;
}

export type MapBounds = [MapCoordinate, MapCoordinate];

export interface MapFitRequest extends MapFocusOptions {
  bounds: MapBounds;
}

export function buildMapFitRequest(args: {
  bounds: MapBounds;
  padding: MapFocusPadding;
  maxZoom?: number;
  duration?: number;
  essential?: boolean;
}): MapFitRequest {
  return {
    bounds: args.bounds,
    padding: args.padding,
    maxZoom: args.maxZoom,
    duration: args.duration,
    essential: args.essential ?? true,
  };
}

export interface MapLayerControlState {
  visible: boolean;
  opacity: number;
}

export type MapLayerVisibility = Readonly<Record<string, boolean>>;

export interface MapPopupAnchor {
  x: number;
  y: number;
}

export function getMapPopupPosition(
  anchor: MapPopupAnchor,
  maxLeft: number,
  offset = 14,
): MapPopupAnchor {
  return {
    x: Math.min(anchor.x + offset, maxLeft),
    y: Math.max(12, anchor.y - 12),
  };
}

export const MAP_SOURCE_IDS = {
  civicGrid: 'civic-grid',
  civicWater: 'civic-water',
  civicParks: 'civic-parks',
  civicCorridors: 'civic-corridors',
  cityBoundary: 'city-boundary',
  censusTracts: 'census-tracts',
  landsatThermal: 'landsat-thermal',
  ecostressThermal: 'ecostress-thermal',
  thermalComparison: 'thermal-comparison',
  fallbackTracts: 'fallback-tracts',
  fallbackSensors: 'fallback-sensors',
  fallbackReports: 'fallback-reports',
} as const;

export type MapSourceId = (typeof MAP_SOURCE_IDS)[keyof typeof MAP_SOURCE_IDS];

export function isMapLayerVisible(
  visibility: MapLayerVisibility,
  layerId: string,
  fallback = true,
): boolean {
  return visibility[layerId] ?? fallback;
}

export function buildMapViewportState(args: {
  center: MapCoordinate;
  zoom: number;
  pitch?: number;
  bearing?: number;
}): MapViewportState {
  return {
    center: args.center,
    zoom: args.zoom,
    pitch: args.pitch ?? 0,
    bearing: args.bearing ?? 0,
  };
}
