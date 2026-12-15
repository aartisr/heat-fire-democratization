import { useEffect, useState, type RefObject } from 'react';

export function useCoolingChartSize(
  containerRef: RefObject<HTMLDivElement | null>,
  fallbackWidth = 760,
) {
  const [width, setWidth] = useState(fallbackWidth);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        setWidth(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [containerRef]);

  return width;
}
