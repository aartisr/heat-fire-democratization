import type { CityId } from '../../shared/schemas/heat.ts';
import type {
  MultihazardBundle,
  MultihazardSourceStatus,
} from '../../shared/schemas/multihazard.ts';

export interface MultihazardRepositoryPort {
  getBundle(cityId: CityId): Promise<MultihazardBundle | null>;
  getSourceStatuses(cityId: CityId): Promise<MultihazardSourceStatus[]>;
}
