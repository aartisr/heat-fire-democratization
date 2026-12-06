import type { CityExperience, CityProfile } from "./types";

/**
 * Resolves the user-facing package state from two API surfaces.
 *
 * The city catalog is authoritative for whether a package is registered. The
 * experience endpoint is enrichment: it adds summaries and package details but
 * must not be able to downgrade a registered city when it is stale or offline.
 */
export function isCatalogBundled(city?: CityProfile | null): boolean {
  return city?.bundled === true;
}

export function isCityBundled(city?: CityProfile | null): boolean {
  return isCatalogBundled(city);
}

export function buildBundledCityIds(cities: CityProfile[]): Set<string> {
  return new Set(cities.filter(isCatalogBundled).map((city) => city.id));
}

export function getFirstBundledExperience(cities: CityProfile[], experiences: CityExperience[]): CityExperience | undefined {
  // Only an explicitly bundled experience is safe to use as an enriched
  // featured card. Catalog readiness still protects status labels elsewhere,
  // but a stale false experience should not be presented as enriched content.
  return experiences.find((experience) => isCityBundled(cities.find((city) => city.id === experience.cityId)));
}

