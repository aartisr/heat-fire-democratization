import type {
  EquityPriorityTier,
  NeighborhoodTract,
  ReportSeverity,
  SurfaceContext,
} from '../schemas/heat.ts';

export type TemperatureUnit = 'C' | 'F';

export function convertTemp(tempC: number, unit: TemperatureUnit): number {
  return unit === 'F' ? tempC * 1.8 + 32 : tempC;
}

export function formatTemp(tempC: number, unit: TemperatureUnit): string {
  const val = convertTemp(tempC, unit);
  return `${val.toFixed(1)}°${unit}`;
}

export function formatDeltaTemp(deltaC: number, unit: TemperatureUnit): string {
  const val = unit === 'F' ? deltaC * 1.8 : deltaC;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}°${unit}`;
}

export function formatCurrency(amountUsd: number): string {
  if (amountUsd >= 1_000_000) {
    return `$${(amountUsd / 1_000_000).toFixed(2)}M`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amountUsd);
}

export function formatPopulation(count: number): string {
  return new Intl.NumberFormat('en-US').format(count);
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function tierLabel(tier: EquityPriorityTier): string {
  switch (tier) {
    case 'critical':
      return 'Critical Priority';
    case 'elevated':
      return 'Elevated Heat';
    case 'moderate':
      return 'Moderate Risk';
    case 'nominal':
      return 'Nominal Baseline';
  }
}

export function tierTextClass(tier: EquityPriorityTier): string {
  switch (tier) {
    case 'critical':
      return 'text-red-700 font-semibold';
    case 'elevated':
      return 'text-amber-700 font-semibold';
    case 'moderate':
      return 'text-slate-700 font-medium';
    case 'nominal':
      return 'text-teal-700 font-medium';
  }
}

export function severityLabel(severity: ReportSeverity): string {
  switch (severity) {
    case 'extreme':
      return 'Extreme Heat';
    case 'high':
      return 'High Heat';
    case 'moderate':
      return 'Moderate Heat';
  }
}

export function severityTextClass(severity: ReportSeverity): string {
  switch (severity) {
    case 'extreme':
      return 'text-red-700 font-semibold';
    case 'high':
      return 'text-amber-700 font-semibold';
    case 'moderate':
      return 'text-sky-700 font-medium';
  }
}

export function surfaceContextLabel(context: SurfaceContext): string {
  switch (context) {
    case 'asphalt':
      return 'Exposed Asphalt';
    case 'transit_stop':
      return 'Unshaded Transit Stop';
    case 'apartment_no_ac':
      return 'Housing Cooling Deficit';
    case 'park_deficit':
      return 'Park / Shade Deficit';
  }
}

export function exportTractsToCsv(
  tracts: NeighborhoodTract[],
  cityName: string,
): void {
  const headers = [
    'Tract ID',
    'Neighborhood',
    'District',
    'FIPS',
    'Land Surface Temp (C)',
    'Ambient Delta (C)',
    'Tree Canopy (%)',
    'Impervious (%)',
    'Cool Roof (%)',
    'Median Income (USD)',
    'Population',
    'Elderly (%)',
    'Asthma per 1k',
    'Cooling Centers',
    'HVI Score',
    'Equity Priority Tier',
  ];

  const escape = (val: string | number) => {
    const str = String(val);
    return str.includes(',') || str.includes('"')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  const rows = tracts.map((t) =>
    [
      t.id,
      t.name,
      t.district,
      t.fipsCode,
      t.landSurfaceTempC,
      t.ambientDeltaC,
      t.treeCanopyPct,
      t.imperviousSurfacePct,
      t.coolRoofPct,
      t.medianIncomeUsd,
      t.population,
      t.elderlyPct,
      t.asthmaRatePer1k,
      t.coolingCenterCount,
      t.heatVulnerabilityIndex,
      t.equityPriorityTier,
    ]
      .map(escape)
      .join(','),
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${cityName.toLowerCase().replace(/\s+/g, '-')}-heat-equity.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
