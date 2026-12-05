import {
  classifyEquityTier,
  computeHeatVulnerabilityIndex,
} from '../../core/domain/heat-vulnerability.ts';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityId,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';

export const SEED_CITIES: CityProfile[] = [
  {
    id: 'phoenix',
    name: 'Phoenix',
    state: 'AZ',
    regionLabel: 'Maricopa Urban Basin',
    center: [-112.074, 33.448],
    zoom: 11.1,
    pitch: 38,
    bearing: -10,
    baselineMeanTempC: 43.2,
    targetCanopyPct: 25,
    equityPriorityThreshold: 65,
  },
  {
    id: 'nyc',
    name: 'New York City',
    state: 'NY',
    regionLabel: 'Five Boroughs Thermal Grid',
    center: [-73.955, 40.735],
    zoom: 11.2,
    pitch: 36,
    bearing: 12,
    baselineMeanTempC: 34.8,
    targetCanopyPct: 30,
    equityPriorityThreshold: 62,
  },
  {
    id: 'la',
    name: 'Los Angeles',
    state: 'CA',
    regionLabel: 'LA Basin & Valley Corridors',
    center: [-118.255, 34.045],
    zoom: 10.9,
    pitch: 36,
    bearing: -8,
    baselineMeanTempC: 37.6,
    targetCanopyPct: 28,
    equityPriorityThreshold: 64,
  },
];

function createOrganicTractPolygon(
  lng: number,
  lat: number,
  rx: number,
  ry: number,
  seed: number,
): [number, number][][] {
  const vertices = 7;
  const ring: [number, number][] = [];
  for (let i = 0; i < vertices; i++) {
    const angle = (i / vertices) * Math.PI * 2;
    const jitter = 0.84 + ((Math.sin(seed * 13.7 + i * 2.3) + 1) * 0.14);
    const vx = Number((lng + Math.cos(angle) * rx * jitter).toFixed(5));
    const vy = Number((lat + Math.sin(angle) * ry * jitter).toFixed(5));
    ring.push([vx, vy]);
  }
  ring.push(ring[0]);
  return [ring];
}

interface RawTractSeed {
  id: string;
  cityId: CityId;
  name: string;
  district: string;
  fipsCode: string;
  lng: number;
  lat: number;
  rx: number;
  ry: number;
  landSurfaceTempC: number;
  ambientDeltaC: number;
  treeCanopyPct: number;
  imperviousSurfacePct: number;
  coolRoofPct: number;
  medianIncomeUsd: number;
  population: number;
  elderlyPct: number;
  asthmaRatePer1k: number;
  coolingCenterCount: number;
}

const RAW_TRACT_SEEDS: RawTractSeed[] = [
  // PHOENIX (18 tracts)
  { id: 'phx-01', cityId: 'phoenix', name: 'South Phoenix / Edison', district: 'South Mountain', fipsCode: '04013114702', lng: -112.068, lat: 33.409, rx: 0.024, ry: 0.017, landSurfaceTempC: 48.9, ambientDeltaC: 5.7, treeCanopyPct: 6.4, imperviousSurfacePct: 81, coolRoofPct: 12, medianIncomeUsd: 38400, population: 14200, elderlyPct: 13.2, asthmaRatePer1k: 13.8, coolingCenterCount: 1 },
  { id: 'phx-02', cityId: 'phoenix', name: 'Maryvale West', district: 'Maryvale', fipsCode: '04013112512', lng: -112.168, lat: 33.486, rx: 0.026, ry: 0.018, landSurfaceTempC: 48.2, ambientDeltaC: 5.0, treeCanopyPct: 7.1, imperviousSurfacePct: 79, coolRoofPct: 14, medianIncomeUsd: 42100, population: 19400, elderlyPct: 11.4, asthmaRatePer1k: 12.9, coolingCenterCount: 1 },
  { id: 'phx-03', cityId: 'phoenix', name: 'Central City South', district: 'Central City', fipsCode: '04013114000', lng: -112.078, lat: 33.431, rx: 0.021, ry: 0.015, landSurfaceTempC: 49.4, ambientDeltaC: 6.2, treeCanopyPct: 5.2, imperviousSurfacePct: 87, coolRoofPct: 18, medianIncomeUsd: 34200, population: 11850, elderlyPct: 14.8, asthmaRatePer1k: 14.6, coolingCenterCount: 2 },
  { id: 'phx-04', cityId: 'phoenix', name: 'Garfield / Eastlake', district: 'Central City', fipsCode: '04013113100', lng: -112.054, lat: 33.452, rx: 0.019, ry: 0.015, landSurfaceTempC: 47.6, ambientDeltaC: 4.4, treeCanopyPct: 9.8, imperviousSurfacePct: 76, coolRoofPct: 21, medianIncomeUsd: 46800, population: 9800, elderlyPct: 12.1, asthmaRatePer1k: 11.4, coolingCenterCount: 2 },
  { id: 'phx-05', cityId: 'phoenix', name: 'Estrella Industrial Corridor', district: 'Estrella', fipsCode: '04013115500', lng: -112.142, lat: 33.428, rx: 0.028, ry: 0.018, landSurfaceTempC: 49.1, ambientDeltaC: 5.9, treeCanopyPct: 4.9, imperviousSurfacePct: 89, coolRoofPct: 15, medianIncomeUsd: 41200, population: 15600, elderlyPct: 10.8, asthmaRatePer1k: 13.5, coolingCenterCount: 0 },
  { id: 'phx-06', cityId: 'phoenix', name: 'Alhambra / West Camelback', district: 'Alhambra', fipsCode: '04013109400', lng: -112.118, lat: 33.504, rx: 0.024, ry: 0.017, landSurfaceTempC: 46.8, ambientDeltaC: 3.6, treeCanopyPct: 11.2, imperviousSurfacePct: 72, coolRoofPct: 19, medianIncomeUsd: 49500, population: 16400, elderlyPct: 13.9, asthmaRatePer1k: 10.8, coolingCenterCount: 1 },
  { id: 'phx-07', cityId: 'phoenix', name: 'Downtown Civic Core', district: 'Central City', fipsCode: '04013114100', lng: -112.075, lat: 33.451, rx: 0.016, ry: 0.013, landSurfaceTempC: 47.9, ambientDeltaC: 4.7, treeCanopyPct: 8.6, imperviousSurfacePct: 91, coolRoofPct: 34, medianIncomeUsd: 54900, population: 8900, elderlyPct: 11.5, asthmaRatePer1k: 10.2, coolingCenterCount: 3 },
  { id: 'phx-08', cityId: 'phoenix', name: 'Encanto / Coronado', district: 'Encanto', fipsCode: '04013110902', lng: -112.062, lat: 33.474, rx: 0.021, ry: 0.016, landSurfaceTempC: 43.9, ambientDeltaC: 0.7, treeCanopyPct: 21.4, imperviousSurfacePct: 54, coolRoofPct: 29, medianIncomeUsd: 78200, population: 10400, elderlyPct: 15.2, asthmaRatePer1k: 7.9, coolingCenterCount: 2 },
  { id: 'phx-09', cityId: 'phoenix', name: 'Laveen Village North', district: 'Laveen', fipsCode: '04013116605', lng: -112.148, lat: 33.388, rx: 0.027, ry: 0.018, landSurfaceTempC: 45.4, ambientDeltaC: 2.2, treeCanopyPct: 12.6, imperviousSurfacePct: 59, coolRoofPct: 22, medianIncomeUsd: 64300, population: 13100, elderlyPct: 9.7, asthmaRatePer1k: 9.1, coolingCenterCount: 1 },
  { id: 'phx-10', cityId: 'phoenix', name: 'Camelback East / Arcadia', district: 'Camelback East', fipsCode: '04013108301', lng: -111.988, lat: 33.495, rx: 0.026, ry: 0.018, landSurfaceTempC: 41.2, ambientDeltaC: -2.0, treeCanopyPct: 29.5, imperviousSurfacePct: 41, coolRoofPct: 38, medianIncomeUsd: 112400, population: 11900, elderlyPct: 18.4, asthmaRatePer1k: 5.8, coolingCenterCount: 1 },
  { id: 'phx-11', cityId: 'phoenix', name: 'Sunnyslope Foothills', district: 'North Mountain', fipsCode: '04013105400', lng: -112.066, lat: 33.568, rx: 0.024, ry: 0.017, landSurfaceTempC: 45.1, ambientDeltaC: 1.9, treeCanopyPct: 13.8, imperviousSurfacePct: 62, coolRoofPct: 20, medianIncomeUsd: 52100, population: 14700, elderlyPct: 15.9, asthmaRatePer1k: 10.6, coolingCenterCount: 1 },
  { id: 'phx-12', cityId: 'phoenix', name: 'Papago / Sky Harbor East', district: 'Camelback East', fipsCode: '04013113501', lng: -111.968, lat: 33.448, rx: 0.024, ry: 0.017, landSurfaceTempC: 46.9, ambientDeltaC: 3.7, treeCanopyPct: 10.5, imperviousSurfacePct: 78, coolRoofPct: 28, medianIncomeUsd: 57800, population: 9600, elderlyPct: 11.1, asthmaRatePer1k: 9.9, coolingCenterCount: 1 },
  { id: 'phx-13', cityId: 'phoenix', name: 'Biltmore Greenbelt', district: 'Camelback East', fipsCode: '04013108601', lng: -112.025, lat: 33.512, rx: 0.022, ry: 0.016, landSurfaceTempC: 42.1, ambientDeltaC: -1.1, treeCanopyPct: 26.2, imperviousSurfacePct: 46, coolRoofPct: 35, medianIncomeUsd: 104500, population: 10800, elderlyPct: 19.8, asthmaRatePer1k: 6.2, coolingCenterCount: 1 },
  { id: 'phx-14', cityId: 'phoenix', name: 'Ahwatukee Ridge', district: 'Ahwatukee', fipsCode: '04013116714', lng: -112.018, lat: 33.348, rx: 0.027, ry: 0.018, landSurfaceTempC: 42.8, ambientDeltaC: -0.4, treeCanopyPct: 19.7, imperviousSurfacePct: 49, coolRoofPct: 31, medianIncomeUsd: 96200, population: 12900, elderlyPct: 16.4, asthmaRatePer1k: 6.7, coolingCenterCount: 1 },
  { id: 'phx-15', cityId: 'phoenix', name: 'Glendale Ave Corridor', district: 'Alhambra', fipsCode: '04013107201', lng: -112.148, lat: 33.538, rx: 0.024, ry: 0.016, landSurfaceTempC: 47.1, ambientDeltaC: 3.9, treeCanopyPct: 8.9, imperviousSurfacePct: 74, coolRoofPct: 16, medianIncomeUsd: 44700, population: 17100, elderlyPct: 12.8, asthmaRatePer1k: 12.1, coolingCenterCount: 1 },
  { id: 'phx-16', cityId: 'phoenix', name: 'Roosevelt Row North', district: 'Central City', fipsCode: '04013113000', lng: -112.075, lat: 33.462, rx: 0.017, ry: 0.013, landSurfaceTempC: 46.2, ambientDeltaC: 3.0, treeCanopyPct: 12.1, imperviousSurfacePct: 79, coolRoofPct: 27, medianIncomeUsd: 61500, population: 8400, elderlyPct: 10.2, asthmaRatePer1k: 9.4, coolingCenterCount: 2 },
  { id: 'phx-17', cityId: 'phoenix', name: 'South Mountain Foothills', district: 'South Mountain', fipsCode: '04013116204', lng: -112.042, lat: 33.374, rx: 0.024, ry: 0.016, landSurfaceTempC: 45.8, ambientDeltaC: 2.6, treeCanopyPct: 11.5, imperviousSurfacePct: 63, coolRoofPct: 21, medianIncomeUsd: 53900, population: 11300, elderlyPct: 13.0, asthmaRatePer1k: 10.3, coolingCenterCount: 1 },
  { id: 'phx-18', cityId: 'phoenix', name: 'North Central Canal', district: 'North Mountain', fipsCode: '04013106100', lng: -112.073, lat: 33.524, rx: 0.022, ry: 0.016, landSurfaceTempC: 42.4, ambientDeltaC: -0.8, treeCanopyPct: 24.8, imperviousSurfacePct: 48, coolRoofPct: 33, medianIncomeUsd: 89400, population: 10150, elderlyPct: 17.5, asthmaRatePer1k: 6.9, coolingCenterCount: 2 },

  // NEW YORK CITY (18 tracts)
  { id: 'nyc-01', cityId: 'nyc', name: 'Mott Haven / Hunts Point', district: 'Bronx', fipsCode: '36005009300', lng: -73.896, lat: 40.812, rx: 0.019, ry: 0.014, landSurfaceTempC: 40.6, ambientDeltaC: 5.8, treeCanopyPct: 9.2, imperviousSurfacePct: 88, coolRoofPct: 24, medianIncomeUsd: 31800, population: 21400, elderlyPct: 12.6, asthmaRatePer1k: 15.8, coolingCenterCount: 2 },
  { id: 'nyc-02', cityId: 'nyc', name: 'East Harlem North', district: 'Manhattan', fipsCode: '36061018000', lng: -73.938, lat: 40.799, rx: 0.014, ry: 0.012, landSurfaceTempC: 39.2, ambientDeltaC: 4.4, treeCanopyPct: 13.1, imperviousSurfacePct: 83, coolRoofPct: 28, medianIncomeUsd: 38900, population: 18900, elderlyPct: 15.4, asthmaRatePer1k: 14.4, coolingCenterCount: 2 },
  { id: 'nyc-03', cityId: 'nyc', name: 'Brownsville Central', district: 'Brooklyn', fipsCode: '36047090800', lng: -73.911, lat: 40.663, rx: 0.018, ry: 0.014, landSurfaceTempC: 39.8, ambientDeltaC: 5.0, treeCanopyPct: 10.4, imperviousSurfacePct: 86, coolRoofPct: 22, medianIncomeUsd: 34200, population: 22600, elderlyPct: 13.7, asthmaRatePer1k: 14.9, coolingCenterCount: 2 },
  { id: 'nyc-04', cityId: 'nyc', name: 'Corona / Elmhurst', district: 'Queens', fipsCode: '36081040300', lng: -73.864, lat: 40.744, rx: 0.019, ry: 0.014, landSurfaceTempC: 38.9, ambientDeltaC: 4.1, treeCanopyPct: 11.8, imperviousSurfacePct: 84, coolRoofPct: 21, medianIncomeUsd: 52400, population: 26300, elderlyPct: 13.2, asthmaRatePer1k: 11.2, coolingCenterCount: 1 },
  { id: 'nyc-05', cityId: 'nyc', name: 'East New York', district: 'Brooklyn', fipsCode: '36047119600', lng: -73.881, lat: 40.668, rx: 0.019, ry: 0.015, landSurfaceTempC: 39.5, ambientDeltaC: 4.7, treeCanopyPct: 12.2, imperviousSurfacePct: 82, coolRoofPct: 19, medianIncomeUsd: 40100, population: 23800, elderlyPct: 12.9, asthmaRatePer1k: 13.7, coolingCenterCount: 1 },
  { id: 'nyc-06', cityId: 'nyc', name: 'Chinatown / Two Bridges', district: 'Manhattan', fipsCode: '36061000800', lng: -73.994, lat: 40.713, rx: 0.012, ry: 0.010, landSurfaceTempC: 38.7, ambientDeltaC: 3.9, treeCanopyPct: 10.9, imperviousSurfacePct: 89, coolRoofPct: 31, medianIncomeUsd: 44600, population: 16200, elderlyPct: 21.8, asthmaRatePer1k: 10.6, coolingCenterCount: 3 },
  { id: 'nyc-07', cityId: 'nyc', name: 'Sunset Park Industrial', district: 'Brooklyn', fipsCode: '36047008400', lng: -74.008, lat: 40.648, rx: 0.017, ry: 0.013, landSurfaceTempC: 38.4, ambientDeltaC: 3.6, treeCanopyPct: 13.6, imperviousSurfacePct: 85, coolRoofPct: 26, medianIncomeUsd: 56200, population: 19700, elderlyPct: 12.4, asthmaRatePer1k: 10.8, coolingCenterCount: 2 },
  { id: 'nyc-08', cityId: 'nyc', name: 'Upper West Side / Park Edge', district: 'Manhattan', fipsCode: '36061016900', lng: -73.974, lat: 40.785, rx: 0.014, ry: 0.013, landSurfaceTempC: 31.6, ambientDeltaC: -3.2, treeCanopyPct: 36.8, imperviousSurfacePct: 51, coolRoofPct: 44, medianIncomeUsd: 128500, population: 17800, elderlyPct: 19.6, asthmaRatePer1k: 5.4, coolingCenterCount: 2 },
  { id: 'nyc-09', cityId: 'nyc', name: 'Park Slope / Prospect West', district: 'Brooklyn', fipsCode: '36047015500', lng: -73.978, lat: 40.669, rx: 0.015, ry: 0.013, landSurfaceTempC: 32.1, ambientDeltaC: -2.7, treeCanopyPct: 34.2, imperviousSurfacePct: 54, coolRoofPct: 41, medianIncomeUsd: 118200, population: 15400, elderlyPct: 13.8, asthmaRatePer1k: 6.1, coolingCenterCount: 2 },
  { id: 'nyc-10', cityId: 'nyc', name: 'Astoria Steinway', district: 'Queens', fipsCode: '36081006300', lng: -73.918, lat: 40.766, rx: 0.016, ry: 0.013, landSurfaceTempC: 36.8, ambientDeltaC: 2.0, treeCanopyPct: 16.5, imperviousSurfacePct: 79, coolRoofPct: 29, medianIncomeUsd: 74100, population: 18200, elderlyPct: 14.1, asthmaRatePer1k: 8.7, coolingCenterCount: 2 },
  { id: 'nyc-11', cityId: 'nyc', name: 'Bushwick / Myrtle', district: 'Brooklyn', fipsCode: '36047043100', lng: -73.919, lat: 40.699, rx: 0.016, ry: 0.013, landSurfaceTempC: 38.6, ambientDeltaC: 3.8, treeCanopyPct: 12.9, imperviousSurfacePct: 83, coolRoofPct: 23, medianIncomeUsd: 59800, population: 20400, elderlyPct: 10.6, asthmaRatePer1k: 12.4, coolingCenterCount: 2 },
  { id: 'nyc-12', cityId: 'nyc', name: 'Jamaica Downtown', district: 'Queens', fipsCode: '36081044601', lng: -73.796, lat: 40.703, rx: 0.019, ry: 0.014, landSurfaceTempC: 38.9, ambientDeltaC: 4.1, treeCanopyPct: 13.4, imperviousSurfacePct: 82, coolRoofPct: 22, medianIncomeUsd: 54200, population: 21100, elderlyPct: 14.3, asthmaRatePer1k: 11.9, coolingCenterCount: 2 },
  { id: 'nyc-13', cityId: 'nyc', name: 'Fordham / Tremont', district: 'Bronx', fipsCode: '36005038500', lng: -73.898, lat: 40.854, rx: 0.018, ry: 0.014, landSurfaceTempC: 38.3, ambientDeltaC: 3.5, treeCanopyPct: 14.8, imperviousSurfacePct: 79, coolRoofPct: 25, medianIncomeUsd: 35600, population: 22900, elderlyPct: 11.9, asthmaRatePer1k: 15.1, coolingCenterCount: 2 },
  { id: 'nyc-14', cityId: 'nyc', name: 'Washington Heights South', district: 'Manhattan', fipsCode: '36061024900', lng: -73.941, lat: 40.841, rx: 0.013, ry: 0.013, landSurfaceTempC: 35.1, ambientDeltaC: 0.3, treeCanopyPct: 23.5, imperviousSurfacePct: 68, coolRoofPct: 30, medianIncomeUsd: 57900, population: 19600, elderlyPct: 15.8, asthmaRatePer1k: 10.1, coolingCenterCount: 2 },
  { id: 'nyc-15', cityId: 'nyc', name: 'Williamsburg Waterfront', district: 'Brooklyn', fipsCode: '36047055500', lng: -73.961, lat: 40.716, rx: 0.014, ry: 0.012, landSurfaceTempC: 36.2, ambientDeltaC: 1.4, treeCanopyPct: 17.8, imperviousSurfacePct: 78, coolRoofPct: 37, medianIncomeUsd: 97400, population: 16500, elderlyPct: 9.8, asthmaRatePer1k: 7.8, coolingCenterCount: 1 },
  { id: 'nyc-16', cityId: 'nyc', name: 'Long Island City', district: 'Queens', fipsCode: '36081000700', lng: -73.948, lat: 40.746, rx: 0.015, ry: 0.012, landSurfaceTempC: 37.9, ambientDeltaC: 3.1, treeCanopyPct: 11.5, imperviousSurfacePct: 87, coolRoofPct: 39, medianIncomeUsd: 92800, population: 14900, elderlyPct: 9.2, asthmaRatePer1k: 8.2, coolingCenterCount: 1 },
  { id: 'nyc-17', cityId: 'nyc', name: 'Flatbush / Midwood', district: 'Brooklyn', fipsCode: '36047051601', lng: -73.958, lat: 40.635, rx: 0.017, ry: 0.014, landSurfaceTempC: 35.4, ambientDeltaC: 0.6, treeCanopyPct: 22.9, imperviousSurfacePct: 65, coolRoofPct: 28, medianIncomeUsd: 66300, population: 18700, elderlyPct: 15.1, asthmaRatePer1k: 9.2, coolingCenterCount: 2 },
  { id: 'nyc-18', cityId: 'nyc', name: 'Forest Hills Gardens', district: 'Queens', fipsCode: '36081073900', lng: -73.844, lat: 40.716, rx: 0.017, ry: 0.014, landSurfaceTempC: 31.9, ambientDeltaC: -2.9, treeCanopyPct: 38.4, imperviousSurfacePct: 46, coolRoofPct: 36, medianIncomeUsd: 114000, population: 13800, elderlyPct: 18.2, asthmaRatePer1k: 5.9, coolingCenterCount: 1 },

  // LOS ANGELES (18 tracts)
  { id: 'la-01', cityId: 'la', name: 'Pacoima / Sun Valley', district: 'East Valley', fipsCode: '06037104105', lng: -118.414, lat: 34.252, rx: 0.028, ry: 0.019, landSurfaceTempC: 44.6, ambientDeltaC: 7.0, treeCanopyPct: 8.1, imperviousSurfacePct: 81, coolRoofPct: 18, medianIncomeUsd: 49200, population: 21800, elderlyPct: 11.7, asthmaRatePer1k: 13.6, coolingCenterCount: 1 },
  { id: 'la-02', cityId: 'la', name: 'Watts / Willowbrook', district: 'South LA', fipsCode: '06037242600', lng: -118.242, lat: 33.942, rx: 0.022, ry: 0.016, landSurfaceTempC: 42.4, ambientDeltaC: 4.8, treeCanopyPct: 9.4, imperviousSurfacePct: 82, coolRoofPct: 20, medianIncomeUsd: 38600, population: 20500, elderlyPct: 10.9, asthmaRatePer1k: 14.8, coolingCenterCount: 2 },
  { id: 'la-03', cityId: 'la', name: 'Boyle Heights / Industrial', district: 'Eastside', fipsCode: '06037204600', lng: -118.208, lat: 34.034, rx: 0.021, ry: 0.016, landSurfaceTempC: 42.9, ambientDeltaC: 5.3, treeCanopyPct: 8.8, imperviousSurfacePct: 86, coolRoofPct: 22, medianIncomeUsd: 43100, population: 19200, elderlyPct: 12.8, asthmaRatePer1k: 14.1, coolingCenterCount: 2 },
  { id: 'la-04', cityId: 'la', name: 'Westlake / MacArthur', district: 'Central LA', fipsCode: '06037208902', lng: -118.278, lat: 34.059, rx: 0.017, ry: 0.014, landSurfaceTempC: 41.8, ambientDeltaC: 4.2, treeCanopyPct: 10.2, imperviousSurfacePct: 88, coolRoofPct: 25, medianIncomeUsd: 39400, population: 23400, elderlyPct: 13.5, asthmaRatePer1k: 13.2, coolingCenterCount: 2 },
  { id: 'la-05', cityId: 'la', name: 'Florence-Firestone', district: 'South LA', fipsCode: '06037535102', lng: -118.245, lat: 33.975, rx: 0.021, ry: 0.015, landSurfaceTempC: 42.1, ambientDeltaC: 4.5, treeCanopyPct: 9.7, imperviousSurfacePct: 84, coolRoofPct: 17, medianIncomeUsd: 44800, population: 22100, elderlyPct: 10.6, asthmaRatePer1k: 13.9, coolingCenterCount: 1 },
  { id: 'la-06', cityId: 'la', name: 'Panorama City North', district: 'Mid-Valley', fipsCode: '06037119340', lng: -118.448, lat: 34.224, rx: 0.025, ry: 0.017, landSurfaceTempC: 43.9, ambientDeltaC: 6.3, treeCanopyPct: 9.9, imperviousSurfacePct: 78, coolRoofPct: 19, medianIncomeUsd: 48500, population: 20900, elderlyPct: 12.2, asthmaRatePer1k: 12.1, coolingCenterCount: 1 },
  { id: 'la-07', cityId: 'la', name: 'Downtown Arts & Freight', district: 'Central LA', fipsCode: '06037206031', lng: -118.238, lat: 34.041, rx: 0.018, ry: 0.014, landSurfaceTempC: 42.7, ambientDeltaC: 5.1, treeCanopyPct: 7.5, imperviousSurfacePct: 92, coolRoofPct: 36, medianIncomeUsd: 58200, population: 13400, elderlyPct: 11.4, asthmaRatePer1k: 11.9, coolingCenterCount: 3 },
  { id: 'la-08', cityId: 'la', name: 'Koreatown Core', district: 'Central LA', fipsCode: '06037212304', lng: -118.301, lat: 34.061, rx: 0.017, ry: 0.014, landSurfaceTempC: 40.9, ambientDeltaC: 3.3, treeCanopyPct: 11.6, imperviousSurfacePct: 85, coolRoofPct: 26, medianIncomeUsd: 51700, population: 24200, elderlyPct: 14.2, asthmaRatePer1k: 10.9, coolingCenterCount: 2 },
  { id: 'la-09', cityId: 'la', name: 'Santa Monica Coastal', district: 'Westside', fipsCode: '06037701902', lng: -118.491, lat: 34.019, rx: 0.024, ry: 0.017, landSurfaceTempC: 29.8, ambientDeltaC: -7.8, treeCanopyPct: 28.4, imperviousSurfacePct: 54, coolRoofPct: 42, medianIncomeUsd: 118900, population: 16400, elderlyPct: 18.1, asthmaRatePer1k: 5.6, coolingCenterCount: 2 },
  { id: 'la-10', cityId: 'la', name: 'Beverly / Holmby Hills', district: 'Westside', fipsCode: '06037262200', lng: -118.426, lat: 34.078, rx: 0.025, ry: 0.017, landSurfaceTempC: 32.4, ambientDeltaC: -5.2, treeCanopyPct: 39.2, imperviousSurfacePct: 36, coolRoofPct: 45, medianIncomeUsd: 158000, population: 11200, elderlyPct: 20.5, asthmaRatePer1k: 4.8, coolingCenterCount: 1 },
  { id: 'la-11', cityId: 'la', name: 'Silver Lake / Echo Park', district: 'Eastside', fipsCode: '06037195710', lng: -118.266, lat: 34.086, rx: 0.020, ry: 0.015, landSurfaceTempC: 37.2, ambientDeltaC: -0.4, treeCanopyPct: 24.5, imperviousSurfacePct: 58, coolRoofPct: 31, medianIncomeUsd: 88400, population: 15700, elderlyPct: 12.9, asthmaRatePer1k: 7.4, coolingCenterCount: 1 },
  { id: 'la-12', cityId: 'la', name: 'Van Nuys Civic Center', district: 'Mid-Valley', fipsCode: '06037127520', lng: -118.449, lat: 34.186, rx: 0.024, ry: 0.017, landSurfaceTempC: 42.3, ambientDeltaC: 4.7, treeCanopyPct: 12.4, imperviousSurfacePct: 79, coolRoofPct: 23, medianIncomeUsd: 54600, population: 18900, elderlyPct: 13.1, asthmaRatePer1k: 11.3, coolingCenterCount: 2 },
  { id: 'la-13', cityId: 'la', name: 'Leimert Park / Crenshaw', district: 'South LA', fipsCode: '06037234200', lng: -118.332, lat: 34.009, rx: 0.022, ry: 0.016, landSurfaceTempC: 38.4, ambientDeltaC: 0.8, treeCanopyPct: 18.6, imperviousSurfacePct: 68, coolRoofPct: 24, medianIncomeUsd: 62100, population: 16800, elderlyPct: 17.6, asthmaRatePer1k: 10.4, coolingCenterCount: 2 },
  { id: 'la-14', cityId: 'la', name: 'Lincoln Heights', district: 'Eastside', fipsCode: '06037199800', lng: -118.211, lat: 34.072, rx: 0.020, ry: 0.015, landSurfaceTempC: 40.4, ambientDeltaC: 2.8, treeCanopyPct: 14.3, imperviousSurfacePct: 74, coolRoofPct: 21, medianIncomeUsd: 52900, population: 15900, elderlyPct: 14.5, asthmaRatePer1k: 11.7, coolingCenterCount: 1 },
  { id: 'la-15', cityId: 'la', name: 'Wilmington Harbor Edge', district: 'Harbor', fipsCode: '06037294701', lng: -118.262, lat: 33.788, rx: 0.024, ry: 0.017, landSurfaceTempC: 36.9, ambientDeltaC: -0.7, treeCanopyPct: 11.1, imperviousSurfacePct: 83, coolRoofPct: 24, medianIncomeUsd: 53400, population: 17600, elderlyPct: 11.2, asthmaRatePer1k: 13.4, coolingCenterCount: 1 },
  { id: 'la-16', cityId: 'la', name: 'Canoga Park West', district: 'West Valley', fipsCode: '06037134520', lng: -118.598, lat: 34.205, rx: 0.026, ry: 0.018, landSurfaceTempC: 43.1, ambientDeltaC: 5.5, treeCanopyPct: 13.2, imperviousSurfacePct: 75, coolRoofPct: 20, medianIncomeUsd: 61800, population: 18300, elderlyPct: 13.8, asthmaRatePer1k: 10.6, coolingCenterCount: 1 },
  { id: 'la-17', cityId: 'la', name: 'Culver / Palms', district: 'Westside', fipsCode: '06037270200', lng: -118.404, lat: 34.021, rx: 0.022, ry: 0.016, landSurfaceTempC: 34.2, ambientDeltaC: -3.4, treeCanopyPct: 23.1, imperviousSurfacePct: 62, coolRoofPct: 33, medianIncomeUsd: 98700, population: 15200, elderlyPct: 14.0, asthmaRatePer1k: 6.8, coolingCenterCount: 2 },
  { id: 'la-18', cityId: 'la', name: 'Pasadena Arroyo Border', district: 'Northeast', fipsCode: '06037181000', lng: -118.174, lat: 34.129, rx: 0.024, ry: 0.017, landSurfaceTempC: 36.1, ambientDeltaC: -1.5, treeCanopyPct: 31.4, imperviousSurfacePct: 50, coolRoofPct: 34, medianIncomeUsd: 94200, population: 14100, elderlyPct: 16.7, asthmaRatePer1k: 7.2, coolingCenterCount: 2 },
];

const cityBaselineMap = new Map(
  SEED_CITIES.map((city) => [city.id, city.baselineMeanTempC]),
);

export const SEED_TRACTS: NeighborhoodTract[] = RAW_TRACT_SEEDS.map(
  (raw, index) => {
    const cityBaselineTempC = cityBaselineMap.get(raw.cityId) ?? 38;
    const hvi = computeHeatVulnerabilityIndex({
      landSurfaceTempC: raw.landSurfaceTempC,
      cityBaselineTempC,
      treeCanopyPct: raw.treeCanopyPct,
      imperviousSurfacePct: raw.imperviousSurfacePct,
      medianIncomeUsd: raw.medianIncomeUsd,
      elderlyPct: raw.elderlyPct,
      asthmaRatePer1k: raw.asthmaRatePer1k,
      coolingCenterCount: raw.coolingCenterCount,
    });

    return {
      id: raw.id,
      cityId: raw.cityId,
      name: raw.name,
      district: raw.district,
      fipsCode: raw.fipsCode,
      centroid: [raw.lng, raw.lat],
      polygon: createOrganicTractPolygon(
        raw.lng,
        raw.lat,
        raw.rx,
        raw.ry,
        index + 1,
      ),
      landSurfaceTempC: raw.landSurfaceTempC,
      ambientDeltaC: raw.ambientDeltaC,
      treeCanopyPct: raw.treeCanopyPct,
      imperviousSurfacePct: raw.imperviousSurfacePct,
      coolRoofPct: raw.coolRoofPct,
      medianIncomeUsd: raw.medianIncomeUsd,
      population: raw.population,
      elderlyPct: raw.elderlyPct,
      asthmaRatePer1k: raw.asthmaRatePer1k,
      coolingCenterCount: raw.coolingCenterCount,
      heatVulnerabilityIndex: hvi,
      equityPriorityTier: classifyEquityTier(hvi),
    };
  },
);

export const SEED_SENSORS: SensorNode[] = [
  // Phoenix
  { id: 'sen-phx-1', cityId: 'phoenix', tractId: 'phx-01', label: 'Edison Park Shade Node', sensorType: 'community_iot', lat: 33.411, lng: -112.065, currentTempC: 44.8, humidityPct: 16, status: 'active', installedBy: 'South Phoenix Heat Watch', lastReadingAt: '2026-12-05T13:30:00Z' },
  { id: 'sen-phx-2', cityId: 'phoenix', tractId: 'phx-02', label: 'Maryvale Bus Shelter 19', sensorType: 'community_iot', lat: 33.488, lng: -112.164, currentTempC: 45.2, humidityPct: 15, status: 'active', installedBy: 'West Valley Civic Lab', lastReadingAt: '2026-12-05T13:28:00Z' },
  { id: 'sen-phx-3', cityId: 'phoenix', tractId: 'phx-03', label: 'Central Station Plaza', sensorType: 'municipal_station', lat: 33.433, lng: -112.076, currentTempC: 45.6, humidityPct: 14, status: 'active', installedBy: 'Phoenix Office of Heat Response', lastReadingAt: '2026-12-05T13:32:00Z' },
  { id: 'sen-phx-4', cityId: 'phoenix', tractId: 'phx-05', label: 'Buckeye Rd Freight Gate', sensorType: 'community_iot', lat: 33.429, lng: -112.138, currentTempC: 46.1, humidityPct: 13, status: 'active', installedBy: 'Estrella Neighbors Coalition', lastReadingAt: '2026-12-05T13:25:00Z' },
  { id: 'sen-phx-5', cityId: 'phoenix', tractId: 'phx-08', label: 'Encanto Lagoon Canopy', sensorType: 'municipal_station', lat: 33.475, lng: -112.061, currentTempC: 39.4, humidityPct: 23, status: 'active', installedBy: 'Phoenix Parks & Forestry', lastReadingAt: '2026-12-05T13:31:00Z' },
  { id: 'sen-phx-6', cityId: 'phoenix', tractId: 'phx-10', label: 'Arcadia Canal Trailhead', sensorType: 'community_iot', lat: 33.497, lng: -111.985, currentTempC: 38.2, humidityPct: 24, status: 'active', installedBy: 'ASU Urban Climate Group', lastReadingAt: '2026-12-05T13:29:00Z' },
  { id: 'sen-phx-7', cityId: 'phoenix', tractId: 'phx-15', label: 'Glendale Light Rail Stop', sensorType: 'community_iot', lat: 33.539, lng: -112.145, currentTempC: 44.1, humidityPct: 17, status: 'maintenance', installedBy: 'Alhambra Transit Stewards', lastReadingAt: '2026-12-05T11:45:00Z' },
  { id: 'sen-phx-8', cityId: 'phoenix', tractId: 'phx-07', label: 'City Hall Microclimate Mast', sensorType: 'municipal_station', lat: 33.449, lng: -112.077, currentTempC: 43.9, humidityPct: 16, status: 'active', installedBy: 'Phoenix Office of Heat Response', lastReadingAt: '2026-12-05T13:34:00Z' },

  // NYC
  { id: 'sen-nyc-1', cityId: 'nyc', tractId: 'nyc-01', label: 'Hunts Point Produce Pier', sensorType: 'community_iot', lat: 40.811, lng: -73.892, currentTempC: 37.9, humidityPct: 58, status: 'active', installedBy: 'South Bronx Unite', lastReadingAt: '2026-12-05T13:31:00Z' },
  { id: 'sen-nyc-2', cityId: 'nyc', tractId: 'nyc-02', label: 'E 116th St Transit Plaza', sensorType: 'community_iot', lat: 40.798, lng: -73.939, currentTempC: 36.8, humidityPct: 60, status: 'active', installedBy: 'WE ACT Climate Monitors', lastReadingAt: '2026-12-05T13:30:00Z' },
  { id: 'sen-nyc-3', cityId: 'nyc', tractId: 'nyc-03', label: 'Pitkin Ave Senior Courtyard', sensorType: 'community_iot', lat: 40.665, lng: -73.910, currentTempC: 37.4, humidityPct: 59, status: 'active', installedBy: 'Brownsville Green Alliance', lastReadingAt: '2026-12-05T13:27:00Z' },
  { id: 'sen-nyc-4', cityId: 'nyc', tractId: 'nyc-04', label: 'Junction Blvd Schoolyard', sensorType: 'municipal_station', lat: 40.746, lng: -73.866, currentTempC: 36.4, humidityPct: 61, status: 'active', installedBy: 'NYC Mayor Climate Office', lastReadingAt: '2026-12-05T13:33:00Z' },
  { id: 'sen-nyc-5', cityId: 'nyc', tractId: 'nyc-06', label: 'Confucius Plaza Canopy', sensorType: 'community_iot', lat: 40.714, lng: -73.996, currentTempC: 36.1, humidityPct: 62, status: 'active', installedBy: 'Lower East Side Ecology', lastReadingAt: '2026-12-05T13:28:00Z' },
  { id: 'sen-nyc-6', cityId: 'nyc', tractId: 'nyc-08', label: 'Central Park West Edge', sensorType: 'municipal_station', lat: 40.784, lng: -73.972, currentTempC: 30.8, humidityPct: 64, status: 'active', installedBy: 'NYC Parks Telemetry', lastReadingAt: '2026-12-05T13:34:00Z' },
  { id: 'sen-nyc-7', cityId: 'nyc', tractId: 'nyc-11', label: 'Myrtle-Wyckoff Concrete Hub', sensorType: 'community_iot', lat: 40.699, lng: -73.916, currentTempC: 36.9, humidityPct: 57, status: 'active', installedBy: 'Bushwick Mutual Aid', lastReadingAt: '2026-12-05T13:22:00Z' },
  { id: 'sen-nyc-8', cityId: 'nyc', tractId: 'nyc-13', label: 'Fordham Rd Bus Lane Node', sensorType: 'community_iot', lat: 40.855, lng: -73.896, currentTempC: 36.3, humidityPct: 58, status: 'maintenance', installedBy: 'Bronx Canopy Collective', lastReadingAt: '2026-12-05T10:15:00Z' },

  // LA
  { id: 'sen-la-1', cityId: 'la', tractId: 'la-01', label: 'Pacoima Wash Solar Array', sensorType: 'community_iot', lat: 34.253, lng: -118.412, currentTempC: 41.8, humidityPct: 24, status: 'active', installedBy: 'Pacoima Beautiful', lastReadingAt: '2026-12-05T13:31:00Z' },
  { id: 'sen-la-2', cityId: 'la', tractId: 'la-02', label: 'Watts Towers Transit Node', sensorType: 'community_iot', lat: 33.941, lng: -118.241, currentTempC: 39.7, humidityPct: 33, status: 'active', installedBy: 'South LA Climate Lab', lastReadingAt: '2026-12-05T13:29:00Z' },
  { id: 'sen-la-3', cityId: 'la', tractId: 'la-03', label: 'Mariachi Plaza Metro Deck', sensorType: 'municipal_station', lat: 34.036, lng: -118.209, currentTempC: 40.3, humidityPct: 29, status: 'active', installedBy: 'LA Heat Officer Network', lastReadingAt: '2026-12-05T13:32:00Z' },
  { id: 'sen-la-4', cityId: 'la', tractId: 'la-04', label: 'MacArthur Park South Curb', sensorType: 'community_iot', lat: 34.058, lng: -118.277, currentTempC: 39.1, humidityPct: 31, status: 'active', installedBy: 'Westlake Tenant Union', lastReadingAt: '2026-12-05T13:26:00Z' },
  { id: 'sen-la-5', cityId: 'la', tractId: 'la-06', label: 'Van Nuys Blvd Shade Audit', sensorType: 'community_iot', lat: 34.222, lng: -118.446, currentTempC: 41.1, humidityPct: 25, status: 'active', installedBy: 'Valley Cooling Coalition', lastReadingAt: '2026-12-05T13:30:00Z' },
  { id: 'sen-la-6', cityId: 'la', tractId: 'la-09', label: 'Ocean Ave Sea Breeze Mast', sensorType: 'municipal_station', lat: 34.018, lng: -118.493, currentTempC: 27.6, humidityPct: 68, status: 'active', installedBy: 'Santa Monica Climate', lastReadingAt: '2026-12-05T13:34:00Z' },
  { id: 'sen-la-7', cityId: 'la', tractId: 'la-11', label: 'Silver Lake Reservoir Path', sensorType: 'community_iot', lat: 34.088, lng: -118.265, currentTempC: 35.1, humidityPct: 36, status: 'active', installedBy: 'Eastside Canopy Project', lastReadingAt: '2026-12-05T13:28:00Z' },
  { id: 'sen-la-8', cityId: 'la', tractId: 'la-15', label: 'Wilmington Dockside Fence', sensorType: 'community_iot', lat: 33.789, lng: -118.260, currentTempC: 34.4, humidityPct: 52, status: 'maintenance', installedBy: 'Harbor Community Health', lastReadingAt: '2026-12-05T11:10:00Z' },
];

export const SEED_REPORTS: CitizenReport[] = [
  { id: 'rep-phx-1', cityId: 'phoenix', tractId: 'phx-03', neighborhood: 'Central City South', lat: 33.430, lng: -112.079, severity: 'extreme', surfaceContext: 'transit_stop', ambientEstimateC: 46.5, description: 'Uncovered southbound bus bench on 7th Ave radiating intense asphalt heat; commuters standing behind utility pole for narrow shade.', reporterRole: 'resident', reportedAt: '2026-12-05T12:48:00Z' },
  { id: 'rep-phx-2', cityId: 'phoenix', tractId: 'phx-01', neighborhood: 'South Phoenix / Edison', lat: 33.408, lng: -112.069, severity: 'extreme', surfaceContext: 'park_deficit', ambientEstimateC: 45.8, description: 'Elementary school crosswalk has zero mature tree canopy along a 400-meter stretch of blacktop.', reporterRole: 'community_org', reportedAt: '2026-12-05T12:15:00Z' },
  { id: 'rep-phx-3', cityId: 'phoenix', tractId: 'phx-02', neighborhood: 'Maryvale West', lat: 33.485, lng: -112.169, severity: 'high', surfaceContext: 'apartment_no_ac', ambientEstimateC: 44.2, description: 'Evaporative cooler failing in 32-unit complex during peak humidity; shaded hydration station needed on 59th Ave.', reporterRole: 'community_org', reportedAt: '2026-12-05T11:40:00Z' },
  { id: 'rep-phx-4', cityId: 'phoenix', tractId: 'phx-05', neighborhood: 'Estrella Industrial Corridor', lat: 33.427, lng: -112.144, severity: 'extreme', surfaceContext: 'asphalt', ambientEstimateC: 47.0, description: 'Warehouse loading apron retaining heat well past sunset; surface IR thermometer read 61°C at 13:00.', reporterRole: 'researcher', reportedAt: '2026-12-05T13:05:00Z' },
  { id: 'rep-phx-5', cityId: 'phoenix', tractId: 'phx-04', neighborhood: 'Garfield / Eastlake', lat: 33.453, lng: -112.052, severity: 'moderate', surfaceContext: 'asphalt', ambientEstimateC: 42.9, description: 'New cool-seal strip lowered mid-block pavement glare noticeably compared to adjacent untreated avenue.', reporterRole: 'resident', reportedAt: '2026-12-05T10:50:00Z' },
  { id: 'rep-phx-6', cityId: 'phoenix', tractId: 'phx-15', neighborhood: 'Glendale Ave Corridor', lat: 33.537, lng: -112.150, severity: 'high', surfaceContext: 'transit_stop', ambientEstimateC: 44.9, description: 'Drinking fountain next to transit stop out of service while afternoon winds hit 45°C.', reporterRole: 'resident', reportedAt: '2026-12-05T12:30:00Z' },

  { id: 'rep-nyc-1', cityId: 'nyc', tractId: 'nyc-01', neighborhood: 'Mott Haven / Hunts Point', lat: 40.813, lng: -73.897, severity: 'extreme', surfaceContext: 'asphalt', ambientEstimateC: 38.6, description: 'Diesel truck staging corridor along Bruckner Blvd traps stagnant humid heat with minimal street trees.', reporterRole: 'community_org', reportedAt: '2026-12-05T12:55:00Z' },
  { id: 'rep-nyc-2', cityId: 'nyc', tractId: 'nyc-02', neighborhood: 'East Harlem North', lat: 40.800, lng: -73.937, severity: 'high', surfaceContext: 'apartment_no_ac', ambientEstimateC: 37.1, description: 'Top-floor brick walk-up units recording indoor temperatures 4°C above street shade; senior residents requesting cooling center shuttle.', reporterRole: 'resident', reportedAt: '2026-12-05T12:10:00Z' },
  { id: 'rep-nyc-3', cityId: 'nyc', tractId: 'nyc-03', neighborhood: 'Brownsville Central', lat: 40.662, lng: -73.913, severity: 'high', surfaceContext: 'park_deficit', ambientEstimateC: 37.8, description: 'Asphalt playground surface blistering without misting spray cap activated; nearest shaded plaza is four blocks east.', reporterRole: 'resident', reportedAt: '2026-12-05T11:52:00Z' },
  { id: 'rep-nyc-4', cityId: 'nyc', tractId: 'nyc-06', neighborhood: 'Chinatown / Two Bridges', lat: 40.712, lng: -73.993, severity: 'high', surfaceContext: 'transit_stop', ambientEstimateC: 36.9, description: 'Elderly shoppers waiting at East Broadway bus stop with zero awning coverage.', reporterRole: 'community_org', reportedAt: '2026-12-05T11:20:00Z' },
  { id: 'rep-nyc-5', cityId: 'nyc', tractId: 'nyc-04', neighborhood: 'Corona / Elmhurst', lat: 40.743, lng: -73.862, severity: 'moderate', surfaceContext: 'asphalt', ambientEstimateC: 36.2, description: 'Elevated subway viaduct casts welcome midday shade, though adjacent Roosevelt Ave sidewalk remains very warm.', reporterRole: 'researcher', reportedAt: '2026-12-05T10:35:00Z' },
  { id: 'rep-nyc-6', cityId: 'nyc', tractId: 'nyc-11', neighborhood: 'Bushwick / Myrtle', lat: 40.698, lng: -73.921, severity: 'high', surfaceContext: 'park_deficit', ambientEstimateC: 37.2, description: 'Five consecutive tree pits on Knickerbocker Ave are empty or paved over.', reporterRole: 'resident', reportedAt: '2026-12-05T12:40:00Z' },

  { id: 'rep-la-1', cityId: 'la', tractId: 'la-01', neighborhood: 'Pacoima / Sun Valley', lat: 34.251, lng: -118.416, severity: 'extreme', surfaceContext: 'transit_stop', ambientEstimateC: 42.4, description: 'Laurel Canyon Blvd bus bench exposed directly to afternoon sun; "La Sombrita" style shade canopy urgently requested.', reporterRole: 'community_org', reportedAt: '2026-12-05T13:12:00Z' },
  { id: 'rep-la-2', cityId: 'la', tractId: 'la-03', neighborhood: 'Boyle Heights / Industrial', lat: 34.033, lng: -118.206, severity: 'extreme', surfaceContext: 'asphalt', ambientEstimateC: 41.9, description: 'Dark-roofed rail-adjacent warehouses driving intense localized thermal plume along Olympic Blvd.', reporterRole: 'researcher', reportedAt: '2026-12-05T12:42:00Z' },
  { id: 'rep-la-3', cityId: 'la', tractId: 'la-02', neighborhood: 'Watts / Willowbrook', lat: 33.943, lng: -118.244, severity: 'high', surfaceContext: 'park_deficit', ambientEstimateC: 40.1, description: 'Community recreation yard needs shade sails over bleachers before youth evening sports.', reporterRole: 'resident', reportedAt: '2026-12-05T11:58:00Z' },
  { id: 'rep-la-4', cityId: 'la', tractId: 'la-04', neighborhood: 'Westlake / MacArthur', lat: 34.060, lng: -118.280, severity: 'high', surfaceContext: 'apartment_no_ac', ambientEstimateC: 39.5, description: 'Historic SRO buildings lacking central cooling; mobile hydration kiosk requested near Alvarado St.', reporterRole: 'community_org', reportedAt: '2026-12-05T12:18:00Z' },
  { id: 'rep-la-5', cityId: 'la', tractId: 'la-06', neighborhood: 'Panorama City North', lat: 34.225, lng: -118.450, severity: 'extreme', surfaceContext: 'asphalt', ambientEstimateC: 41.6, description: 'Strip-mall parking lot expanse with zero bioswales or shade trees radiating intense heat onto adjacent apartments.', reporterRole: 'resident', reportedAt: '2026-12-05T13:01:00Z' },
  { id: 'rep-la-6', cityId: 'la', tractId: 'la-12', neighborhood: 'Van Nuys Civic Center', lat: 34.185, lng: -118.447, severity: 'moderate', surfaceContext: 'transit_stop', ambientEstimateC: 39.2, description: 'G-Line platform misting station operating well, reducing perceived heat noticeably.', reporterRole: 'resident', reportedAt: '2026-12-05T11:05:00Z' },
];

export const CITY_CARTOGRAPHY_FEATURES: Record<CityId, CivicCartographyFeature[]> = {
  phoenix: [
    { kind: 'water', name: 'Salt River Channel', coordinates: [[[-112.22, 33.402], [-112.14, 33.408], [-112.07, 33.415], [-111.98, 33.426], [-111.95, 33.434], [-111.95, 33.425], [-112.07, 33.406], [-112.22, 33.394], [-112.22, 33.402]]] },
    { kind: 'park', name: 'South Mountain Preserve', coordinates: [[[-112.11, 33.356], [-112.01, 33.356], [-112.01, 33.332], [-112.11, 33.332], [-112.11, 33.356]]] },
    { kind: 'park', name: 'Encanto Park', coordinates: [[[-112.092, 33.479], [-112.078, 33.479], [-112.078, 33.469], [-112.092, 33.469], [-112.092, 33.479]]] },
    { kind: 'park', name: 'Papago Park', coordinates: [[[-111.964, 33.464], [-111.942, 33.464], [-111.942, 33.446], [-111.964, 33.446], [-111.964, 33.464]]] },
    { kind: 'corridor', name: 'I-10 Papago Freeway', coordinates: [[[-112.22, 33.462], [-112.075, 33.462], [-112.02, 33.442], [-111.96, 33.39], [-111.96, 33.387], [-112.02, 33.439], [-112.075, 33.459], [-112.22, 33.459], [-112.22, 33.462]]] },
    { kind: 'corridor', name: 'Central Ave Light Rail', coordinates: [[[-112.075, 33.575], [-112.072, 33.575], [-112.072, 33.385], [-112.075, 33.385], [-112.075, 33.575]]] },
  ],
  nyc: [
    { kind: 'water', name: 'Hudson River', coordinates: [[[-74.035, 40.87], [-73.955, 40.87], [-74.018, 40.68], [-74.045, 40.68], [-74.035, 40.87]]] },
    { kind: 'water', name: 'East River', coordinates: [[[-73.962, 40.805], [-73.942, 40.802], [-73.968, 40.715], [-74.012, 40.695], [-74.018, 40.703], [-73.974, 40.722], [-73.954, 40.798], [-73.962, 40.805]]] },
    { kind: 'park', name: 'Central Park', coordinates: [[[-73.981, 40.800], [-73.949, 40.800], [-73.958, 40.764], [-73.981, 40.768], [-73.981, 40.800]]] },
    { kind: 'park', name: 'Prospect Park', coordinates: [[[-73.974, 40.673], [-73.960, 40.670], [-73.962, 40.651], [-73.978, 40.654], [-73.974, 40.673]]] },
    { kind: 'park', name: 'Flushing Meadows', coordinates: [[[-73.854, 40.755], [-73.835, 40.755], [-73.835, 40.725], [-73.854, 40.725], [-73.854, 40.755]]] },
    { kind: 'corridor', name: 'BQE / Queens Midtown', coordinates: [[[-74.012, 40.642], [-73.955, 40.725], [-73.875, 40.752], [-73.875, 40.749], [-73.952, 40.722], [-74.009, 40.640], [-74.012, 40.642]]] },
  ],
  la: [
    { kind: 'water', name: 'Pacific Coastline', coordinates: [[[-118.56, 34.04], [-118.498, 34.012], [-118.45, 33.94], [-118.41, 33.85], [-118.56, 33.85], [-118.56, 34.04]]] },
    { kind: 'water', name: 'LA River Corridor', coordinates: [[[-118.45, 34.162], [-118.28, 34.142], [-118.225, 34.062], [-118.202, 33.98], [-118.206, 33.98], [-118.229, 34.062], [-118.284, 34.139], [-118.45, 34.159], [-118.45, 34.162]]] },
    { kind: 'park', name: 'Griffith Park', coordinates: [[[-118.325, 34.152], [-118.275, 34.152], [-118.275, 34.115], [-118.325, 34.115], [-118.325, 34.152]]] },
    { kind: 'park', name: 'Kenneth Hahn State Park', coordinates: [[[-118.375, 34.018], [-118.352, 34.018], [-118.352, 33.998], [-118.375, 33.998], [-118.375, 34.018]]] },
    { kind: 'corridor', name: 'I-10 Santa Monica Freeway', coordinates: [[[-118.495, 34.022], [-118.33, 34.036], [-118.21, 34.032], [-118.21, 34.029], [-118.33, 34.033], [-118.495, 34.019], [-118.495, 34.022]]] },
    { kind: 'corridor', name: 'I-110 Harbor Freeway', coordinates: [[[-118.282, 34.06], [-118.278, 34.06], [-118.282, 33.79], [-118.286, 33.79], [-118.282, 34.06]]] },
  ],
};
