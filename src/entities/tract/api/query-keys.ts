import type { CityId, TractFilterQuery } from '../../../shared/schemas/heat.ts';

/**
 * Single source of truth for cache identity. Keeping keys here prevents
 * accidental cache misses when features invalidate or prefetch the same data.
 */
export const cityQueryKeys = {
  all: ['cities'] as const,
  cartography: (cityId: CityId) => ['cartography', cityId] as const,
  tracts: (cityId: CityId, filter?: TractFilterQuery) =>
    [
      'tracts',
      cityId,
      filter?.tier ?? 'all',
      filter?.search ?? '',
    ] as const,
  analytics: (cityId: CityId) => ['analytics', cityId] as const,
  sensors: (cityId: CityId) => ['sensors', cityId] as const,
  reports: (cityId: CityId) => ['reports', cityId] as const,
  plugins: (cityId: CityId) => ['plugins', cityId] as const,
  multihazardPreview: (cityId: CityId) => ['multihazard-preview', cityId] as const,
};
