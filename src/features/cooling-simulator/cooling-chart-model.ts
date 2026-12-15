import type { TemperatureUnit } from '../../shared/lib/format.ts';
import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export interface NeighborhoodCoolingBarData {
  tractId: string;
  name: string;
  district: string;
  baselineTempC: number;
  projectedTempC: number;
  tempDropC: number;
  baselineCanopyPct: number;
  projectedCanopyPct: number;
  heatVulnerabilityIndex: number;
  equityPriorityTier: NeighborhoodTract['equityPriorityTier'];
  population: number;
}

export interface ChartPointerPosition {
  clientX: number;
  clientY: number;
}

export interface ChartContainerRect {
  left: number;
  top: number;
}

export interface CoolingTooltipState {
  item: NeighborhoodCoolingBarData;
  x: number;
  y: number;
}

export function getCoolingTooltipPosition(
  pointer: ChartPointerPosition,
  container: ChartContainerRect,
): { x: number; y: number } {
  return {
    x: pointer.clientX - container.left,
    y: pointer.clientY - container.top,
  };
}

export function buildCoolingTooltipState(
  item: NeighborhoodCoolingBarData,
  pointer: ChartPointerPosition,
  container: ChartContainerRect,
): CoolingTooltipState {
  return {
    item,
    ...getCoolingTooltipPosition(pointer, container),
  };
}

export function getCoolingTooltipMaxLeft(containerWidth: number): number {
  return Math.max(16, containerWidth - 280);
}

export function convertCoolingTemperature(valueC: number, unit: TemperatureUnit) {
  return unit === 'F' ? (valueC * 9) / 5 + 32 : valueC;
}

export function convertCoolingDrop(valueC: number, unit: TemperatureUnit) {
  return unit === 'F' ? valueC * 1.8 : valueC;
}

export function getCoolingChartAnimationDuration(prefersReducedMotion: boolean): number {
  return prefersReducedMotion ? 0 : 260;
}

export function getCoolingBarStroke(args: {
  tractId: string;
  selectedTractId?: string | null;
  hoveredTractId?: string | null;
  critical: boolean;
}): string {
  if (args.tractId === args.selectedTractId || args.tractId === args.hoveredTractId) return '#1D4ED8';
  return args.critical ? '#047857' : 'transparent';
}

export function getCoolingBarStrokeWidth(args: {
  tractId: string;
  selectedTractId?: string | null;
  hoveredTractId?: string | null;
}): number {
  if (args.tractId === args.selectedTractId) return 2.5;
  if (args.tractId === args.hoveredTractId) return 1.5;
  return 0.5;
}

export function formatCoolingBarLabel(tempDropC: number, unit: TemperatureUnit): string {
  return `-${convertCoolingDrop(tempDropC, unit).toFixed(1)}°`;
}

export function buildCoolingChartA11ySummary(args: {
  count: number;
  comparisonMode: boolean;
  temperatureUnit: TemperatureUnit;
  selectedTractId?: string | null;
}): string {
  const mode = args.comparisonMode
    ? `baseline and projected surface temperatures in °${args.temperatureUnit}`
    : `projected cooling reduction in °${args.temperatureUnit}`;
  const selection = args.selectedTractId
    ? ` Selected neighborhood: ${args.selectedTractId}.`
    : ' No neighborhood is selected.';
  return `Neighborhood cooling chart showing ${args.count} neighborhoods with ${mode}.${selection}`;
}

export type CoolingChartKeyboardAction = 'select' | 'previous' | 'next' | 'clear' | null;

export function getCoolingChartKeyboardAction(key: string): CoolingChartKeyboardAction {
  if (key === 'Enter' || key === ' ') return 'select';
  if (key === 'ArrowLeft' || key === 'ArrowUp') return 'previous';
  if (key === 'ArrowRight' || key === 'ArrowDown') return 'next';
  if (key === 'Escape') return 'clear';
  return null;
}

export function buildCoolingChartLayout({ data, width, height, comparisonMode, temperatureUnit }: { data: NeighborhoodCoolingBarData[]; width: number; height: number; comparisonMode: boolean; temperatureUnit: TemperatureUnit }) {
  const margin = { top: 32, right: 28, bottom: comparisonMode ? 82 : 74, left: 66 };
  const innerWidth = Math.max(100, width - margin.left - margin.right);
  const innerHeight = Math.max(100, height - margin.top - margin.bottom);
  const values = data.map((item) => comparisonMode
    ? Math.max(convertCoolingTemperature(item.baselineTempC, temperatureUnit), convertCoolingTemperature(item.projectedTempC, temperatureUnit))
    : convertCoolingDrop(item.tempDropC, temperatureUnit));
  const maxValue = Math.max(...values, 3.5);
  const minValue = comparisonMode
    ? Math.max(0, Math.floor((Math.min(...data.map((item) => convertCoolingTemperature(item.projectedTempC, temperatureUnit)), 20) - 2)))
    : 0;
  return { margin, innerWidth, innerHeight, minValue, maxValue: Math.max(minValue + 1, maxValue * (comparisonMode ? 1.06 : 1.15)) };
}
