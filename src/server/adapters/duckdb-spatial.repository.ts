import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api';
import fs from 'node:fs';
import path from 'node:path';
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
import { createSpatialSchema, seedSpatialDatabaseIfEmpty } from './duckdb-spatial-bootstrap.ts';

type DuckRow = Record<string, unknown>;

export class DuckDBSpatialRepository implements SpatialRepositoryPort {
  private connPromise: Promise<DuckDBConnection> | null = null;

  private async getConnection(): Promise<DuckDBConnection> {
    if (!this.connPromise) {
      this.connPromise = this.initialize();
    }
    return this.connPromise;
  }

  private async initialize(): Promise<DuckDBConnection> {
    let dbPath = ':memory:';
    try {
      const dataDir = path.resolve(process.cwd(), '.data');
      fs.mkdirSync(dataDir, { recursive: true });
      dbPath = path.join(dataDir, 'urban_heat.duckdb');
    } catch {
      dbPath = ':memory:';
    }

    let instance: DuckDBInstance;
    try {
      instance = await DuckDBInstance.create(dbPath);
    } catch {
      instance = await DuckDBInstance.create(':memory:');
    }

    const conn = await instance.connect();
    await createSpatialSchema(conn);
    await seedSpatialDatabaseIfEmpty(conn);
    return conn;
  }

  private mapCityRow(row: DuckRow): CityProfile {
    return {
      id: String(row.id) as CityId,
      name: String(row.name),
      state: String(row.state),
      regionLabel: String(row.region_label),
      center: JSON.parse(String(row.center_json)) as [number, number],
      zoom: Number(row.zoom),
      pitch: Number(row.pitch),
      bearing: Number(row.bearing),
      baselineMeanTempC: Number(row.baseline_mean_temp_c),
      targetCanopyPct: Number(row.target_canopy_pct),
      equityPriorityThreshold: Number(row.equity_priority_threshold),
    };
  }

  private mapTractRow(row: DuckRow): NeighborhoodTract {
    return {
      id: String(row.id),
      cityId: String(row.city_id) as CityId,
      name: String(row.name),
      district: String(row.district),
      fipsCode: String(row.fips_code),
      centroid: JSON.parse(String(row.centroid_json)) as [number, number],
      polygon: JSON.parse(String(row.polygon_json)) as [number, number][][],
      landSurfaceTempC: Number(row.land_surface_temp_c),
      ambientDeltaC: Number(row.ambient_delta_c),
      treeCanopyPct: Number(row.tree_canopy_pct),
      imperviousSurfacePct: Number(row.impervious_surface_pct),
      coolRoofPct: Number(row.cool_roof_pct),
      medianIncomeUsd: Number(row.median_income_usd),
      population: Number(row.population),
      elderlyPct: Number(row.elderly_pct),
      asthmaRatePer1k: Number(row.asthma_rate_per_1k),
      coolingCenterCount: Number(row.cooling_center_count),
      heatVulnerabilityIndex: Number(row.heat_vulnerability_index),
      equityPriorityTier: String(
        row.equity_priority_tier,
      ) as NeighborhoodTract['equityPriorityTier'],
    };
  }

  private mapSensorRow(row: DuckRow): SensorNode {
    return {
      id: String(row.id),
      cityId: String(row.city_id) as CityId,
      tractId: String(row.tract_id),
      label: String(row.label),
      sensorType: String(row.sensor_type) as SensorNode['sensorType'],
      lat: Number(row.lat),
      lng: Number(row.lng),
      currentTempC: Number(row.current_temp_c),
      humidityPct: Number(row.humidity_pct),
      status: String(row.status) as SensorNode['status'],
      installedBy: String(row.installed_by),
      lastReadingAt: String(row.last_reading_at),
    };
  }

  private mapReportRow(row: DuckRow): CitizenReport {
    return {
      id: String(row.id),
      cityId: String(row.city_id) as CityId,
      tractId: String(row.tract_id),
      neighborhood: String(row.neighborhood),
      lat: Number(row.lat),
      lng: Number(row.lng),
      severity: String(row.severity) as CitizenReport['severity'],
      surfaceContext: String(
        row.surface_context,
      ) as CitizenReport['surfaceContext'],
      ambientEstimateC: Number(row.ambient_estimate_c),
      description: String(row.description),
      reporterRole: String(row.reporter_role) as CitizenReport['reporterRole'],
      reportedAt: String(row.reported_at),
    };
  }

  async listCities(): Promise<CityProfile[]> {
    const conn = await this.getConnection();
    const res = await conn.run('SELECT * FROM cities ORDER BY name ASC');
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.map((row) => this.mapCityRow(row));
  }

  async getCityById(cityId: CityId): Promise<CityProfile | null> {
    const conn = await this.getConnection();
    const res = await conn.run('SELECT * FROM cities WHERE id = $1', [cityId]);
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.length > 0 ? this.mapCityRow(rows[0]) : null;
  }

  async listTractsByCity(
    cityId: CityId,
    filter?: TractFilterQuery,
  ): Promise<NeighborhoodTract[]> {
    const conn = await this.getConnection();
    let sql = 'SELECT * FROM tracts WHERE city_id = $1';
    const params: string[] = [cityId];

    if (filter?.tier) {
      params.push(filter.tier);
      sql += ` AND equity_priority_tier = $${params.length}`;
    }

    if (filter?.search && filter.search.trim().length > 0) {
      params.push(`%${filter.search.trim().toLowerCase()}%`);
      const pIdx = params.length;
      sql += ` AND (LOWER(name) LIKE $${pIdx} OR LOWER(district) LIKE $${pIdx} OR fips_code LIKE $${pIdx})`;
    }

    sql += ' ORDER BY heat_vulnerability_index DESC';

    const res = await conn.run(sql, params);
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.map((row) => this.mapTractRow(row));
  }

  async getTractById(tractId: string): Promise<NeighborhoodTract | null> {
    const conn = await this.getConnection();
    const res = await conn.run('SELECT * FROM tracts WHERE id = $1', [tractId]);
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.length > 0 ? this.mapTractRow(rows[0]) : null;
  }

  async getCityAnalytics(cityId: CityId): Promise<CityAnalyticsSummary> {
    const conn = await this.getConnection();

    const aggRes = await conn.run(
      `SELECT
        CAST(COUNT(*) AS INTEGER) AS tract_count,
        CAST(COALESCE(SUM(population), 0) AS INTEGER) AS total_population,
        ROUND(COALESCE(AVG(land_surface_temp_c), 0), 1) AS mean_surface_temp_c,
        ROUND(COALESCE(MAX(land_surface_temp_c), 0), 1) AS max_surface_temp_c,
        ROUND(COALESCE(MIN(land_surface_temp_c), 0), 1) AS min_surface_temp_c,
        ROUND(COALESCE(AVG(tree_canopy_pct), 0), 1) AS mean_canopy_pct,
        CAST(COUNT(*) FILTER (WHERE equity_priority_tier = 'critical') AS INTEGER) AS critical_tract_count,
        CAST(COUNT(*) FILTER (WHERE equity_priority_tier = 'elevated') AS INTEGER) AS elevated_tract_count
      FROM tracts
      WHERE city_id = $1`,
      [cityId],
    );
    const aggRows = (await aggRes.getRowObjects()) as DuckRow[];
    const agg = aggRows[0] ?? {};

    const sensorRes = await conn.run(
      `SELECT CAST(COUNT(*) FILTER (WHERE status = 'active') AS INTEGER) AS active_count FROM sensors WHERE city_id = $1`,
      [cityId],
    );
    const sensorRows = (await sensorRes.getRowObjects()) as DuckRow[];

    const reportRes = await conn.run(
      `SELECT CAST(COUNT(*) AS INTEGER) AS report_count FROM citizen_reports WHERE city_id = $1`,
      [cityId],
    );
    const reportRows = (await reportRes.getRowObjects()) as DuckRow[];

    const corrRes = await conn.run(
      `SELECT
        id,
        name,
        centroid_json,
        median_income_usd,
        land_surface_temp_c,
        heat_vulnerability_index
      FROM tracts
      WHERE city_id = $1
      ORDER BY land_surface_temp_c DESC`,
      [cityId],
    );
    const corrRows = (await corrRes.getRowObjects()) as DuckRow[];
    const incomes = corrRows.map((r) => Number(r.median_income_usd));
    const temps = corrRows.map((r) => Number(r.land_surface_temp_c));

    const minTemp = Number(agg.min_surface_temp_c ?? 0);
    const maxTemp = Number(agg.max_surface_temp_c ?? 0);
    const tempSpan = Math.max(1, maxTemp - minTemp);

    const thermalHotspots = corrRows.map((r) => {
      const [lng, lat] = JSON.parse(String(r.centroid_json)) as [
        number,
        number,
      ];
      const surfaceTempC = Number(r.land_surface_temp_c);
      const heatVulnerabilityIndex = Number(r.heat_vulnerability_index);
      const normalizedTemp = (surfaceTempC - minTemp) / tempSpan;
      const intensityWeight = Number(
        Math.max(
          0.15,
          normalizedTemp * 0.72 + (heatVulnerabilityIndex / 100) * 0.28,
        ).toFixed(3),
      );
      return {
        tractId: String(r.id),
        name: String(r.name),
        lng,
        lat,
        surfaceTempC,
        heatVulnerabilityIndex,
        intensityWeight,
      };
    });

    return {
      cityId,
      tractCount: Number(agg.tract_count ?? 0),
      totalPopulation: Number(agg.total_population ?? 0),
      meanSurfaceTempC: Number(agg.mean_surface_temp_c ?? 0),
      maxSurfaceTempC: Number(agg.max_surface_temp_c ?? 0),
      minSurfaceTempC: Number(agg.min_surface_temp_c ?? 0),
      meanCanopyPct: Number(agg.mean_canopy_pct ?? 0),
      criticalTractCount: Number(agg.critical_tract_count ?? 0),
      elevatedTractCount: Number(agg.elevated_tract_count ?? 0),
      activeSensorCount: Number(sensorRows[0]?.active_count ?? 0),
      citizenReportCount: Number(reportRows[0]?.report_count ?? 0),
      incomeTempCorrelation: computePearsonCorrelation(incomes, temps),
      thermalHotspots,
    };
  }

  async listSensorsByCity(cityId: CityId): Promise<SensorNode[]> {
    const conn = await this.getConnection();
    const res = await conn.run(
      'SELECT * FROM sensors WHERE city_id = $1 ORDER BY last_reading_at DESC',
      [cityId],
    );
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.map((row) => this.mapSensorRow(row));
  }

  async createSensor(input: CreateSensorInput): Promise<SensorNode> {
    const conn = await this.getConnection();
    const sensor: SensorNode = {
      id: `sen-${input.cityId}-${Date.now().toString(36)}`,
      cityId: input.cityId,
      tractId: input.tractId,
      label: input.label,
      sensorType: input.sensorType,
      lat: input.lat,
      lng: input.lng,
      currentTempC: input.currentTempC,
      humidityPct: input.humidityPct,
      status: 'active',
      installedBy: input.installedBy,
      lastReadingAt: new Date().toISOString(),
    };

    await conn.run(
      `INSERT INTO sensors VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        sensor.id,
        sensor.cityId,
        sensor.tractId,
        sensor.label,
        sensor.sensorType,
        sensor.lat,
        sensor.lng,
        sensor.currentTempC,
        sensor.humidityPct,
        sensor.status,
        sensor.installedBy,
        sensor.lastReadingAt,
      ],
    );

    return sensor;
  }

  async listReportsByCity(cityId: CityId): Promise<CitizenReport[]> {
    const conn = await this.getConnection();
    const res = await conn.run(
      'SELECT * FROM citizen_reports WHERE city_id = $1 ORDER BY reported_at DESC',
      [cityId],
    );
    const rows = (await res.getRowObjects()) as DuckRow[];
    return rows.map((row) => this.mapReportRow(row));
  }

  async createReport(input: CreateReportInput): Promise<CitizenReport> {
    const conn = await this.getConnection();
    const report: CitizenReport = {
      id: `rep-${input.cityId}-${Date.now().toString(36)}`,
      cityId: input.cityId,
      tractId: input.tractId,
      neighborhood: input.neighborhood,
      lat: input.lat,
      lng: input.lng,
      severity: input.severity,
      surfaceContext: input.surfaceContext,
      ambientEstimateC: input.ambientEstimateC,
      description: input.description,
      reporterRole: input.reporterRole,
      reportedAt: new Date().toISOString(),
    };

    await conn.run(
      `INSERT INTO citizen_reports VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        report.id,
        report.cityId,
        report.tractId,
        report.neighborhood,
        report.lat,
        report.lng,
        report.severity,
        report.surfaceContext,
        report.ambientEstimateC,
        report.description,
        report.reporterRole,
        report.reportedAt,
      ],
    );

    return report;
  }
}
