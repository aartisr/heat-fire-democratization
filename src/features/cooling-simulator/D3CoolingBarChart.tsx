import * as d3 from 'd3';
import 'd3-transition';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatDeltaTemp,
  formatPopulation,
  formatTemp,
  tierLabel,
  type TemperatureUnit,
} from '../../shared/lib/format.ts';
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

interface TooltipState {
  item: NeighborhoodCoolingBarData;
  x: number;
  y: number;
}

export function D3CoolingBarChart({
  data,
  cityMeanDropC,
  temperatureUnit = 'C',
  selectedTractId,
  onSelectTract,
  height = 380,
  comparisonMode = false,
}: {
  data: NeighborhoodCoolingBarData[];
  cityMeanDropC: number;
  temperatureUnit?: TemperatureUnit;
  selectedTractId?: string | null;
  onSelectTract?: (tractId: string) => void;
  height?: number;
  comparisonMode?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoveredTractId, setHoveredTractId] = useState<string | null>(null);

  // ResizeObserver to keep chart responsive across iframe and window sizes
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        setContainerWidth(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const convertDrop = useCallback(
    (cDrop: number) => {
      return temperatureUnit === 'F' ? cDrop * 1.8 : cDrop;
    },
    [temperatureUnit],
  );

  const convertTemp = useCallback(
    (cTemp: number) => {
      return temperatureUnit === 'F' ? (cTemp * 9) / 5 + 32 : cTemp;
    },
    [temperatureUnit],
  );

  useEffect(() => {
    if (!svgRef.current || data.length === 0 || containerWidth <= 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = {
      top: 32,
      right: 28,
      bottom: comparisonMode ? 82 : 74,
      left: 66,
    };
    const innerWidth = Math.max(100, containerWidth - margin.left - margin.right);
    const innerHeight = Math.max(100, height - margin.top - margin.bottom);

    // Defs for gradients & shadow filters
    const defs = svg.append('defs');

    // Cooling teal gradient
    const tealGrad = defs
      .append('linearGradient')
      .attr('id', 'cooling-bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    tealGrad
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#0D9488')
      .attr('stop-opacity', 0.95);
    tealGrad
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#14B8A6')
      .attr('stop-opacity', 0.8);

    // Critical tier gradient (deep forest teal)
    const critGrad = defs
      .append('linearGradient')
      .attr('id', 'critical-bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    critGrad
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#0F766E')
      .attr('stop-opacity', 1);
    critGrad
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#0D9488')
      .attr('stop-opacity', 0.85);

    // Baseline heat comparison gradient (warm orange to amber)
    const baseGrad = defs
      .append('linearGradient')
      .attr('id', 'baseline-bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    baseGrad
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#EA580C')
      .attr('stop-opacity', 0.85);
    baseGrad
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#F59E0B')
      .attr('stop-opacity', 0.7);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Scale setup
    const xScale = d3
      .scaleBand()
      .domain(data.map((d) => d.tractId))
      .range([0, innerWidth])
      .padding(0.24);

    const maxVal = d3.max(data, (d) =>
      comparisonMode
        ? Math.max(convertTemp(d.baselineTempC), convertTemp(d.projectedTempC))
        : convertDrop(d.tempDropC),
    ) ?? 3.5;

    const minVal = comparisonMode
      ? Math.max(
          0,
          Math.floor(
            (d3.min(data, (d) => convertTemp(d.projectedTempC)) ?? 20) - 2,
          ),
        )
      : 0;

    const yScale = d3
      .scaleLinear()
      .domain([minVal, Math.max(minVal + 1, maxVal * (comparisonMode ? 1.06 : 1.15))])
      .nice()
      .range([innerHeight, 0]);

    // Horizontal gridlines
    const yTicks = yScale.ticks(5);
    g.append('g')
      .attr('class', 'grid')
      .selectAll('line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', '#E2E8F0')
      .attr('stroke-dasharray', '2,2');

    // Y Axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(5)
      .tickFormat((d) => {
        const val = d as number;
        if (comparisonMode) {
          return `${Math.round(val)}°`;
        }
        if (Math.abs(val) < 0.001) {
          return '0.0°';
        }
        return `-${val.toFixed(1)}°`;
      });

    const yAxisG = g
      .append('g')
      .attr('class', 'y-axis text-slate-500 font-mono text-[11px]')
      .call(yAxis);

    yAxisG.select('.domain').attr('stroke', '#CBD5E1');
    yAxisG.selectAll('.tick line').attr('stroke', '#CBD5E1');

    // Y Axis Label
    g.append('text')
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

    // City mean benchmark line (in reduction mode)
    if (!comparisonMode && cityMeanDropC > 0) {
      const meanDropVal = convertDrop(cityMeanDropC);
      const meanY = yScale(meanDropVal);

      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', meanY)
        .attr('y2', meanY)
        .attr('stroke', '#0F172A')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4,4');

      g.append('text')
        .attr('x', innerWidth - 6)
        .attr('y', meanY - 5)
        .attr('text-anchor', 'end')
        .attr('class', 'fill-slate-800 text-[10px] font-mono font-semibold')
        .text(`City Mean: -${meanDropVal.toFixed(1)}°${temperatureUnit}`);
    }

    // X Axis
    const xAxis = d3
      .axisBottom(xScale)
      .tickFormat((tractId) => {
        const item = data.find((d) => d.tractId === tractId);
        if (!item) return '';
        const shortName = item.name.split('/')[0].trim();
        return shortName.length > 14
          ? `${shortName.slice(0, 12)}…`
          : shortName;
      });

    const xAxisG = g
      .append('g')
      .attr('class', 'x-axis text-slate-600 text-[10px] font-medium')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);

    xAxisG.select('.domain').attr('stroke', '#CBD5E1');
    xAxisG.selectAll('.tick line').attr('stroke', '#CBD5E1');

    xAxisG
      .selectAll('.tick text')
      .style('text-anchor', 'end')
      .attr('dx', '-0.5em')
      .attr('dy', '0.4em')
      .attr('transform', 'rotate(-38)')
      .style('cursor', 'pointer')
      .on('click', (_event, tractId) => {
        onSelectTract?.(tractId as string);
      });

    // Render Bars
    if (!comparisonMode) {
      // Single Cooling Drop Bars
      const bars = g
        .selectAll('.bar-group')
        .data(data, (d) => (d as NeighborhoodCoolingBarData).tractId)
        .enter()
        .append('g')
        .attr('class', 'bar-group')
        .attr('transform', (d) => `translate(${xScale(d.tractId) ?? 0},0)`);

      bars
        .append('rect')
        .attr('class', 'cooling-bar')
        .attr('width', xScale.bandwidth())
        .attr('x', 0)
        .attr('y', innerHeight)
        .attr('height', 0)
        .attr('rx', 3)
        .attr('ry', 3)
        .attr('fill', (d) =>
          d.equityPriorityTier === 'critical'
            ? 'url(#critical-bar-gradient)'
            : 'url(#cooling-bar-gradient)',
        )
        .attr('stroke', (d) =>
          d.tractId === selectedTractId || d.tractId === hoveredTractId
            ? '#1D4ED8'
            : d.equityPriorityTier === 'critical'
              ? '#047857'
              : 'transparent',
        )
        .attr('stroke-width', (d) =>
          d.tractId === selectedTractId ? 2.5 : d.tractId === hoveredTractId ? 1.5 : 0.5,
        )
        .style('cursor', 'pointer')
        .on('mouseenter', (event: MouseEvent, d) => {
          setHoveredTractId(d.tractId);
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setTooltip({
              item: d,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
          }
        })
        .on('mousemove', (event: MouseEvent, d) => {
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setTooltip({
              item: d,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
          }
        })
        .on('mouseleave', () => {
          setHoveredTractId(null);
          setTooltip(null);
        })
        .on('click', (_event, d) => {
          onSelectTract?.(d.tractId);
        })
        .transition()
        .duration(260)
        .ease(d3.easeCubicOut)
        .attr('y', (d) => yScale(convertDrop(d.tempDropC)))
        .attr('height', (d) => innerHeight - yScale(convertDrop(d.tempDropC)));

      // Bar Value Labels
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
        .text((d) => `-${convertDrop(d.tempDropC).toFixed(1)}°`)
        .transition()
        .duration(260)
        .ease(d3.easeCubicOut)
        .attr('y', (d) => yScale(convertDrop(d.tempDropC)) - 5);
    } else {
      // Comparison Mode: Paired Bars (Baseline Surface Temp vs Projected Post-Canopy Temp)
      const subBand = d3
        .scaleBand()
        .domain(['baseline', 'projected'])
        .range([0, xScale.bandwidth()])
        .padding(0.12);

      const pairs = g
        .selectAll('.pair-group')
        .data(data, (d) => (d as NeighborhoodCoolingBarData).tractId)
        .enter()
        .append('g')
        .attr('class', 'pair-group')
        .attr('transform', (d) => `translate(${xScale(d.tractId) ?? 0},0)`);

      // Baseline bar
      pairs
        .append('rect')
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
        .duration(260)
        .ease(d3.easeCubicOut)
        .attr('y', (d) => yScale(convertTemp(d.baselineTempC)))
        .attr('height', (d) => innerHeight - yScale(convertTemp(d.baselineTempC)));

      // Projected bar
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
        .attr('stroke', (d) =>
          d.tractId === selectedTractId ? '#1D4ED8' : 'transparent',
        )
        .attr('stroke-width', (d) => (d.tractId === selectedTractId ? 2 : 0))
        .style('cursor', 'pointer')
        .transition()
        .duration(260)
        .ease(d3.easeCubicOut)
        .attr('y', (d) => yScale(convertTemp(d.projectedTempC)))
        .attr('height', (d) => innerHeight - yScale(convertTemp(d.projectedTempC)));

      // Hover overlay covering the pair
      pairs
        .append('rect')
        .attr('width', xScale.bandwidth())
        .attr('height', innerHeight)
        .attr('fill', 'transparent')
        .style('cursor', 'pointer')
        .on('mouseenter', (event: MouseEvent, d) => {
          setHoveredTractId(d.tractId);
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setTooltip({
              item: d,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
          }
        })
        .on('mousemove', (event: MouseEvent, d) => {
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setTooltip({
              item: d,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
          }
        })
        .on('mouseleave', () => {
          setHoveredTractId(null);
          setTooltip(null);
        })
        .on('click', (_event, d) => {
          onSelectTract?.(d.tractId);
        });
    }
  }, [
    data,
    cityMeanDropC,
    containerWidth,
    height,
    comparisonMode,
    temperatureUnit,
    selectedTractId,
    hoveredTractId,
    convertDrop,
    convertTemp,
    onSelectTract,
  ]);

  const maxTooltipLeft = Math.max(16, containerWidth - 280);

  return (
    <div className="relative h-full w-full" ref={containerRef}>
      <svg
        ref={svgRef}
        width={containerWidth}
        height={height}
        className="overflow-visible"
        aria-label="Neighborhood cooling temperature reduction D3 bar chart"
      />

      {tooltip && (
        <div
          className="pointer-events-none absolute z-30 w-64 rounded-lg border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-xs"
          style={{
            left: Math.min(tooltip.x + 12, maxTooltipLeft),
            top: Math.max(8, tooltip.y - 120),
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900 leading-tight">
                {tooltip.item.name}
              </div>
              <div className="text-[11px] text-slate-500">
                {tooltip.item.district} · {tierLabel(tooltip.item.equityPriorityTier)}
              </div>
            </div>
            <div className="text-right">
              <span className="font-mono tabular-nums text-xs font-semibold text-teal-700">
                {formatDeltaTemp(-tooltip.item.tempDropC, temperatureUnit)}
              </span>
              <div className="text-[10px] text-slate-400">cooling</div>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-[11px]">
            <div>
              <div className="text-slate-500">Surface Temp</div>
              <div className="font-mono tabular-nums font-medium text-slate-800">
                {formatTemp(tooltip.item.baselineTempC, temperatureUnit)} →{' '}
                <span className="text-teal-700 font-semibold">
                  {formatTemp(tooltip.item.projectedTempC, temperatureUnit)}
                </span>
              </div>
            </div>
            <div>
              <div className="text-slate-500">Canopy Cover</div>
              <div className="font-mono tabular-nums font-medium text-slate-800">
                {tooltip.item.baselineCanopyPct.toFixed(1)}% →{' '}
                <span className="text-teal-700 font-semibold">
                  {tooltip.item.projectedCanopyPct.toFixed(1)}%
                </span>
              </div>
            </div>
            <div>
              <div className="text-slate-500">Vulnerability</div>
              <div className="font-mono tabular-nums text-slate-700">
                HVI {tooltip.item.heatVulnerabilityIndex.toFixed(1)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Population</div>
              <div className="font-mono tabular-nums text-slate-700">
                {formatPopulation(tooltip.item.population)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
