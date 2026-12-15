import type { DuckDBConnection } from '@duckdb/node-api';
import {
  SEED_CITIES,
  SEED_REPORTS,
  SEED_SENSORS,
  SEED_TRACTS,
} from '../data/multi-city-seed.ts';

export async function createSpatialSchema(conn: DuckDBConnection): Promise<void> {
  await conn.run(`
    CREATE TABLE IF NOT EXISTS cities (
      id VARCHAR PRIMARY KEY, name VARCHAR NOT NULL, state VARCHAR NOT NULL,
      region_label VARCHAR NOT NULL, center_json VARCHAR NOT NULL,
      zoom DOUBLE NOT NULL, pitch DOUBLE NOT NULL, bearing DOUBLE NOT NULL,
      baseline_mean_temp_c DOUBLE NOT NULL, target_canopy_pct DOUBLE NOT NULL,
      equity_priority_threshold DOUBLE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tracts (
      id VARCHAR PRIMARY KEY, city_id VARCHAR NOT NULL, name VARCHAR NOT NULL,
      district VARCHAR NOT NULL, fips_code VARCHAR NOT NULL,
      centroid_json VARCHAR NOT NULL, polygon_json VARCHAR NOT NULL,
      land_surface_temp_c DOUBLE NOT NULL, ambient_delta_c DOUBLE NOT NULL,
      tree_canopy_pct DOUBLE NOT NULL, impervious_surface_pct DOUBLE NOT NULL,
      cool_roof_pct DOUBLE NOT NULL, median_income_usd DOUBLE NOT NULL,
      population INTEGER NOT NULL, elderly_pct DOUBLE NOT NULL,
      asthma_rate_per_1k DOUBLE NOT NULL, cooling_center_count INTEGER NOT NULL,
      heat_vulnerability_index DOUBLE NOT NULL, equity_priority_tier VARCHAR NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sensors (
      id VARCHAR PRIMARY KEY, city_id VARCHAR NOT NULL, tract_id VARCHAR NOT NULL,
      label VARCHAR NOT NULL, sensor_type VARCHAR NOT NULL, lat DOUBLE NOT NULL,
      lng DOUBLE NOT NULL, current_temp_c DOUBLE NOT NULL, humidity_pct DOUBLE NOT NULL,
      status VARCHAR NOT NULL, installed_by VARCHAR NOT NULL, last_reading_at VARCHAR NOT NULL
    );
    CREATE TABLE IF NOT EXISTS citizen_reports (
      id VARCHAR PRIMARY KEY, city_id VARCHAR NOT NULL, tract_id VARCHAR NOT NULL,
      neighborhood VARCHAR NOT NULL, lat DOUBLE NOT NULL, lng DOUBLE NOT NULL,
      severity VARCHAR NOT NULL, surface_context VARCHAR NOT NULL,
      ambient_estimate_c DOUBLE NOT NULL, description VARCHAR NOT NULL,
      reporter_role VARCHAR NOT NULL, reported_at VARCHAR NOT NULL
    );
  `);
}

export async function seedSpatialDatabaseIfEmpty(conn: DuckDBConnection): Promise<void> {
  const countRes = await conn.run('SELECT CAST(COUNT(*) AS INTEGER) AS total FROM cities');
  const countRows = (await countRes.getRowObjects()) as Array<Record<string, unknown>>;
  if (Number(countRows[0]?.total ?? 0) > 0) return;

  for (const city of SEED_CITIES) {
    await conn.run(
      'INSERT INTO cities VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
      [city.id, city.name, city.state, city.regionLabel, JSON.stringify(city.center), city.zoom, city.pitch, city.bearing, city.baselineMeanTempC, city.targetCanopyPct, city.equityPriorityThreshold],
    );
  }
  for (const tract of SEED_TRACTS) {
    await conn.run(
      'INSERT INTO tracts VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)',
      [tract.id, tract.cityId, tract.name, tract.district, tract.fipsCode, JSON.stringify(tract.centroid), JSON.stringify(tract.polygon), tract.landSurfaceTempC, tract.ambientDeltaC, tract.treeCanopyPct, tract.imperviousSurfacePct, tract.coolRoofPct, tract.medianIncomeUsd, tract.population, tract.elderlyPct, tract.asthmaRatePer1k, tract.coolingCenterCount, tract.heatVulnerabilityIndex, tract.equityPriorityTier],
    );
  }
  for (const sensor of SEED_SENSORS) {
    await conn.run(
      'INSERT INTO sensors VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)',
      [sensor.id, sensor.cityId, sensor.tractId, sensor.label, sensor.sensorType, sensor.lat, sensor.lng, sensor.currentTempC, sensor.humidityPct, sensor.status, sensor.installedBy, sensor.lastReadingAt],
    );
  }
  for (const report of SEED_REPORTS) {
    await conn.run(
      'INSERT INTO citizen_reports VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)',
      [report.id, report.cityId, report.tractId, report.neighborhood, report.lat, report.lng, report.severity, report.surfaceContext, report.ambientEstimateC, report.description, report.reporterRole, report.reportedAt],
    );
  }
}
