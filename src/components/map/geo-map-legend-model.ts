import type { CityAnalyticsSummary } from '../../shared/schemas/heat.ts';

export function buildGeoMapLegendMetadata(analytics?: CityAnalyticsSummary | null) {
  if (!analytics) return { heatRangeLabels: undefined, subtitle: undefined };
  return {
    heatRangeLabels: {
      cool: `${analytics.minSurfaceTempC.toFixed(1)}°C`,
      base: `Mean ${analytics.meanSurfaceTempC.toFixed(1)}°C`,
      severe: `${analytics.maxSurfaceTempC.toFixed(1)}°C`,
    },
    subtitle: `${analytics.tractCount} tracts · ${analytics.activeSensorCount} sensors`,
  };
}
