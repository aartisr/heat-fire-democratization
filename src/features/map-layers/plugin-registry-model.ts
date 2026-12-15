import type { Layer } from '@deck.gl/core';
import type { MapLayerContext, MapLayerPlugin } from './map-layer-plugin-contract.ts';

export function buildActiveMapLayers(
  plugins: readonly MapLayerPlugin[],
  visibleIds: Record<string, boolean>,
  context: MapLayerContext,
): Layer[] {
  return plugins.flatMap((plugin) => {
    if (!(visibleIds[plugin.id] ?? plugin.defaultVisible)) return [];
    const layer = plugin.createLayer(context);
    return layer ? Array.isArray(layer) ? layer : [layer] : [];
  });
}
