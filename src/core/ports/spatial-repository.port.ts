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

export interface SpatialRepositoryPort {
  listCities(): Promise<CityProfile[]>;
  getCityById(cityId: CityId): Promise<CityProfile | null>;
  listTractsByCity(
    cityId: CityId,
    filter?: TractFilterQuery,
  ): Promise<NeighborhoodTract[]>;
  getTractById(tractId: string): Promise<NeighborhoodTract | null>;
  getCityAnalytics(cityId: CityId): Promise<CityAnalyticsSummary>;
  listSensorsByCity(cityId: CityId): Promise<SensorNode[]>;
  createSensor(input: CreateSensorInput): Promise<SensorNode>;
  listReportsByCity(cityId: CityId): Promise<CitizenReport[]>;
  createReport(input: CreateReportInput): Promise<CitizenReport>;
}
