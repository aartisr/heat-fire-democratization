import type { Layer } from '@deck.gl/core';
import type {
  CitizenReport,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
  WildfireEvent,
} from '../../shared/schemas/heat.ts';

export type MapHoverPayload =
  | { kind: 'tract'; data: NeighborhoodTract; x: number; y: number }
  | { kind: 'sensor'; data: SensorNode; x: number; y: number }
  | { kind: 'report'; data: CitizenReport; x: number; y: number }
  | { kind: 'wildfire'; data: WildfireEvent; x: number; y: number };

export interface MapLayerContext {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  wildfires: WildfireEvent[];
  selectedTractId: string | null;
  hoveredTractId: string | null;
  extrude3D: boolean;
  layerOpacity?: number;
  minHviFilter?: number;
  sensorTypeFilter?: 'all' | 'community_iot' | 'municipal_station';
  projectedTempByTractId?: Map<string, number>;
  onSelectTract: (tractId: string) => void;
  onHoverChange: (payload: MapHoverPayload | null) => void;
}

export interface MapLayerPlugin {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly defaultVisible: boolean;
  readonly legendSummary: string;
  createLayer(context: MapLayerContext): Layer | Layer[] | null;
}

export function getThermalColorRgba(
  tempC: number,
  baselineMeanC: number,
  isSelected: boolean,
  isHovered: boolean,
  opacityScale: number,
  dimmed: boolean,
): [number, number, number, number] {
  const delta = tempC - baselineMeanC;
  const baseAlpha = isSelected ? 235 : isHovered ? 215 : 195;
  const alpha = dimmed ? Math.round(35 * opacityScale) : Math.round(baseAlpha * opacityScale);
  if (delta <= -2.0) return [13, 148, 136, alpha];
  if (delta <= 0.5) return [56, 189, 248, alpha];
  if (delta <= 2.5) return [245, 158, 11, alpha];
  if (delta <= 4.3) return [234, 88, 12, alpha];
  return [220, 38, 38, alpha];
}

export function getTractElevationMeters(
  tract: NeighborhoodTract,
  extrude3D: boolean,
  selectedTractId: string | null,
  minHviFilter: number,
): number {
  if (!extrude3D) return 0;
  const dimmed = tract.heatVulnerabilityIndex < minHviFilter;
  const baseElev = dimmed ? 15 : Math.max(40, tract.heatVulnerabilityIndex * 9);
  return tract.id === selectedTractId ? baseElev + 240 : baseElev;
}
