import { useCallback, useState } from 'react';
import {
  buildCoolingTooltipState,
  type NeighborhoodCoolingBarData,
} from './cooling-chart-model.ts';

export function useCoolingChartInteraction(
  containerRef: { current: HTMLDivElement | null },
) {
  const [tooltip, setTooltip] = useState<{
    item: NeighborhoodCoolingBarData;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredTractId, setHoveredTractId] = useState<string | null>(null);

  const handleHover = useCallback(
    (event: MouseEvent, item: NeighborhoodCoolingBarData) => {
      setHoveredTractId(item.tractId);
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) setTooltip(buildCoolingTooltipState(item, event, rect));
    },
    [containerRef],
  );

  const handleLeave = useCallback(() => {
    setHoveredTractId(null);
    setTooltip(null);
  }, []);

  return { handleHover, handleLeave, hoveredTractId, tooltip };
}
