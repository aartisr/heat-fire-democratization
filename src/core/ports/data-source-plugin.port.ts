import type {
  CityId,
  PluginDescriptor,
} from '../../shared/schemas/heat.ts';
import type { SpatialRepositoryPort } from './spatial-repository.port.ts';

export interface DataSourcePlugin<TRecord = unknown> {
  readonly id: string;
  readonly name: string;
  readonly category: PluginDescriptor['category'];
  readonly cadence: string;
  readonly attribution: string;
  describe(cityId: CityId, repo: SpatialRepositoryPort): Promise<PluginDescriptor>;
  fetchRecords(cityId: CityId, repo: SpatialRepositoryPort): Promise<TRecord[]>;
}
