import rawCatalog from "../../../data/city_catalog.json";

import type { CityProfile } from "./types";

type CatalogRecord = {
  id: string;
  name: string;
  region: string;
  population: string;
  baselineTempC: number;
  canopyCoverage: string;
  planningCostMultiplier: number;
  aliases?: string[];
  description: string;
  bundled: boolean;
};

const records = (rawCatalog.cities as CatalogRecord[]).filter((record) => record && typeof record.id === "string");

/** The browser's read-only projection of the canonical city identity catalog. */
export const CITY_CATALOG: readonly CityProfile[] = records.map((record) => ({
  id: record.id,
  name: record.name,
  region: record.region,
  population: record.population,
  status: record.id === "custom" ? "Research" : record.bundled ? "Ready" : "Needs boundary",
  bundled: record.bundled,
  baselineTempC: record.baselineTempC,
  canopyCoverage: record.canopyCoverage,
  planningCostMultiplier: record.planningCostMultiplier,
  description: record.description,
}));

const aliases = new Map<string, string>([
  ...records.flatMap((record) => (record.aliases ?? []).map((alias) => [alias, record.id] as const)),
  ...records.map((record) => [record.id, record.id] as const),
]);

export function normalizeCatalogCityKey(value?: string | null): string {
  if (!value) return "custom";
  const normalized = value.trim().toLowerCase().replace(/_/g, "-").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return aliases.get(normalized) ?? (normalized || "custom");
}
