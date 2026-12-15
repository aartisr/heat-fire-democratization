import type { SimulationParamsState } from '../../entities/city/model/use-atlas-store.ts';
import type {
  CityProfile,
  NeighborhoodTract,
  SimulationResult,
} from '../../shared/schemas/heat.ts';

export interface CoolingPreset {
  id: string;
  label: string;
  params: Omit<SimulationParamsState, 'tractId'>;
}

export const COOLING_PRESETS: readonly CoolingPreset[] = [
  {
    id: 'canopy-equity',
    label: 'Canopy Surge',
    params: {
      canopyIncreasePct: 22,
      coolRoofAdoptionPct: 25,
      reflectivePavementPct: 15,
      newCoolingCenters: 4,
    },
  },
  {
    id: 'cool-corridors',
    label: 'Cool Corridors',
    params: {
      canopyIncreasePct: 10,
      coolRoofAdoptionPct: 65,
      reflectivePavementPct: 48,
      newCoolingCenters: 3,
    },
  },
  {
    id: 'balanced',
    label: 'Balanced Civic',
    params: {
      canopyIncreasePct: 14,
      coolRoofAdoptionPct: 40,
      reflectivePavementPct: 28,
      newCoolingCenters: 3,
    },
  },
];

export function buildCoolingScopeOptions(
  city: CityProfile,
  tracts: NeighborhoodTract[],
): Array<{ value: string; label: string }> {
  return [
    { value: '__all__', label: `All ${city.name} Tracts (${tracts.length})` },
    ...tracts.map((tract) => ({
      value: tract.id,
      label: `${tract.name} (HVI ${tract.heatVulnerabilityIndex})`,
    })),
  ];
}

export function selectActiveCoolingResult(
  serverResult: SimulationResult | undefined,
  cityId: CityProfile['id'],
  instantResult: SimulationResult,
): SimulationResult {
  return serverResult?.cityId === cityId ? serverResult : instantResult;
}
