export const defaultStudyCityId = "boston";
export const defaultStudyCityLabel = "Study city";

import { normalizeCatalogCityKey } from "./city-catalog";

export function normalizeCityKey(value?: string | null): string {
  return normalizeCatalogCityKey(value);
}
