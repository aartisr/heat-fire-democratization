import { computePearsonCorrelation } from '../../core/domain/spatial-equity.ts';
import type { SpatialRepositoryPort } from '../../core/ports/spatial-repository.port.ts';
import type {
  CitizenReport,
  CityAnalyticsSummary,
  CityId,
  CityProfile,
  CreateReportInput,
  CreateSensorInput,
  NeighborhoodTract,
  SensorNode,
  TractFilterQuery,
} from '../../shared/schemas/heat.ts';
import {
  SEED_CITIES,
  SEED_REPORTS,
  SEED_SENSORS,
  SEED_TRACTS,
} from '../data/multi-city-seed.ts';

/**
 * Serverless-safe repository for ephemeral runtimes such as Vercel.
 * Every instance starts with deterministic demo data and keeps writes in
 * memory for the lifetime of the warm function instance.
 */
export class MemorySpatialRepository implements SpatialRepositoryPort {
  private readonly cities = [...SEED_CITIES];
  private readonly tracts = [...SEED_TRACTS];
  private readonly sensors = [...SEED_SENSORS];
  private readonly reports = [...SEED_REPORTS];
  private readonly analyticsCache = new Map<CityId, CityAnalyticsSummary>();

  async listCities(): Promise<CityProfile[]> {
    return [...this.cities].sort((a, b) => a.name.localeCompare(b.name));
  }

  async getCityById(cityId: CityId): Promise<CityProfile | null> {
    return this.cities.find((city) => city.id === cityId) ?? null;
  }

  async listTractsByCity(
    cityId: CityId,
    filter?: TractFilterQuery,
  ): Promise<NeighborhoodTract[]> {
    const search = filter?.search?.trim().toLowerCase();
    return this.tracts
      .filter((tract) => {
        if (tract.cityId !== cityId) return false;
        if (filter?.tier && tract.equityPriorityTier !== filter.tier) {
          return false;
        }
        if (
          search &&
          ![tract.name, tract.district, tract.fipsCode].some((value) =>
            value.toLowerCase().includes(search),
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.heatVulnerabilityIndex - a.heatVulnerabilityIndex);
  }

  async getTractById(tractId: string): Promise<NeighborhoodTract | null> {
    return this.tracts.find((tract) => tract.id === tractId) ?? null;
  }

  async getCityAnalytics(cityId: CityId): Promise<CityAnalyticsSummary> {
    const cached = this.analyticsCache.get(cityId);
    if (cached) return cached;

    const tracts = await this.listTractsByCity(cityId);
    const sensors = await this.listSensorsByCity(cityId);
    const reports = await this.listReportsByCity(cityId);
    const temperatures = tracts.map((tract) => tract.landSurfaceTempC);
    const minSurfaceTempC = temperatures.length > 0 ? Math.min(...temperatures) : 0;
    const maxSurfaceTempC = temperatures.length > 0 ? Math.max(...temperatures) : 0;
    const tempSpan = Math.max(1, maxSurfaceTempC - minSurfaceTempC);
    const thermalHotspots = tracts
      .slice()
      .sort((a, b) => b.landSurfaceTempC - a.landSurfaceTempC)
      .map((tract) => ({
        tractId: tract.id,
        name: tract.name,
        lng: tract.centroid[0],
        lat: tract.centroid[1],
        surfaceTempC: tract.landSurfaceTempC,
        heatVulnerabilityIndex: tract.heatVulnerabilityIndex,
        intensityWeight: Number(
          Math.max(
            0.15,
            ((tract.landSurfaceTempC - minSurfaceTempC) / tempSpan) * 0.72 +
              (tract.heatVulnerabilityIndex / 100) * 0.28,
          ).toFixed(3),
        ),
      }));

    const summary: CityAnalyticsSummary = {
      cityId,
      tractCount: tracts.length,
      totalPopulation: tracts.reduce((sum, tract) => sum + tract.population, 0),
      meanSurfaceTempC: average(temperatures),
      maxSurfaceTempC,
      minSurfaceTempC,
      meanCanopyPct: average(tracts.map((tract) => tract.treeCanopyPct)),
      criticalTractCount: tracts.filter(
        (tract) => tract.equityPriorityTier === 'critical',
      ).length,
      elevatedTractCount: tracts.filter(
        (tract) => tract.equityPriorityTier === 'elevated',
      ).length,
      activeSensorCount: sensors.filter((sensor) => sensor.status === 'active')
        .length,
      citizenReportCount: reports.length,
      incomeTempCorrelation: computePearsonCorrelation(
        tracts.map((tract) => tract.medianIncomeUsd),
        temperatures,
      ),
      thermalHotspots,
    };
    this.analyticsCache.set(cityId, summary);
    return summary;
  }

  async listSensorsByCity(cityId: CityId): Promise<SensorNode[]> {
    return this.sensors
      .filter((sensor) => sensor.cityId === cityId)
      .sort((a, b) => b.lastReadingAt.localeCompare(a.lastReadingAt));
  }

  async createSensor(input: CreateSensorInput): Promise<SensorNode> {
    const sensor: SensorNode = {
      ...input,
      id: `sen-${input.cityId}-${Date.now().toString(36)}`,
      status: 'active',
      lastReadingAt: new Date().toISOString(),
    };
    this.sensors.push(sensor);
    this.analyticsCache.delete(input.cityId);
    return sensor;
  }

  async listReportsByCity(cityId: CityId): Promise<CitizenReport[]> {
    return this.reports
      .filter((report) => report.cityId === cityId)
      .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  }

  async createReport(input: CreateReportInput): Promise<CitizenReport> {
    const report: CitizenReport = {
      ...input,
      id: `rep-${input.cityId}-${Date.now().toString(36)}`,
      reportedAt: new Date().toISOString(),
    };
    this.reports.push(report);
    this.analyticsCache.delete(input.cityId);
    return report;
  }
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}
