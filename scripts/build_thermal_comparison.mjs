import fs from 'node:fs/promises';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const cities = ['phoenix', 'nyc', 'la'];

for (const city of cities) {
  const [landsat, ecostress] = await Promise.all([
    fs.readFile(path.join(root, 'public/data/thermal', `${city}.geojson`), 'utf8').then(JSON.parse),
    fs.readFile(path.join(root, 'public/data/ecostress', `${city}.geojson`), 'utf8').then(JSON.parse),
  ]);
  const features = landsat.features.map((feature, index) => {
    const thermal = feature.properties;
    const eco = ecostress.features[index]?.properties ?? {};
    const landsatC = Number(thermal.landsatSurfaceTempC);
    const ecostressC = Number(eco.ecostressSurfaceTempC);
    const hasBoth = Number.isFinite(landsatC) && Number.isFinite(ecostressC);
    const delta = hasBoth ? Math.round((ecostressC - landsatC) * 100) / 100 : null;
    const absoluteDelta = delta == null ? null : Math.abs(delta);
    const status = !hasBoth
      ? 'missing'
      : absoluteDelta <= 2
        ? 'spatially-consistent'
        : absoluteDelta <= 5
          ? 'seasonally-different'
          : 'strongly-different';
    return {
      ...feature,
      properties: {
        GEOID: thermal.GEOID,
        NAME: thermal.NAME,
        landsatSurfaceTempC: Number.isFinite(landsatC) ? landsatC : null,
        ecostressSurfaceTempC: Number.isFinite(ecostressC) ? ecostressC : null,
        thermalDifferenceC: delta,
        thermalAbsoluteDifferenceC: absoluteDelta,
        thermalComparisonStatus: status,
        landsatPixelCount: thermal.landsatPixelCount ?? null,
        ecostressPixelCount: eco.ecostressPixelCount ?? null,
        ecostressLSTErrorC: eco.ecostressLSTErrorC ?? null,
      },
    };
  });
  const output = { type: 'FeatureCollection', features };
  await fs.mkdir(path.join(root, 'public/data/thermal-comparison'), { recursive: true });
  await fs.writeFile(path.join(root, 'public/data/thermal-comparison', `${city}.geojson`), JSON.stringify(output));
  const counts = features.reduce((acc, f) => {
    acc[f.properties.thermalComparisonStatus] += 1;
    return acc;
  }, { 'spatially-consistent': 0, 'seasonally-different': 0, 'strongly-different': 0, missing: 0 });
  await fs.writeFile(path.join(root, 'public/data/thermal-comparison', `${city}.json`), JSON.stringify({
    city,
    definition: 'ECOSTRESS minus Landsat land-surface temperature; seasonal comparison, not same-day validation',
    thresholdsC: { spatiallyConsistent: 2, seasonallyDifferent: 5 },
    counts,
    sources: ['Landsat Collection 2 Level-2 ST_B10', 'NASA ECOSTRESS Collection 2 ECO_L2T_LSTE.002'],
  }, null, 2) + '\n');
}
