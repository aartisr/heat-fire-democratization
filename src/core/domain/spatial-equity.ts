import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export function computePearsonCorrelation(
  xs: number[],
  ys: number[],
): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denominator = Math.sqrt(denX * denY);
  if (denominator === 0) return 0;
  return Math.round((num / denominator) * 100) / 100;
}

export function rankTractsByEquityPriority(
  tracts: NeighborhoodTract[],
): NeighborhoodTract[] {
  return [...tracts].sort(
    (a, b) => b.heatVulnerabilityIndex - a.heatVulnerabilityIndex,
  );
}
