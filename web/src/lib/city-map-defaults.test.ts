import { describe, expect, it } from "vitest";

import { deriveCityMapDefaultExperience } from "./city-map-defaults";
import type { CityMapData, GeoJsonFeatureCollection } from "./types";

const emptyCollection: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };
const oneFeatureCollection: GeoJsonFeatureCollection = {
  type: "FeatureCollection",
  features: [{ type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: {} }],
};

function evidence(overrides: Partial<Pick<CityMapData, "heatGeojson" | "accessGeojson" | "actionReadinessGeojson" | "thermalSources">> = {}) {
  return {
    heatGeojson: null,
    accessGeojson: null,
    actionReadinessGeojson: null,
    thermalSources: [],
    ...overrides,
  };
}

describe("deriveCityMapDefaultExperience", () => {
  it("opens released thermal evidence for a thermal-only city", () => {
    const result = deriveCityMapDefaultExperience(evidence({
      thermalSources: [{ surfaceGeojson: oneFeatureCollection } as CityMapData["thermalSources"][number]],
    }));

    expect(result).toMatchObject({
      lens: "evidence",
      controlTab: "thermal",
      showThermalSurface: true,
      showHeat: false,
      showCooling: false,
      thermalOpacity: 0.32,
    });
  });

  it("preserves the priority-first experience for a full study city", () => {
    const result = deriveCityMapDefaultExperience(evidence({
      heatGeojson: oneFeatureCollection,
      accessGeojson: oneFeatureCollection,
      thermalSources: [{ surfaceGeojson: oneFeatureCollection } as CityMapData["thermalSources"][number]],
    }));

    expect(result).toMatchObject({ lens: "priority", controlTab: "spectral", showHeat: true, showCooling: true });
  });

  it("falls back to geographic context when no analytical layer is released", () => {
    const result = deriveCityMapDefaultExperience(evidence({ heatGeojson: emptyCollection }));

    expect(result).toMatchObject({ lens: "custom", controlTab: "context" });
  });
});
