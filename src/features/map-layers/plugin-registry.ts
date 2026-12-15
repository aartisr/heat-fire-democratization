import type { Layer } from '@deck.gl/core';
import { buildActiveMapLayers } from './plugin-registry-model.ts';
import { createDefaultMapLayerPlugins } from './map-layer-plugins.ts';
import type { MapLayerContext, MapLayerPlugin } from './map-layer-plugin-contract.ts';

export type { MapHoverPayload, MapLayerContext, MapLayerPlugin } from './map-layer-plugin-contract.ts';

export class MapLayerPluginRegistry {
  private readonly plugins = new Map<string, MapLayerPlugin>();

  register(plugin: MapLayerPlugin): this {
    this.plugins.set(plugin.id, plugin);
    return this;
  }

  getAll(): MapLayerPlugin[] {
    return Array.from(this.plugins.values());
  }

  buildActiveLayers(visibleIds: Record<string, boolean>, context: MapLayerContext): Layer[] {
    return buildActiveMapLayers(Array.from(this.plugins.values()), visibleIds, context);
  }
}

export const defaultMapLayerRegistry = new MapLayerPluginRegistry();
for (const plugin of createDefaultMapLayerPlugins()) defaultMapLayerRegistry.register(plugin);
