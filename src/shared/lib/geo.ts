import type { Geometry } from 'geojson';

export type GeoBounds = [[number, number], [number, number]];

/** Returns southwest/northeast bounds for any GeoJSON geometry. */
export function geometryBounds(geometry: Geometry): GeoBounds | null {
  const coordinates: Array<[number, number]> = [];
  const collect = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      coordinates.push([value[0], value[1]]);
      return;
    }
    value.forEach(collect);
  };

  if (geometry.type === 'GeometryCollection') {
    geometry.geometries.forEach((child) => {
      const childBounds = geometryBounds(child);
      if (childBounds) {
        collect(childBounds[0]);
        collect(childBounds[1]);
      }
    });
  } else {
    collect(geometry.coordinates);
  }

  if (!coordinates.length) return null;
  const longitudes = coordinates.map(([longitude]) => longitude);
  const latitudes = coordinates.map(([, latitude]) => latitude);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}
