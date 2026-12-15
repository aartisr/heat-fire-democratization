import {
  Box,
  Home,
  Minus,
  Plus,
} from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { getHeadingLabel, isMap3D, isMapRotated } from './map-control-model.ts';
import { MapOrientationControl } from './MapOrientationControl.ts';
import { useMapCameraState } from './use-map-camera-state.ts';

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
  const { zoom, bearing, pitch, canZoomIn, canZoomOut } = useMapCameraState(map, { zoom: defaultZoom, bearing: defaultBearing });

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

  const isRotated = isMapRotated(bearing, pitch);
  const is3D = isMap3D(pitch);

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

export { MapControl as MapNavigationControl, MapOrientationControl, MapOrientationControl as MapLibreControl };
