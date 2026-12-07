import fs from 'node:fs';
import path from 'node:path';
import type { CityId } from '../../shared/schemas/heat.ts';
import {
  MultihazardBundleSchema,
  type MultihazardBundle,
  type MultihazardSourceStatus,
} from '../../shared/schemas/multihazard.ts';
import type { MultihazardRepositoryPort } from '../../core/ports/multihazard-repository.port.ts';
import { getMultihazardSourceStatuses } from '../data/multihazard-source-catalog.ts';

/**
 * Validated local-export adapter. A future remote provider adapter can satisfy
 * the same port without changing the domain engine or UI.
 */
export class FileMultihazardRepository implements MultihazardRepositoryPort {
  constructor(private readonly dataRoot = path.resolve('.data/multihazard')) {}

  async getBundle(cityId: CityId): Promise<MultihazardBundle | null> {
    const filePath = path.join(this.dataRoot, `${cityId}.json`);
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    return MultihazardBundleSchema.parse(parsed);
  }

  async getSourceStatuses(cityId: CityId): Promise<MultihazardSourceStatus[]> {
    const bundle = await this.getBundle(cityId);
    if (!bundle) return getMultihazardSourceStatuses(cityId);
    return getMultihazardSourceStatuses(cityId).map((source) => ({
      ...source,
      status: 'connected',
      detail: `Validated local export loaded for ${cityId}.`,
      updatedAt: bundle.layers[0]?.observedAt,
    }));
  }
}
