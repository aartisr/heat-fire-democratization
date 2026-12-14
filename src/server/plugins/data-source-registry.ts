import type { DataSourcePlugin } from '../../core/ports/data-source-plugin.port.ts';
import type { SpatialRepositoryPort } from '../../core/ports/spatial-repository.port.ts';
import type { CityId, PluginDescriptor } from '../../shared/schemas/heat.ts';

class LandsatThermalPlugin implements DataSourcePlugin {
  readonly id = 'landsat-tirs';
  readonly name = 'Landsat 8/9 Collection 2 TIRS Surface Thermal';
  readonly category = 'thermal' as const;
  readonly cadence = '16-day orbital pass';
  readonly attribution = 'USGS / NASA Earthdata';

  async fetchRecords(cityId: CityId, repo: SpatialRepositoryPort) {
    const tracts = await repo.listTractsByCity(cityId);
    return tracts.map((t) => ({
      tractId: t.id,
      landSurfaceTempC: t.landSurfaceTempC,
      ambientDeltaC: t.ambientDeltaC,
    }));
  }

  async describe(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor> {
    const records = await this.fetchRecords(cityId, repo);
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      cadence: this.cadence,
      attribution: this.attribution,
      recordCount: records.length,
    };
  }
}

class UrbanCanopyPlugin implements DataSourcePlugin {
  readonly id = 'naip-canopy';
  readonly name = 'NAIP & LiDAR Tree Canopy Fraction';
  readonly category = 'canopy' as const;
  readonly cadence = 'Annual aerial survey';
  readonly attribution = 'USDA Forest Service / Municipal GIS';

  async fetchRecords(cityId: CityId, repo: SpatialRepositoryPort) {
    const tracts = await repo.listTractsByCity(cityId);
    return tracts.map((t) => ({
      tractId: t.id,
      treeCanopyPct: t.treeCanopyPct,
      imperviousSurfacePct: t.imperviousSurfacePct,
    }));
  }

  async describe(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor> {
    const records = await this.fetchRecords(cityId, repo);
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      cadence: this.cadence,
      attribution: this.attribution,
      recordCount: records.length,
    };
  }
}

class CensusEquityPlugin implements DataSourcePlugin {
  readonly id = 'acs-equity';
  readonly name = 'ACS 5-Year Socioeconomic & Health Equity';
  readonly category = 'demographics' as const;
  readonly cadence = 'Annual tract release';
  readonly attribution = 'US Census Bureau & CDC PLACES';

  async fetchRecords(cityId: CityId, repo: SpatialRepositoryPort) {
    const tracts = await repo.listTractsByCity(cityId);
    return tracts.map((t) => ({
      tractId: t.id,
      medianIncomeUsd: t.medianIncomeUsd,
      elderlyPct: t.elderlyPct,
      asthmaRatePer1k: t.asthmaRatePer1k,
    }));
  }

  async describe(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor> {
    const records = await this.fetchRecords(cityId, repo);
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      cadence: this.cadence,
      attribution: this.attribution,
      recordCount: records.length,
    };
  }
}

class CommunitySensorPlugin implements DataSourcePlugin {
  readonly id = 'lorawan-sensors';
  readonly name = 'Community & Municipal Microclimate Grid';
  readonly category = 'sensors' as const;
  readonly cadence = '15-minute LoRaWAN telemetry';
  readonly attribution = 'Neighborhood Heat Watch Networks';

  async fetchRecords(cityId: CityId, repo: SpatialRepositoryPort) {
    return repo.listSensorsByCity(cityId);
  }

  async describe(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor> {
    const records = await this.fetchRecords(cityId, repo);
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      cadence: this.cadence,
      attribution: this.attribution,
      recordCount: records.length,
    };
  }
}

class CitizenReportPlugin implements DataSourcePlugin {
  readonly id = 'civic-reports';
  readonly name = 'Citizen Heat Distress Observations';
  readonly category = 'community' as const;
  readonly cadence = 'Real-time community submissions';
  readonly attribution = 'Open Civic Heat Registry';

  async fetchRecords(cityId: CityId, repo: SpatialRepositoryPort) {
    return repo.listReportsByCity(cityId);
  }

  async describe(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor> {
    const records = await this.fetchRecords(cityId, repo);
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      cadence: this.cadence,
      attribution: this.attribution,
      recordCount: records.length,
    };
  }
}

export class DataSourcePluginRegistry {
  private readonly plugins = new Map<string, DataSourcePlugin>();

  register(plugin: DataSourcePlugin): this {
    this.plugins.set(plugin.id, plugin);
    return this;
  }

  getAll(): DataSourcePlugin[] {
    return Array.from(this.plugins.values());
  }

  async describeAll(
    cityId: CityId,
    repo: SpatialRepositoryPort,
  ): Promise<PluginDescriptor[]> {
    return Promise.all(
      this.getAll().map((plugin) => plugin.describe(cityId, repo)),
    );
  }
}

export function createDefaultDataSourceRegistry(): DataSourcePluginRegistry {
  return new DataSourcePluginRegistry()
    .register(new LandsatThermalPlugin())
    .register(new UrbanCanopyPlugin())
    .register(new CensusEquityPlugin())
    .register(new CommunitySensorPlugin())
    .register(new CitizenReportPlugin());
}
