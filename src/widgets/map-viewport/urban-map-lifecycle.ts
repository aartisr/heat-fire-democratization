import type { MapboxOverlay } from '@deck.gl/mapbox';
import type { RefObject } from 'react';
import type { Map as MapLibreMap, IControl } from 'maplibre-gl';

interface UrbanMapLifecycleOptions {
  map: MapLibreMap;
  container: HTMLElement;
  overlay: MapboxOverlay;
  overlayRef: RefObject<MapboxOverlay | null>;
  setMapReady: (ready: boolean) => void;
  setUseNativeFallback: (fallback: boolean) => void;
}

/** Attaches deck.gl once MapLibre is usable and owns resize/teardown behavior. */
export function attachUrbanMapLifecycle({ map, container, overlay, overlayRef, setMapReady, setUseNativeFallback }: UrbanMapLifecycleOptions) {
  let attached = false;
  const attachOverlay = () => {
    if (attached) return;
    attached = true;
    try {
      map.addControl(overlay as unknown as IControl);
      overlayRef.current = overlay;
    } catch {
      setUseNativeFallback(true);
    }
    setMapReady(true);
  };

  map.on('error', () => {
    if (map.isStyleLoaded() && !attached) attachOverlay();
  });
  map.once('style.load', attachOverlay);
  map.once('load', attachOverlay);
  if (map.isStyleLoaded()) attachOverlay();

  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => map.resize())
    : null;
  resizeObserver?.observe(container);

  return () => {
    resizeObserver?.disconnect();
    setMapReady(false);
    overlayRef.current = null;
    map.remove();
  };
}
