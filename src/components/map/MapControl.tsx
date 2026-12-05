import {
  Box,
  Compass,
  Home,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { IControl, Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useEffect, useState } from 'react';

export interface MapControlProps {
  map?: MapLibreMap | null;
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'none';
  showCompass?: boolean;
  showZoom?: boolean;
  showPitchToggle?: boolean;
  showResetExtent?: boolean;
  showZoomReadout?: boolean;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  defaultPitch?: number;
  defaultBearing?: number;
  className?: string;
  onResetOrientation?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onTogglePitch?: (is3D: boolean) => void;
}

const POSITION_CLASSES: Record<
  NonNullable<MapControlProps['position']>,
  string
> = {
  'top-right': 'top-4 right-4',
  'top-left': 'top-4 left-4',
  'bottom-right': 'bottom-10 right-4',
  'bottom-left': 'bottom-4 left-4',
  none: '',
};

/**
 * MapControl / MapNavigationControl
 *
 * A specialized MapLibre control component that enables users to:
 * - Zoom in and out smoothly
 * - Inspect live orientation (bearing and pitch) via an animated 3D compass rose
 * - Reset the map orientation to true North (bearing 0°, pitch 0°) with a single click
 * - Toggle 3D perspective / 2D nadir view for spatial exploration of terrain & thermal layers
 * - Reset spatial extent to the city or region bounds
 */
export function MapControl({
  map,
  position = 'top-right',
  showCompass = true,
  showZoom = true,
  showPitchToggle = true,
  showResetExtent = false,
  showZoomReadout = true,
  defaultCenter,
  defaultZoom,
  defaultPitch = 38,
  defaultBearing = 0,
  className = '',
  onResetOrientation,
  onZoomIn,
  onZoomOut,
  onTogglePitch,
}: MapControlProps) {
  const [zoom, setZoom] = useState<number>(defaultZoom ?? 11.1);
  const [bearing, setBearing] = useState<number>(defaultBearing);
  const [pitch, setPitch] = useState<number>(0);
  const [canZoomIn, setCanZoomIn] = useState<boolean>(true);
  const [canZoomOut, setCanZoomOut] = useState<boolean>(true);

  // Synchronize state with MapLibre instance events
  const syncCameraState = useCallback(() => {
    if (!map) return;
    try {
      const z = map.getZoom();
      const b = map.getBearing();
      const p = map.getPitch();
      const minZ = map.getMinZoom();
      const maxZ = map.getMaxZoom();

      setZoom(Number(z.toFixed(1)));
      setBearing(Math.round(b));
      setPitch(Math.round(p));
      setCanZoomIn(z < maxZ);
      setCanZoomOut(z > minZ);
    } catch {
      // Ignore if map is disposed
    }
  }, [map]);

  useEffect(() => {
    if (!map) return;

    syncCameraState();

    map.on('zoom', syncCameraState);
    map.on('rotate', syncCameraState);
    map.on('pitch', syncCameraState);
    map.on('move', syncCameraState);

    return () => {
      map.off('zoom', syncCameraState);
      map.off('rotate', syncCameraState);
      map.off('pitch', syncCameraState);
      map.off('move', syncCameraState);
    };
  }, [map, syncCameraState]);

  const handleZoomIn = () => {
    if (!map) return;
    map.zoomIn({ duration: 250 });
    onZoomIn?.();
  };

  const handleZoomOut = () => {
    if (!map) return;
    map.zoomOut({ duration: 250 });
    onZoomOut?.();
  };

  /**
   * Reset orientation back to True North and level nadir view (bearing: 0°, pitch: 0°)
   */
  const handleResetOrientation = () => {
    if (!map) return;
    map.easeTo({
      bearing: 0,
      pitch: 0,
      duration: 500,
    });
    onResetOrientation?.();
  };

  /**
   * Toggle between 2D flat view (pitch: 0°) and 3D oblique perspective (pitch: defaultPitch)
   */
  const handleTogglePitch = () => {
    if (!map) return;
    const currentPitch = map.getPitch();
    const nextPitch = currentPitch > 10 ? 0 : defaultPitch;
    map.easeTo({
      pitch: nextPitch,
      duration: 400,
    });
    onTogglePitch?.(nextPitch > 10);
  };

  /**
   * Reset to initial center, zoom, and orientation
   */
  const handleResetExtent = () => {
    if (!map) return;
    map.easeTo({
      center: defaultCenter ?? map.getCenter(),
      zoom: defaultZoom ?? map.getZoom(),
      bearing: defaultBearing,
      pitch: 0,
      duration: 600,
    });
  };

  const isRotated = Math.abs(bearing) > 1 || pitch > 5;
  const is3D = pitch > 10;

  // Format cardinal heading label
  const getHeadingLabel = (deg: number): string => {
    const normalized = (deg % 360 + 360) % 360;
    if (normalized >= 337.5 || normalized < 22.5) return 'N';
    if (normalized >= 22.5 && normalized < 67.5) return 'NE';
    if (normalized >= 67.5 && normalized < 112.5) return 'E';
    if (normalized >= 112.5 && normalized < 157.5) return 'SE';
    if (normalized >= 157.5 && normalized < 202.5) return 'S';
    if (normalized >= 202.5 && normalized < 247.5) return 'SW';
    if (normalized >= 247.5 && normalized < 292.5) return 'W';
    return 'NW';
  };

  const positionClass = position !== 'none' ? `absolute z-20 ${POSITION_CLASSES[position]}` : '';

  return (
    <div
      role="toolbar"
      aria-label="Map spatial navigation and orientation controls"
      className={`${positionClass} flex flex-col items-center rounded-lg border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-xs select-none ${className}`}
    >
      {/* 1. Compass / Reset Orientation Button */}
      {showCompass && (
        <button
          type="button"
          onClick={handleResetOrientation}
          title={
            isRotated
              ? `Reset orientation to North (${bearing}°, ${pitch}° tilt)`
              : 'Facing True North (click to reset orientation)'
          }
          aria-label={`Reset map orientation to North (current heading: ${bearing}° ${getHeadingLabel(bearing)})`}
          className="group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-t-lg transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <div
            className="relative flex h-5 w-5 items-center justify-center transition-transform duration-200 ease-out"
            style={{
              transform: `rotate(${-bearing}deg) rotateX(${pitch * 0.55}deg)`,
            }}
          >
            {/* Custom Dual-Color Compass Needle */}
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* North Pointer (Red) */}
              <polygon
                points="12,2 16,12 12,9"
                className="fill-red-600 transition-colors group-hover:fill-red-700"
              />
              <polygon
                points="12,2 8,12 12,9"
                className="fill-red-500 transition-colors group-hover:fill-red-600"
              />
              {/* South Pointer (Slate) */}
              <polygon
                points="12,22 16,12 12,9"
                className="fill-slate-400 transition-colors group-hover:fill-slate-500"
              />
              <polygon
                points="12,22 8,12 12,9"
                className="fill-slate-300 transition-colors group-hover:fill-slate-400"
              />
              {/* Central Pivot Ring */}
              <circle cx="12" cy="12" r="1.8" className="fill-white stroke-slate-500 stroke-[1.2]" />
            </svg>
          </div>

          {/* North Badge Indicator when rotated */}
          {isRotated && (
            <span
              className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-slate-900 px-0.5 text-[8px] font-mono font-bold text-white shadow-xs"
              title={`${bearing}°`}
            >
              {getHeadingLabel(bearing)}
            </span>
          )}
        </button>
      )}

      {showCompass && (showZoom || showPitchToggle || showResetExtent) && (
        <div className="h-[1px] w-6 bg-slate-200" aria-hidden="true" />
      )}

      {/* 2. Zoom In Button */}
      {showZoom && (
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={!canZoomIn}
          title="Zoom In (+)"
          aria-label="Zoom in on map"
          className="flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:pointer-events-none disabled:opacity-35"
        >
          <Plus className="h-4 w-4" />
        </button>
      )}

      {/* 3. Zoom Out Button */}
      {showZoom && (
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={!canZoomOut}
          title="Zoom Out (−)"
          aria-label="Zoom out on map"
          className="flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:pointer-events-none disabled:opacity-35"
        >
          <Minus className="h-4 w-4" />
        </button>
      )}

      {(showPitchToggle || showResetExtent) && (showZoom || showCompass) && (
        <div className="h-[1px] w-6 bg-slate-200" aria-hidden="true" />
      )}

      {/* 4. 3D Perspective / 2D Flat View Toggle */}
      {showPitchToggle && (
        <button
          type="button"
          onClick={handleTogglePitch}
          title={
            is3D
              ? `3D Perspective active (${pitch}° tilt). Click for 2D nadir view.`
              : '2D Flat view. Click for 3D perspective exploration.'
          }
          aria-label={`Toggle 3D perspective (currently ${is3D ? '3D' : '2D'})`}
          className={`flex h-8 w-8 cursor-pointer items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 ${
            is3D
              ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Box className="h-3.5 w-3.5" />
        </button>
      )}

      {/* 5. Reset Spatial Extent (Optional Home) */}
      {showResetExtent && (
        <button
          type="button"
          onClick={handleResetExtent}
          title="Reset map view to default bounds"
          aria-label="Reset map view to default bounds"
          className="flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <Home className="h-3.5 w-3.5" />
        </button>
      )}

      {/* 6. Subtle Zoom Level Readout Badge */}
      {showZoomReadout && (
        <div
          title={`Zoom: ${zoom} · Pitch: ${pitch}° · Bearing: ${bearing}°`}
          className="w-full border-t border-slate-100 bg-slate-50/90 py-0.5 text-center font-mono text-[9px] font-medium tabular-nums text-slate-500 rounded-b-lg"
        >
          z{zoom}
        </div>
      )}
    </div>
  );
}

/**
 * MapOrientationControl
 *
 * Implements MapLibre GL JS IControl interface, allowing developers to add this
 * control directly to MapLibre instances via `map.addControl(new MapOrientationControl())`.
 */
export class MapOrientationControl implements IControl {
  private _map?: MapLibreMap;
  private _container?: HTMLElement;
  private _needleElem?: SVGElement;
  private _bearingTextElem?: HTMLElement;
  private _options: {
    showCompass?: boolean;
    showZoom?: boolean;
    showPitchToggle?: boolean;
    defaultPitch?: number;
  };

  constructor(options?: {
    showCompass?: boolean;
    showZoom?: boolean;
    showPitchToggle?: boolean;
    defaultPitch?: number;
  }) {
    this._options = {
      showCompass: options?.showCompass ?? true,
      showZoom: options?.showZoom ?? true,
      showPitchToggle: options?.showPitchToggle ?? true,
      defaultPitch: options?.defaultPitch ?? 38,
    };
  }

  onAdd(map: MapLibreMap): HTMLElement {
    this._map = map;

    const container = document.createElement('div');
    container.className =
      'maplibregl-ctrl maplibregl-ctrl-group civic-map-control flex flex-col items-center rounded-lg border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-xs select-none';
    container.setAttribute('role', 'toolbar');
    container.setAttribute(
      'aria-label',
      'Map spatial navigation and orientation controls',
    );
    this._container = container;

    // 1. Compass / Reset Orientation Button
    if (this._options.showCompass) {
      const compassBtn = document.createElement('button');
      compassBtn.type = 'button';
      compassBtn.className =
        'group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-t-lg transition-colors hover:bg-slate-100 focus:outline-none';
      compassBtn.title = 'Reset orientation to North (bearing 0°, pitch 0°)';
      compassBtn.setAttribute('aria-label', 'Reset map orientation to North');

      const needleWrapper = document.createElement('div');
      needleWrapper.className =
        'relative flex h-5 w-5 items-center justify-center transition-transform duration-200 ease-out';

      needleWrapper.innerHTML = `
        <svg viewBox="0 0 24 24" class="h-5 w-5 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="12,2 16,12 12,9" fill="#DC2626" />
          <polygon points="12,2 8,12 12,9" fill="#EF4444" />
          <polygon points="12,22 16,12 12,9" fill="#94A3B8" />
          <polygon points="12,22 8,12 12,9" fill="#CBD5E1" />
          <circle cx="12" cy="12" r="1.8" fill="#FFFFFF" stroke="#64748B" stroke-width="1.2" />
        </svg>
      `;

      this._needleElem = needleWrapper.firstElementChild as SVGElement;
      compassBtn.appendChild(needleWrapper);

      compassBtn.onclick = () => {
        this._map?.easeTo({
          bearing: 0,
          pitch: 0,
          duration: 500,
        });
      };

      container.appendChild(compassBtn);
    }

    // Divider
    if (this._options.showCompass && this._options.showZoom) {
      const divider = document.createElement('div');
      divider.className = 'h-[1px] w-6 bg-slate-200';
      container.appendChild(divider);
    }

    // 2. Zoom In Button
    if (this._options.showZoom) {
      const zoomInBtn = document.createElement('button');
      zoomInBtn.type = 'button';
      zoomInBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      zoomInBtn.title = 'Zoom In (+)';
      zoomInBtn.setAttribute('aria-label', 'Zoom in');
      zoomInBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      `;
      zoomInBtn.onclick = () => this._map?.zoomIn({ duration: 250 });
      container.appendChild(zoomInBtn);

      // 3. Zoom Out Button
      const zoomOutBtn = document.createElement('button');
      zoomOutBtn.type = 'button';
      zoomOutBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      zoomOutBtn.title = 'Zoom Out (−)';
      zoomOutBtn.setAttribute('aria-label', 'Zoom out');
      zoomOutBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      `;
      zoomOutBtn.onclick = () => this._map?.zoomOut({ duration: 250 });
      container.appendChild(zoomOutBtn);
    }

    // Divider
    if (this._options.showPitchToggle && this._options.showZoom) {
      const divider = document.createElement('div');
      divider.className = 'h-[1px] w-6 bg-slate-200';
      container.appendChild(divider);
    }

    // 4. Pitch / Perspective 3D Toggle Button
    if (this._options.showPitchToggle) {
      const pitchBtn = document.createElement('button');
      pitchBtn.type = 'button';
      pitchBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      pitchBtn.title = 'Toggle 2D / 3D spatial perspective';
      pitchBtn.setAttribute('aria-label', 'Toggle 2D / 3D spatial perspective');
      pitchBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
          <polyline points="3.29 7 12 12 20.71 7"></polyline>
          <line x1="12" y1="22" x2="12" y2="12"></line>
        </svg>
      `;
      pitchBtn.onclick = () => {
        if (!this._map) return;
        const currentPitch = this._map.getPitch();
        const nextPitch = currentPitch > 10 ? 0 : this._options.defaultPitch!;
        this._map.easeTo({ pitch: nextPitch, duration: 400 });
      };
      container.appendChild(pitchBtn);
    }

    // Register map listeners
    const updateHandler = () => this._update();
    map.on('rotate', updateHandler);
    map.on('pitch', updateHandler);
    map.on('zoom', updateHandler);

    this._update();
    return container;
  }

  private _update(): void {
    if (!this._map || !this._needleElem) return;
    const bearing = this._map.getBearing();
    const pitch = this._map.getPitch();
    this._needleElem.parentElement!.style.transform = `rotate(${-bearing}deg) rotateX(${pitch * 0.55}deg)`;
  }

  onRemove(): void {
    if (this._container?.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }
    this._map = undefined;
    this._container = undefined;
    this._needleElem = undefined;
  }
}

// Convenient alias for consumers
export { MapControl as MapNavigationControl, MapOrientationControl as MapLibreControl };
