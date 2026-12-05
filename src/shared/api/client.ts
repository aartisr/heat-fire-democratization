import { hc } from 'hono/client';
import type { AppType } from '../../server/app.ts';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityAnalyticsSummary,
  CityId,
  CityProfile,
  CreateReportInput,
  CreateSensorInput,
  NeighborhoodTract,
  PluginDescriptor,
  SensorNode,
  SimulationInput,
  SimulationResult,
  TractFilterQuery,
} from '../schemas/heat.ts';

export const apiClient = hc<AppType>('/');

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) {
        message = errBody.error;
      }
    } catch {
      // Keep default status message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchCities(): Promise<CityProfile[]> {
  const res = await apiClient.api.cities.$get();
  const data = await parseJsonOrThrow<{ cities: CityProfile[] }>(res);
  return data.cities;
}

export async function fetchCityCartography(
  cityId: CityId,
): Promise<CivicCartographyFeature[]> {
  const res = await apiClient.api.cities[':cityId'].cartography.$get({
    param: { cityId },
  });
  const data = await parseJsonOrThrow<{ features: CivicCartographyFeature[] }>(
    res,
  );
  return data.features;
}

export async function fetchCityTracts(
  cityId: CityId,
  filter?: TractFilterQuery,
): Promise<NeighborhoodTract[]> {
  const res = await apiClient.api.cities[':cityId'].tracts.$get({
    param: { cityId },
    query: {
      tier: filter?.tier,
      search: filter?.search,
    },
  });
  const data = await parseJsonOrThrow<{ tracts: NeighborhoodTract[] }>(res);
  return data.tracts;
}

export async function fetchCityAnalytics(
  cityId: CityId,
): Promise<CityAnalyticsSummary> {
  const res = await apiClient.api.cities[':cityId'].analytics.$get({
    param: { cityId },
  });
  const data = await parseJsonOrThrow<{ summary: CityAnalyticsSummary }>(res);
  return data.summary;
}

export async function fetchCitySensors(cityId: CityId): Promise<SensorNode[]> {
  const res = await apiClient.api.cities[':cityId'].sensors.$get({
    param: { cityId },
  });
  const data = await parseJsonOrThrow<{ sensors: SensorNode[] }>(res);
  return data.sensors;
}

export async function createSensorNode(
  input: CreateSensorInput,
): Promise<SensorNode> {
  const res = await apiClient.api.sensors.$post({ json: input });
  const data = await parseJsonOrThrow<{ sensor: SensorNode }>(res);
  return data.sensor;
}

export async function fetchCityReports(
  cityId: CityId,
): Promise<CitizenReport[]> {
  const res = await apiClient.api.cities[':cityId'].reports.$get({
    param: { cityId },
  });
  const data = await parseJsonOrThrow<{ reports: CitizenReport[] }>(res);
  return data.reports;
}

export async function createCitizenReport(
  input: CreateReportInput,
): Promise<CitizenReport> {
  const res = await apiClient.api.reports.$post({ json: input });
  const data = await parseJsonOrThrow<{ report: CitizenReport }>(res);
  return data.report;
}

export async function fetchCityPlugins(
  cityId: CityId,
): Promise<PluginDescriptor[]> {
  const res = await apiClient.api.cities[':cityId'].plugins.$get({
    param: { cityId },
  });
  const data = await parseJsonOrThrow<{ plugins: PluginDescriptor[] }>(res);
  return data.plugins;
}

export async function runCoolingSimulation(
  input: SimulationInput,
): Promise<SimulationResult> {
  const res = await apiClient.api.simulate.$post({ json: input });
  const data = await parseJsonOrThrow<{ result: SimulationResult }>(res);
  return data.result;
}
