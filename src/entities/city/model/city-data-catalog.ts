import type { CityId } from '../../../shared/schemas/heat.ts';

export type CityMapAsset =
  | 'boundary'
  | 'tracts'
  | 'landsat'
  | 'ecostress'
  | 'thermalComparison';

export interface CityEvidenceMetadata {
  tractCount: number;
  landsatCoverage: string;
  ecostressCoverage: string;
}

const ASSET_FILENAMES: Record<CityMapAsset, string> = {
  boundary: 'boundaries/{cityId}.geojson',
  tracts: 'tracts/{cityId}.geojson',
  landsat: 'thermal/{cityId}.geojson',
  ecostress: 'ecostress/{cityId}.geojson',
  thermalComparison: 'thermal-comparison/{cityId}.geojson',
};

/**
 * Central asset contract for every city. The renderer should never construct
 * dataset URLs itself; adding a new asset type is one catalog change.
 */
export function cityMapAssetUrl(cityId: CityId, asset: CityMapAsset): string {
  return `/data/${ASSET_FILENAMES[asset].replace('{cityId}', cityId)}`;
}

export function cityMapAssetUrls(cityId: CityId): Record<CityMapAsset, string> {
  return {
    boundary: cityMapAssetUrl(cityId, 'boundary'),
    tracts: cityMapAssetUrl(cityId, 'tracts'),
    landsat: cityMapAssetUrl(cityId, 'landsat'),
    ecostress: cityMapAssetUrl(cityId, 'ecostress'),
    thermalComparison: cityMapAssetUrl(cityId, 'thermalComparison'),
  };
}

/**
 * Evidence labels live beside the data contract rather than inside a visual
 * component. Unknown cities remain honest instead of inheriting another city's
 * coverage numbers.
 */
export const CITY_EVIDENCE_METADATA: Record<string, CityEvidenceMetadata> = {
  phoenix: {
    tractCount: 419,
    landsatCoverage: '419/419 tracts · 3 scenes · Oct 1–2, 2025',
    ecostressCoverage: '419/419 tracts · 10 tiles · Jun 1–5, 2025',
  },
  nyc: {
    tractCount: 2327,
    landsatCoverage: '2,252/2,327 tracts · 1 scene · Sep 14, 2025 · 75 QA-masked',
    ecostressCoverage: '2,325/2,327 tracts · 10 tiles · Jun 1–4, 2025',
  },
  la: {
    tractCount: 1264,
    landsatCoverage: '1,264/1,264 tracts · 2 scenes · Oct 5–6, 2025',
    ecostressCoverage: '1,263/1,264 tracts · 10 tiles · Jun 1–5, 2025',
  },
};

export function getCityEvidenceMetadata(cityId: CityId): CityEvidenceMetadata | null {
  return CITY_EVIDENCE_METADATA[cityId] ?? null;
}
