import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  runCoolingSimulation,
} from '../../../shared/api/client.ts';
import type {
  CityId,
  CreateReportInput,
  CreateSensorInput,
  SimulationInput,
  TractFilterQuery,
} from '../../../shared/schemas/heat.ts';

export function useCitiesQuery() {
  return useQuery({
    queryKey: ['cities'],
    queryFn: fetchCities,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCartographyQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['cartography', cityId],
    queryFn: () => fetchCityCartography(cityId),
    staleTime: 10 * 60 * 1000,
  });
}

export function useTractsQuery(cityId: CityId, filter?: TractFilterQuery) {
  return useQuery({
    queryKey: ['tracts', cityId, filter?.tier ?? 'all', filter?.search ?? ''],
    queryFn: () => fetchCityTracts(cityId, filter),
    staleTime: 60 * 1000,
  });
}

export function useAnalyticsQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['analytics', cityId],
    queryFn: () => fetchCityAnalytics(cityId),
    staleTime: 30 * 1000,
  });
}

export function useSensorsQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['sensors', cityId],
    queryFn: () => fetchCitySensors(cityId),
    staleTime: 30 * 1000,
  });
}

export function useReportsQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['reports', cityId],
    queryFn: () => fetchCityReports(cityId),
    staleTime: 30 * 1000,
  });
}

export function usePluginsQuery(cityId: CityId) {
  return useQuery({
    queryKey: ['plugins', cityId],
    queryFn: () => fetchCityPlugins(cityId),
    staleTime: 60 * 1000,
  });
}

export function useCreateReportMutation(cityId: CityId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReportInput) => createCitizenReport(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reports', cityId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', cityId] });
      void queryClient.invalidateQueries({ queryKey: ['plugins', cityId] });
    },
  });
}

export function useCreateSensorMutation(cityId: CityId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSensorInput) => createSensorNode(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sensors', cityId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', cityId] });
      void queryClient.invalidateQueries({ queryKey: ['plugins', cityId] });
    },
  });
}

export function useSimulationMutation() {
  return useMutation({
    mutationFn: (input: SimulationInput) => runCoolingSimulation(input),
  });
}
