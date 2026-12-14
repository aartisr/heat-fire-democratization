import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createCitizenReport,
  createSensorNode,
  fetchCities,
  fetchCityAnalytics,
  fetchCityCartography,
  fetchCityPlugins,
  fetchCityReports,
  fetchCitySensors,
  fetchCityTracts,
  fetchMultihazardPreview,
  fetchMultihazardSourceStatuses,
  fetchMultihazardReadiness,
  fetchCityAlerts,
  runMultihazardPreview,
  runCoolingSimulation,
} from '../../../shared/api/client.ts';
import type {
  CityId,
  CreateReportInput,
  CreateSensorInput,
  SimulationInput,
  TractFilterQuery,
} from '../../../shared/schemas/heat.ts';
import type { MultihazardScenarioInput } from '../../../shared/schemas/multihazard.ts';
import { cityQueryKeys } from './query-keys.ts';

export function useCitiesQuery() {
  return useQuery({
    queryKey: cityQueryKeys.all,
    queryFn: ({ signal }) => fetchCities(signal),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCartographyQuery(cityId: CityId) {
  return useQuery({
    queryKey: cityQueryKeys.cartography(cityId),
    queryFn: ({ signal }) => fetchCityCartography(cityId, signal),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60 * 1000,
  });
}

export function useTractsQuery(cityId: CityId, filter?: TractFilterQuery) {
  return useQuery({
    queryKey: cityQueryKeys.tracts(cityId, filter),
    queryFn: ({ signal }) => fetchCityTracts(cityId, filter, signal),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useAnalyticsQuery(cityId: CityId) {
  return useQuery({
    queryKey: cityQueryKeys.analytics(cityId),
    queryFn: ({ signal }) => fetchCityAnalytics(cityId, signal),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}

export function useSensorsQuery(cityId: CityId) {
  return useQuery({
    queryKey: cityQueryKeys.sensors(cityId),
    queryFn: ({ signal }) => fetchCitySensors(cityId, signal),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}

export function useReportsQuery(cityId: CityId) {
  return useQuery({
    queryKey: cityQueryKeys.reports(cityId),
    queryFn: ({ signal }) => fetchCityReports(cityId, signal),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}

export function usePluginsQuery(cityId: CityId) {
  return useQuery({
    queryKey: cityQueryKeys.plugins(cityId),
    queryFn: ({ signal }) => fetchCityPlugins(cityId, signal),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useCreateReportMutation(cityId: CityId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReportInput) => createCitizenReport(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.reports(cityId) });
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.analytics(cityId) });
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.plugins(cityId) });
    },
  });
}

export function useCreateSensorMutation(cityId: CityId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSensorInput) => createSensorNode(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.sensors(cityId) });
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.analytics(cityId) });
      void queryClient.invalidateQueries({ queryKey: cityQueryKeys.plugins(cityId) });
    },
  });
}

export function useSimulationMutation() {
  return useMutation({
    mutationFn: (input: SimulationInput) => runCoolingSimulation(input),
  });
}

export function useMultihazardPreviewQuery(cityId: CityId) {
  const input: MultihazardScenarioInput = {
    cityId,
    smokePenalty: 1,
    windPenalty: 0.7,
    firePenalty: 1.5,
    trafficMultiplier: 1,
    closureRate: 0.12,
    shelterCapacityMultiplier: 1,
    seed: 42,
  };
  return useQuery({
    queryKey: cityQueryKeys.multihazardPreview(cityId),
    queryFn: () => fetchMultihazardPreview(input),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useMultihazardScenarioQuery(input: MultihazardScenarioInput) {
  return useQuery({
    queryKey: ['multihazard-scenario', input] as const,
    queryFn: () => runMultihazardPreview(input),
    staleTime: 30 * 1000,
  });
}

export function useMultihazardSourceStatusesQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['multihazard-sources', cityId] as const,
    queryFn: () => fetchMultihazardSourceStatuses(cityId),
    staleTime: 60 * 1000,
  });
}

export function useMultihazardReadinessQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['multihazard-readiness', cityId] as const,
    queryFn: () => fetchMultihazardReadiness(cityId),
    staleTime: 60 * 1000,
  });
}

export function useCityAlertsQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['alerts', cityId] as const,
    queryFn: () => fetchCityAlerts(cityId),
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    staleTime: 45 * 1000,
  });
}
