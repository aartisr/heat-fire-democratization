import { useCallback, useEffect, useRef } from 'react';
import type { TemperatureUnit } from '../../shared/lib/format.ts';
import { buildCoolingChartA11ySummary, convertCoolingDrop, convertCoolingTemperature, getCoolingChartAnimationDuration, getCoolingChartKeyboardAction, getCoolingTooltipMaxLeft, type NeighborhoodCoolingBarData } from './cooling-chart-model.ts';
import { CoolingChartTooltip } from './CoolingChartTooltip.tsx';
import { createCoolingChartRenderContext, renderCoolingChartAxes, renderCoolingChartBars } from './cooling-chart-renderer.ts';
import { useCoolingChartInteraction } from './use-cooling-chart-interaction.ts';
import { useCoolingChartSize } from './use-cooling-chart-size.ts';

export type { NeighborhoodCoolingBarData } from './cooling-chart-model.ts';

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
  const containerWidth = useCoolingChartSize(containerRef);
  const { handleHover, handleLeave, hoveredTractId, tooltip } =
    useCoolingChartInteraction(containerRef);

  const handleKeyboardAction = useCallback((event: KeyboardEvent, item: NeighborhoodCoolingBarData, index: number) => {
    const action = getCoolingChartKeyboardAction(event.key);
    if (!action) return;
    event.preventDefault();
    if (action === 'select') onSelectTract?.(item.tractId);
    if (action === 'clear') handleLeave();
    if (action === 'previous' || action === 'next') {
      const targets = Array.from(svgRef.current?.querySelectorAll<SVGElement>('.cooling-focus-target') ?? []);
      const targetIndex = action === 'next' ? Math.min(index + 1, targets.length - 1) : Math.max(index - 1, 0);
      targets[targetIndex]?.focus();
    }
  }, [handleLeave, onSelectTract]);

  const convertDrop = useCallback((cDrop: number) => convertCoolingDrop(cDrop, temperatureUnit), [temperatureUnit]);
  const convertTemp = useCallback((cTemp: number) => convertCoolingTemperature(cTemp, temperatureUnit), [temperatureUnit]);
  const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animationDuration = getCoolingChartAnimationDuration(prefersReducedMotion);
  const chartA11ySummary = buildCoolingChartA11ySummary({
    count: data.length,
    comparisonMode,
    temperatureUnit,
    selectedTractId,
  });

  useEffect(() => {
    if (!svgRef.current || data.length === 0 || containerWidth <= 0) return;

    const { group: g, innerHeight, innerWidth, xScale, yScale } =
      createCoolingChartRenderContext({
        svgElement: svgRef.current,
        data,
        width: containerWidth,
        height,
        comparisonMode,
        temperatureUnit,
      });

    renderCoolingChartAxes({ group: g, innerHeight, innerWidth, xScale, yScale }, {
      data,
      cityMeanDropC,
      comparisonMode,
      temperatureUnit,
      convertDrop,
      onSelectTract,
    });

    renderCoolingChartBars(
      { group: g, innerHeight, innerWidth, xScale, yScale },
      {
        data,
        comparisonMode,
        selectedTractId,
        hoveredTractId,
        convertDrop,
        convertTemperature: convertTemp,
        temperatureUnit,
        animationDuration,
        onHover: handleHover,
        onLeave: handleLeave,
        onSelectTract,
        onKeyboardAction: handleKeyboardAction,
      },
    );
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
    handleHover,
    handleLeave,
    handleKeyboardAction,
    animationDuration,
  ]);

  const maxTooltipLeft = getCoolingTooltipMaxLeft(containerWidth);

  return (
    <div className="relative h-full w-full" ref={containerRef} data-testid="cooling-bar-chart">
      <svg
        ref={svgRef}
        width={containerWidth}
        height={height}
        className="overflow-visible"
        role="img"
        aria-roledescription="bar chart"
        aria-label={chartA11ySummary}
      />

      <p className="sr-only" data-testid="cooling-bar-chart-summary">
        {chartA11ySummary}
      </p>

      {tooltip && <CoolingChartTooltip item={tooltip.item} x={tooltip.x} y={tooltip.y} maxLeft={maxTooltipLeft} temperatureUnit={temperatureUnit} comparisonMode={comparisonMode} />}
    </div>
  );
}
