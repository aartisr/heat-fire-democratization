import type { CityMapData } from "./types";

export type CityMapDefaultLens = "priority" | "evidence" | "action" | "custom";
export type CityMapDefaultControlTab = "spectral" | "thermal" | "actions" | "context";

export type CityMapDefaultExperience = {
  lens: CityMapDefaultLens;
  controlTab: CityMapDefaultControlTab;
  showHeat: boolean;
  showCooling: boolean;
  showThermalSurface: boolean;
  showActionReadiness: boolean;
  thermalOpacity: number;
};

type CityMapEvidence = Pick<
  CityMapData,
  "heatGeojson" | "accessGeojson" | "actionReadinessGeojson" | "thermalSources"
>;

function hasFeatures(collection: CityMapData["heatGeojson"] | undefined) {
  return Boolean(collection?.features.length);
}

/**
 * Selects the first useful atlas experience from a city's released evidence.
 *
 * This is the cross-city presentation contract: a route must never initialize
 * on a lens whose required evidence is absent. The order reflects increasing
 * evidence specificity, while preserving the familiar priority view for full
 * spectral studies.
 */
export function deriveCityMapDefaultExperience(data: CityMapEvidence): CityMapDefaultExperience {
  const hasPriorityEvidence = hasFeatures(data.heatGeojson) || hasFeatures(data.accessGeojson);
  const hasThermalEvidence = data.thermalSources.some((source) => source.surfaceGeojson.features.length > 0);
  const hasActionEvidence = hasFeatures(data.actionReadinessGeojson);

  if (hasPriorityEvidence) {
    return {
      lens: "priority",
      controlTab: "spectral",
      showHeat: true,
      showCooling: true,
      showThermalSurface: false,
      showActionReadiness: false,
      thermalOpacity: 0.18,
    };
  }

  if (hasThermalEvidence) {
    return {
      lens: "evidence",
      controlTab: "thermal",
      showHeat: false,
      showCooling: false,
      showThermalSurface: true,
      showActionReadiness: false,
      thermalOpacity: 0.32,
    };
  }

  if (hasActionEvidence) {
    return {
      lens: "action",
      controlTab: "actions",
      showHeat: false,
      showCooling: false,
      showThermalSurface: false,
      showActionReadiness: true,
      thermalOpacity: 0.18,
    };
  }

  return {
    lens: "custom",
    controlTab: "context",
    showHeat: false,
    showCooling: false,
    showThermalSurface: false,
    showActionReadiness: false,
    thermalOpacity: 0.18,
  };
}
