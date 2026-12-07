import type { CityId, WildfireEvent } from '../schemas/heat.ts';

/**
 * Demonstration wildfire scenarios used by the public demo.
 * Replace this module with a validated incident-feed adapter before using the
 * product for operational emergency response.
 */
export const WILDFIRE_EVENTS: WildfireEvent[] = [
  {
    id: 'wildfire-phoenix-south-mountain',
    cityId: 'phoenix',
    name: 'South Mountain Wildland Interface Scenario',
    lng: -112.052,
    lat: 33.343,
    acres: 860,
    containmentPct: 42,
    status: 'active',
    startedAt: '2026-12-07T10:20:00Z',
    sourceLabel: 'Demonstration scenario',
    confidenceLabel: 'Planning simulation',
  },
  {
    id: 'wildfire-nyc-pelham-bay',
    cityId: 'nyc',
    name: 'Pelham Bay Brush Fire Scenario',
    lng: -73.805,
    lat: 40.874,
    acres: 48,
    containmentPct: 65,
    status: 'monitoring',
    startedAt: '2026-12-07T08:45:00Z',
    sourceLabel: 'Demonstration scenario',
    confidenceLabel: 'Planning simulation',
  },
  {
    id: 'wildfire-la-mountains',
    cityId: 'la',
    name: 'Santa Monica Mountains Interface Scenario',
    lng: -118.493,
    lat: 34.105,
    acres: 1240,
    containmentPct: 31,
    status: 'active',
    startedAt: '2026-12-07T09:10:00Z',
    sourceLabel: 'Demonstration scenario',
    confidenceLabel: 'Planning simulation',
  },
];

export function getWildfireEventsForCity(cityId: CityId): WildfireEvent[] {
  return WILDFIRE_EVENTS.filter((event) => event.cityId === cityId);
}
