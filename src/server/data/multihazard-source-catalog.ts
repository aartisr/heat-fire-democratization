import type { CityId } from '../../shared/schemas/heat.ts';
import type { MultihazardSourceStatus } from '../../shared/schemas/multihazard.ts';

export function getMultihazardSourceStatuses(cityId: CityId): MultihazardSourceStatus[] {
  return [
    {
      id: 'airnow-smoke',
      label: 'AirNow smoke and PM2.5',
      category: 'smoke',
      status: 'configured',
      truthStatus: 'observed',
      sourceUrl: 'https://fire.airnow.gov/',
      detail: `${cityId} adapter contract is defined; live credentials and freshness checks are not connected yet.`,
    },
    {
      id: 'noaa-wind',
      label: 'NOAA fire-weather wind',
      category: 'wind',
      status: 'configured',
      truthStatus: 'forecast',
      sourceUrl: 'https://www.noaa.gov/noaa-wildfire/fire-weather-tools',
      detail: 'Wind adapter is source-ready but requires a declared forecast product and time window.',
    },
    {
      id: 'nifc-perimeters',
      label: 'NIFC fire perimeters',
      category: 'fire',
      status: 'configured',
      truthStatus: 'observed',
      sourceUrl: 'https://www.nifc.gov/fire-information/maps',
      detail: 'Perimeter adapter is source-ready; official update cadence and geometry validation remain required.',
    },
    {
      id: 'mobility-network',
      label: 'Road and pedestrian network',
      category: 'mobility',
      status: 'missing',
      truthStatus: 'unavailable',
      detail: 'No authoritative city mobility export has been registered for this preview.',
    },
    {
      id: 'refuge-capacity',
      label: 'Cooling-center and shelter capacity',
      category: 'refuge',
      status: 'missing',
      truthStatus: 'unavailable',
      detail: 'Capacity requires a named operating owner, update time, and accessibility fields.',
    },
  ];
}
