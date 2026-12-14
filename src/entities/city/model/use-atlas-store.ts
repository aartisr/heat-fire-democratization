import { create } from 'zustand';
import type { TemperatureUnit } from '../../../shared/lib/format.ts';
import type { CityId } from '../../../shared/schemas/heat.ts';

export interface SimulationParamsState {
  tractId: string | null;
  canopyIncreasePct: number;
  coolRoofAdoptionPct: number;
  reflectivePavementPct: number;
  newCoolingCenters: number;
}

interface AtlasStoreState {
  activeCityId: CityId;
  selectedTractId: string | null;
  hoveredTractId: string | null;
  visibleLayerIds: Record<string, boolean>;
  layerOpacity: number;
  minHviFilter: number;
  sensorTypeFilter: 'all' | 'community_iot' | 'municipal_station';
  temperatureUnit: TemperatureUnit;
  mapExtrusion3D: boolean;
  reportDialogOpen: boolean;
  reportDialogTab: 'report' | 'sensor';
  pickPinOnMapMode: boolean;
  draftPinCoords: [number, number] | null;
  simulationParams: SimulationParamsState;
  toastMessage: string | null;

  setActiveCity: (cityId: CityId) => void;
  selectTract: (tractId: string | null) => void;
  setHoveredTract: (tractId: string | null) => void;
  toggleLayer: (layerId: string, enabled?: boolean) => void;
  setLayerOpacity: (opacity: number) => void;
  setMinHviFilter: (minHvi: number) => void;
  setSensorTypeFilter: (
    filter: 'all' | 'community_iot' | 'municipal_station',
  ) => void;
  resetLegendFilters: () => void;
  setTemperatureUnit: (unit: TemperatureUnit) => void;
  setMapExtrusion3D: (enabled: boolean) => void;
  openReportDialog: (tab?: 'report' | 'sensor') => void;
  closeReportDialog: () => void;
  setReportDialogTab: (tab: 'report' | 'sensor') => void;
  setPickPinOnMapMode: (enabled: boolean) => void;
  setDraftPinCoords: (coords: [number, number] | null) => void;
  updateSimulationParams: (patch: Partial<SimulationParamsState>) => void;
  resetSimulationParams: () => void;
  showToast: (message: string) => void;
  clearToast: () => void;
}

const DEFAULT_SIMULATION_PARAMS: SimulationParamsState = {
  tractId: null,
  canopyIncreasePct: 12,
  coolRoofAdoptionPct: 35,
  reflectivePavementPct: 25,
  newCoolingCenters: 2,
};

export const useAtlasStore = create<AtlasStoreState>((set) => ({
  activeCityId: (() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const city = params.get('city');
      if (city === 'phoenix' || city === 'nyc' || city === 'la') {
        return city;
      }
    }
    return 'phoenix';
  })(),
  selectedTractId: null,
  hoveredTractId: null,
  visibleLayerIds: {
    'city-boundary': true,
    'census-tracts': true,
    'landsat-thermal': true,
    'ecostress-thermal': true,
    'thermal-comparison': true,
    'thermal-polygons': true,
    'heat-density': false,
    'canopy-columns': true,
    'sensor-grid': true,
    'citizen-reports': true,
    'wildfire-events': true,
  },
  layerOpacity: 0.78,
  minHviFilter: 0,
  sensorTypeFilter: 'all',
  temperatureUnit: 'C',
  mapExtrusion3D: true,
  reportDialogOpen: false,
  reportDialogTab: 'report',
  pickPinOnMapMode: false,
  draftPinCoords: null,
  simulationParams: DEFAULT_SIMULATION_PARAMS,
  toastMessage: null,

  setActiveCity: (cityId) =>
    set({
      activeCityId: cityId,
      selectedTractId: null,
      hoveredTractId: null,
      draftPinCoords: null,
      pickPinOnMapMode: false,
      simulationParams: {
        ...DEFAULT_SIMULATION_PARAMS,
        tractId: null,
      },
    }),

  selectTract: (tractId) => set({ selectedTractId: tractId }),

  setHoveredTract: (tractId) => set({ hoveredTractId: tractId }),

  toggleLayer: (layerId, enabled) =>
    set((state) => ({
      visibleLayerIds: {
        ...state.visibleLayerIds,
        [layerId]:
          enabled !== undefined ? enabled : !state.visibleLayerIds[layerId],
      },
    })),

  setLayerOpacity: (layerOpacity) => set({ layerOpacity }),

  setMinHviFilter: (minHviFilter) => set({ minHviFilter }),

  setSensorTypeFilter: (sensorTypeFilter) => set({ sensorTypeFilter }),

  resetLegendFilters: () =>
    set({
      layerOpacity: 0.78,
      minHviFilter: 0,
      sensorTypeFilter: 'all',
    }),

  setTemperatureUnit: (temperatureUnit) => set({ temperatureUnit }),

  setMapExtrusion3D: (mapExtrusion3D) => set({ mapExtrusion3D }),

  openReportDialog: (tab = 'report') =>
    set({
      reportDialogOpen: true,
      reportDialogTab: tab,
      pickPinOnMapMode: false,
    }),

  closeReportDialog: () =>
    set({ reportDialogOpen: false, pickPinOnMapMode: false }),

  setReportDialogTab: (reportDialogTab) => set({ reportDialogTab }),

  setPickPinOnMapMode: (pickPinOnMapMode) =>
    set({
      pickPinOnMapMode,
      reportDialogOpen: pickPinOnMapMode ? false : true,
    }),

  setDraftPinCoords: (draftPinCoords) => set({ draftPinCoords }),

  updateSimulationParams: (patch) =>
    set((state) => ({
      simulationParams: {
        ...state.simulationParams,
        ...patch,
      },
    })),

  resetSimulationParams: () =>
    set({ simulationParams: DEFAULT_SIMULATION_PARAMS }),

  showToast: (toastMessage) => set({ toastMessage }),

  clearToast: () => set({ toastMessage: null }),
}));
