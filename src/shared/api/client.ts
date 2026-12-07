import { hc } from 'hono/client';
import type { ClientRequestOptions } from 'hono/client';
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

type RequestSignal = Pick<ClientRequestOptions, 'init'>;

export class ApiClientError extends Error {
  readonly status: number;
  readonly retryable: boolean;

  constructor(message: string, status: number, retryable = false) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.retryable = retryable;
  }
}

function withSignal(signal?: AbortSignal): RequestSignal | undefined {
  return signal
    ? { init: { signal, cache: 'no-store' } }
    : { init: { cache: 'no-store' } };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (res.status === 304) {
    throw new ApiClientError(
      'The API returned a stale cached response.',
      res.status,
      true,
    );
  }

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
    throw new ApiClientError(message, res.status, res.status >= 500);
  }
  return (await res.json()) as T;
}

export async function fetchCities(signal?: AbortSignal): Promise<CityProfile[]> {
  const res = await apiClient.api.cities.$get(undefined, withSignal(signal));
  const data = await parseJsonOrThrow<{ cities: CityProfile[] }>(res);
  if (!Array.isArray(data.cities) || data.cities.length === 0) {
    throw new ApiClientError(
      'The API returned no supported cities.',
      502,
      true,
    );
  }
  return data.cities;
}

export async function fetchCityCartography(
  cityId: CityId,
  signal?: AbortSignal,
): Promise<CivicCartographyFeature[]> {
  const res = await apiClient.api.cities[':cityId'].cartography.$get({
    param: { cityId },
  }, withSignal(signal));
  const data = await parseJsonOrThrow<{ features: CivicCartographyFeature[] }>(
    res,
  );
  return data.features;
}

export async function fetchCityTracts(
  cityId: CityId,
  filter?: TractFilterQuery,
  signal?: AbortSignal,
): Promise<NeighborhoodTract[]> {
  const res = await apiClient.api.cities[':cityId'].tracts.$get({
    param: { cityId },
    query: {
      tier: filter?.tier,
      search: filter?.search,
    },
  }, withSignal(signal));
  const data = await parseJsonOrThrow<{ tracts: NeighborhoodTract[] }>(res);
  return data.tracts;
}

export async function fetchCityAnalytics(
  cityId: CityId,
  signal?: AbortSignal,
): Promise<CityAnalyticsSummary> {
  const res = await apiClient.api.cities[':cityId'].analytics.$get({
    param: { cityId },
  }, withSignal(signal));
  const data = await parseJsonOrThrow<{ summary: CityAnalyticsSummary }>(res);
  return data.summary;
}

export async function fetchCitySensors(
  cityId: CityId,
  signal?: AbortSignal,
): Promise<SensorNode[]> {
  const res = await apiClient.api.cities[':cityId'].sensors.$get({
    param: { cityId },
  }, withSignal(signal));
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
  signal?: AbortSignal,
): Promise<CitizenReport[]> {
  const res = await apiClient.api.cities[':cityId'].reports.$get({
    param: { cityId },
  }, withSignal(signal));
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
  signal?: AbortSignal,
): Promise<PluginDescriptor[]> {
  const res = await apiClient.api.cities[':cityId'].plugins.$get({
    param: { cityId },
  }, withSignal(signal));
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
