export function normalizeBearing(degrees: number) {
  return (degrees % 360 + 360) % 360;
}

export function getHeadingLabel(degrees: number) {
  const normalized = normalizeBearing(degrees);
  if (normalized >= 337.5 || normalized < 22.5) return 'N';
  if (normalized < 67.5) return 'NE';
  if (normalized < 112.5) return 'E';
  if (normalized < 157.5) return 'SE';
  if (normalized < 202.5) return 'S';
  if (normalized < 247.5) return 'SW';
  if (normalized < 292.5) return 'W';
  return 'NW';
}

export function isMapRotated(bearing: number, pitch: number) {
  return Math.abs(bearing) > 1 || pitch > 5;
}

export function isMap3D(pitch: number) {
  return pitch > 10;
}
