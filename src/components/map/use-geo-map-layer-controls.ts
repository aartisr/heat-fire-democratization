import { useState } from 'react';
import {
  DEFAULT_GEO_LAYER_CONTROLS,
  type GeoLayerControls,
} from './layer-legend-model.ts';

export function useGeoMapLayerControls(
  controlledControls: GeoLayerControls | undefined,
  onChange?: (controls: GeoLayerControls) => void,
) {
  const [internalControls, setInternalControls] = useState<GeoLayerControls>(
    DEFAULT_GEO_LAYER_CONTROLS,
  );
  const activeControls = controlledControls ?? internalControls;

  const handleChange = (nextControls: GeoLayerControls) => {
    if (!controlledControls) setInternalControls(nextControls);
    onChange?.(nextControls);
  };

  const hydrateInternal = (nextControls: GeoLayerControls) => {
    setInternalControls(nextControls);
  };

  return { activeControls, handleChange, hydrateInternal };
}
