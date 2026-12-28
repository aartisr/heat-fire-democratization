import * as d3 from 'd3';
// d3 re-exports transition, but its package is marked side-effect-free. Import
// the module directly so production builds retain its Selection prototype patch.
import 'd3-transition';
import {
  buildCoolingChartLayout,
  formatCoolingBarLabel,
  getCoolingBarStroke,
  getCoolingBarStrokeWidth,
  type NeighborhoodCoolingBarData,
} from './cooling-chart-model.ts';
import type { TemperatureUnit } from '../../shared/lib/format.ts';

export interface CoolingChartRenderContext {
  group: d3.Selection<SVGGElement, unknown, null, undefined>;
  innerHeight: number;
  innerWidth: number;
  xScale: d3.ScaleBand<string>;
  yScale: d3.ScaleLinear<number, number>;
}

export function createCoolingChartRenderContext(args: {
  svgElement: SVGSVGElement;
  data: NeighborhoodCoolingBarData[];
  width: number;
  height: number;
  comparisonMode: boolean;
  temperatureUnit: TemperatureUnit;
}) {
  const {
    svgElement,
    data,
    width,
    height,
    comparisonMode,
    temperatureUnit,
  } = args;
  const svg = d3.select(svgElement);
  svg.selectAll('*').remove();
  const layout = buildCoolingChartLayout({
    data,
    width,
    height,
    comparisonMode,
    temperatureUnit,
  });

  const defs = svg.append('defs');
  appendGradient(defs, 'cooling-bar-gradient', '#0D9488', '#14B8A6', 0.95, 0.8);
  appendGradient(defs, 'critical-bar-gradient', '#0F766E', '#0D9488', 1, 0.85);
  appendGradient(defs, 'baseline-bar-gradient', '#EA580C', '#F59E0B', 0.85, 0.7);

  const group = svg
    .append('g')
    .attr('transform', `translate(${layout.margin.left},${layout.margin.top})`);
  const xScale = d3
    .scaleBand<string>()
    .domain(data.map((item) => item.tractId))
    .range([0, layout.innerWidth])
    .padding(0.24);
  const yScale = d3
    .scaleLinear()
    .domain([layout.minValue, layout.maxValue])
    .nice()
    .range([layout.innerHeight, 0]);

  return {
    group,
    innerHeight: layout.innerHeight,
    innerWidth: layout.innerWidth,
    xScale,
    yScale,
  } satisfies CoolingChartRenderContext;
}

export function renderCoolingChartAxes(
  context: CoolingChartRenderContext,
  args: {
    data: NeighborhoodCoolingBarData[];
    cityMeanDropC: number;
    comparisonMode: boolean;
    temperatureUnit: TemperatureUnit;
    convertDrop: (valueC: number) => number;
    onSelectTract?: (tractId: string) => void;
  },
) {
  const { group, innerHeight, innerWidth, xScale, yScale } = context;
  const { data, cityMeanDropC, comparisonMode, temperatureUnit, convertDrop, onSelectTract } = args;

  group
    .append('g')
    .attr('class', 'grid')
    .selectAll('line')
    .data(yScale.ticks(5))
    .enter()
    .append('line')
    .attr('x1', 0)
    .attr('x2', innerWidth)
    .attr('y1', (value) => yScale(value))
    .attr('y2', (value) => yScale(value))
    .attr('stroke', '#E2E8F0')
    .attr('stroke-dasharray', '2,2');

  const yAxis = d3.axisLeft(yScale).ticks(5).tickFormat((value) => {
    const numericValue = value as number;
    if (comparisonMode) return `${Math.round(numericValue)}°`;
    if (Math.abs(numericValue) < 0.001) return '0.0°';
    return `-${numericValue.toFixed(1)}°`;
  });
  const yAxisGroup = group
    .append('g')
    .attr('class', 'y-axis text-slate-500 font-mono text-[11px]')
    .call(yAxis);
  yAxisGroup.select('.domain').attr('stroke', '#CBD5E1');
  yAxisGroup.selectAll('.tick line').attr('stroke', '#CBD5E1');

  group
    .append('text')
    .attr('transform', 'rotate(-90)')
    .attr('x', -innerHeight / 2)
    .attr('y', -48)
    .attr('text-anchor', 'middle')
    .attr('class', 'fill-slate-500 text-xs font-medium')
    .text(
      comparisonMode
        ? `Surface Temperature (°${temperatureUnit})`
        : `Cooling Reduction ΔT (°${temperatureUnit})`,
    );

  if (!comparisonMode && cityMeanDropC > 0) {
    const meanDropValue = convertDrop(cityMeanDropC);
    const meanY = yScale(meanDropValue);
    group
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', meanY)
      .attr('y2', meanY)
      .attr('stroke', '#0F172A')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4,4');
    group
      .append('text')
      .attr('x', innerWidth - 6)
      .attr('y', meanY - 5)
      .attr('text-anchor', 'end')
      .attr('class', 'fill-slate-800 text-[10px] font-mono font-semibold')
      .text(`City Mean: -${meanDropValue.toFixed(1)}°${temperatureUnit}`);
  }

  const xAxis = d3.axisBottom(xScale).tickFormat((tractId) => {
    const item = data.find((candidate) => candidate.tractId === tractId);
    if (!item) return '';
    const shortName = item.name.split('/')[0].trim();
    return shortName.length > 14 ? `${shortName.slice(0, 12)}…` : shortName;
  });
  const xAxisGroup = group
    .append('g')
    .attr('class', 'x-axis text-slate-600 text-[10px] font-medium')
    .attr('transform', `translate(0,${innerHeight})`)
    .call(xAxis);
  xAxisGroup.select('.domain').attr('stroke', '#CBD5E1');
  xAxisGroup.selectAll('.tick line').attr('stroke', '#CBD5E1');
  xAxisGroup
    .selectAll('.tick text')
    .style('text-anchor', 'end')
    .attr('dx', '-0.5em')
    .attr('dy', '0.4em')
    .attr('transform', 'rotate(-38)')
    .style('cursor', 'pointer')
    .on('click', (_event, tractId) => onSelectTract?.(tractId as string));
}

export function renderCoolingChartBars(
  context: CoolingChartRenderContext,
  args: {
    data: NeighborhoodCoolingBarData[];
    comparisonMode: boolean;
    selectedTractId?: string | null;
    hoveredTractId?: string | null;
    convertDrop: (valueC: number) => number;
    convertTemperature: (valueC: number) => number;
    temperatureUnit: TemperatureUnit;
    animationDuration?: number;
    onHover: (event: MouseEvent, item: NeighborhoodCoolingBarData) => void;
    onLeave: () => void;
    onSelectTract?: (tractId: string) => void;
    onKeyboardAction: (event: KeyboardEvent, item: NeighborhoodCoolingBarData, index: number) => void;
  },
) {
  const { group, innerHeight, xScale, yScale } = context;
  const {
    data,
    comparisonMode,
    selectedTractId,
    hoveredTractId,
    convertDrop,
    convertTemperature,
    temperatureUnit,
    animationDuration = 260,
    onHover,
    onLeave,
    onSelectTract,
    onKeyboardAction,
  } = args;

  if (!comparisonMode) {
    const bars = group
      .selectAll('.bar-group')
      .data(data, (item) => (item as NeighborhoodCoolingBarData).tractId)
      .enter()
      .append('g')
      .attr('class', 'bar-group')
      .attr('transform', (item) => `translate(${xScale(item.tractId) ?? 0},0)`);

    bars
      .append('rect')
      .attr('class', 'cooling-bar')
      .classed('cooling-focus-target', true)
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', (item) => `${item.name}: ${formatCoolingBarLabel(item.tempDropC, temperatureUnit)} projected cooling`)
      .attr('width', xScale.bandwidth())
      .attr('x', 0)
      .attr('y', innerHeight)
      .attr('height', 0)
      .attr('rx', 3)
      .attr('ry', 3)
      .attr('fill', (item) =>
        item.equityPriorityTier === 'critical'
          ? 'url(#critical-bar-gradient)'
          : 'url(#cooling-bar-gradient)',
      )
      .attr('stroke', (item) =>
        getCoolingBarStroke({
          tractId: item.tractId,
          selectedTractId,
          hoveredTractId,
          critical: item.equityPriorityTier === 'critical',
        }),
      )
      .attr('stroke-width', (item) => getCoolingBarStrokeWidth({ tractId: item.tractId, selectedTractId, hoveredTractId }))
      .style('cursor', 'pointer')
      .on('mouseenter', (event: MouseEvent, item) => onHover(event, item))
      .on('mousemove', (event: MouseEvent, item) => onHover(event, item))
      .on('mouseleave', onLeave)
      .on('click', (_event, item) => onSelectTract?.(item.tractId))
      .on('keydown', (event: KeyboardEvent, item) => onKeyboardAction(event, item, data.findIndex((datum) => datum.tractId === item.tractId)))
      .transition()
      .duration(animationDuration)
      .ease(d3.easeCubicOut)
      .attr('y', (item) => yScale(convertDrop(item.tempDropC)))
      .attr('height', (item) => innerHeight - yScale(convertDrop(item.tempDropC)));

    bars
      .append('text')
      .attr('class', 'bar-label fill-teal-900 font-mono text-[10px] font-semibold')
      .style('paint-order', 'stroke')
      .style('stroke', '#FFFFFF')
      .style('stroke-width', '3px')
      .style('stroke-linejoin', 'round')
      .attr('x', xScale.bandwidth() / 2)
      .attr('y', innerHeight)
      .attr('text-anchor', 'middle')
      .text((item) => formatCoolingBarLabel(item.tempDropC, temperatureUnit))
      .transition()
      .duration(animationDuration)
      .ease(d3.easeCubicOut)
      .attr('y', (item) => yScale(convertDrop(item.tempDropC)) - 5);
    return;
  }

  const subBand = d3
    .scaleBand<string>()
    .domain(['baseline', 'projected'])
    .range([0, xScale.bandwidth()])
    .padding(0.12);
  const pairs = group
    .selectAll('.pair-group')
    .data(data, (item) => (item as NeighborhoodCoolingBarData).tractId)
    .enter()
    .append('g')
    .attr('class', 'pair-group')
    .attr('transform', (item) => `translate(${xScale(item.tractId) ?? 0},0)`);

  pairs
    .append('rect')
    .attr('class', 'cooling-focus-target')
    .attr('class', 'baseline-bar')
    .attr('width', subBand.bandwidth())
    .attr('x', subBand('baseline') ?? 0)
    .attr('y', innerHeight)
    .attr('height', 0)
    .attr('rx', 2.5)
    .attr('ry', 2.5)
    .attr('fill', 'url(#baseline-bar-gradient)')
    .style('cursor', 'pointer')
    .transition()
    .duration(animationDuration)
    .ease(d3.easeCubicOut)
    .attr('y', (item) => yScale(convertTemperature(item.baselineTempC)))
    .attr('height', (item) => innerHeight - yScale(convertTemperature(item.baselineTempC)));

  pairs
    .append('rect')
    .attr('class', 'projected-bar')
    .attr('width', subBand.bandwidth())
    .attr('x', subBand('projected') ?? 0)
    .attr('y', innerHeight)
    .attr('height', 0)
    .attr('rx', 2.5)
    .attr('ry', 2.5)
    .attr('fill', 'url(#cooling-bar-gradient)')
    .attr('stroke', (item) => (item.tractId === selectedTractId ? '#1D4ED8' : 'transparent'))
    .attr('stroke-width', (item) => (item.tractId === selectedTractId ? 2 : 0))
    .style('cursor', 'pointer')
    .transition()
    .duration(animationDuration)
    .ease(d3.easeCubicOut)
    .attr('y', (item) => yScale(convertTemperature(item.projectedTempC)))
    .attr('height', (item) => innerHeight - yScale(convertTemperature(item.projectedTempC)));

  pairs
    .append('rect')
    .attr('width', xScale.bandwidth())
    .attr('height', innerHeight)
    .attr('fill', 'transparent')
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-label', (item) => `${item.name}: baseline ${convertTemperature(item.baselineTempC).toFixed(1)}°, projected ${convertTemperature(item.projectedTempC).toFixed(1)}°`)
    .style('cursor', 'pointer')
    .on('mouseenter', (event: MouseEvent, item) => onHover(event, item))
    .on('mousemove', (event: MouseEvent, item) => onHover(event, item))
    .on('mouseleave', onLeave)
    .on('click', (_event, item) => onSelectTract?.(item.tractId))
    .on('keydown', (event: KeyboardEvent, item) => onKeyboardAction(event, item, data.findIndex((datum) => datum.tractId === item.tractId)));
}

function appendGradient(
  defs: d3.Selection<SVGDefsElement, unknown, null, undefined>,
  id: string,
  startColor: string,
  endColor: string,
  startOpacity: number,
  endOpacity: number,
) {
  const gradient = defs
    .append('linearGradient')
    .attr('id', id)
    .attr('x1', '0%')
    .attr('y1', '0%')
    .attr('x2', '0%')
    .attr('y2', '100%');
  gradient
    .append('stop')
    .attr('offset', '0%')
    .attr('stop-color', startColor)
    .attr('stop-opacity', startOpacity);
  gradient
    .append('stop')
    .attr('offset', '100%')
    .attr('stop-color', endColor)
    .attr('stop-opacity', endOpacity);
}
