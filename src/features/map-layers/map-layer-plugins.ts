import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import type { Layer, PickingInfo } from '@deck.gl/core';
import { ColumnLayer, PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import type { CitizenReport, NeighborhoodTract, SensorNode, WildfireEvent } from '../../shared/schemas/heat.ts';
import { getThermalColorRgba, getTractElevationMeters, type MapLayerContext, type MapLayerPlugin } from './map-layer-plugin-contract.ts';

class ThermalPolygonLayerPlugin implements MapLayerPlugin {
  readonly id = 'thermal-polygons';
  readonly label = 'Planning Proxy: Heat & Vulnerability';
  readonly description = 'Demonstration planning polygons from the application domain model';
  readonly defaultVisible = true;
  readonly legendSummary = 'Cool canopy (-2°C) to severe UHI (+5°C)';

  createLayer(ctx: MapLayerContext): Layer {
    const { city, tracts, selectedTractId, hoveredTractId, extrude3D, layerOpacity = 0.78, minHviFilter = 0, projectedTempByTractId, onSelectTract, onHoverChange } = ctx;
    return new PolygonLayer<NeighborhoodTract>({
      id: 'thermal-polygons-layer', data: tracts, pickable: true, stroked: true, filled: true,
      extruded: extrude3D, wireframe: false, lineWidthMinPixels: 1.5,
      getPolygon: (d) => d.polygon,
      getElevation: (d) => getTractElevationMeters(d, extrude3D, selectedTractId, minHviFilter),
      getFillColor: (d) => getThermalColorRgba(projectedTempByTractId?.get(d.id) ?? d.landSurfaceTempC, city.baselineMeanTempC, d.id === selectedTractId, d.id === hoveredTractId, layerOpacity, d.heatVulnerabilityIndex < minHviFilter),
      getLineColor: (d) => d.id === selectedTractId ? [29, 78, 216, 255] : d.id === hoveredTractId ? [15, 23, 42, 230] : [255, 255, 255, 210],
      getLineWidth: (d) => d.id === selectedTractId ? 3.5 : 1.5,
      transitions: { getFillColor: 220, getElevation: 220 },
      updateTriggers: { getFillColor: [selectedTractId, hoveredTractId, city.baselineMeanTempC, projectedTempByTractId, layerOpacity, minHviFilter], getElevation: [extrude3D, selectedTractId, minHviFilter], getLineColor: [selectedTractId, hoveredTractId], getLineWidth: [selectedTractId] },
      onClick: (info: PickingInfo<NeighborhoodTract>) => { if (info.object) onSelectTract(info.object.id); },
      onHover: (info: PickingInfo<NeighborhoodTract>) => { onHoverChange(info.object ? { kind: 'tract', data: info.object, x: info.x, y: info.y } : null); },
    });
  }
}

class HeatDensityLayerPlugin implements MapLayerPlugin {
  readonly id = 'heat-density';
  readonly label = 'Thermal Plume Field';
  readonly description = 'GPU kernel density weighted by surface heat & HVI';
  readonly defaultVisible = false;
  readonly legendSummary = 'Continuous thermal intensity surface';

  createLayer(ctx: MapLayerContext): Layer {
    const minHvi = ctx.minHviFilter ?? 0;
    const filtered = minHvi > 0 ? ctx.tracts.filter((t) => t.heatVulnerabilityIndex >= minHvi) : ctx.tracts;
    return new HeatmapLayer<NeighborhoodTract>({ id: 'heat-density-layer', data: filtered, getPosition: (d) => d.centroid, getWeight: (d) => Math.max(1, d.landSurfaceTempC - ctx.city.baselineMeanTempC + 5) * (d.heatVulnerabilityIndex / 50), radiusPixels: 72, intensity: 1.2, threshold: 0.08, opacity: ctx.layerOpacity ?? 0.78, colorRange: [[254, 240, 138, 80], [253, 186, 116, 130], [249, 115, 22, 170], [220, 38, 38, 210], [153, 27, 27, 235]] });
  }
}

class CanopyColumnLayerPlugin implements MapLayerPlugin {
  readonly id = 'canopy-columns';
  readonly label = 'Tree Canopy Columns';
  readonly description = 'NAIP & LiDAR neighborhood shade canopy percentage';
  readonly defaultVisible = true;
  readonly legendSummary = 'Column height & teal fill = canopy %';

  createLayer(ctx: MapLayerContext): Layer {
    const minHvi = ctx.minHviFilter ?? 0;
    const filtered = minHvi > 0 ? ctx.tracts.filter((t) => t.heatVulnerabilityIndex >= minHvi) : ctx.tracts;
    return new ColumnLayer<NeighborhoodTract>({ id: 'canopy-columns-layer', data: filtered, diskResolution: 12, radius: 260, extruded: true, pickable: true, elevationScale: 1, opacity: ctx.layerOpacity ?? 0.85, getPosition: (d) => d.centroid, getElevation: (d) => getTractElevationMeters(d, ctx.extrude3D, ctx.selectedTractId, minHvi) + Math.max(90, d.treeCanopyPct * 18), getFillColor: (d) => d.treeCanopyPct >= 22 ? [13, 148, 136, 220] : d.treeCanopyPct >= 13 ? [20, 184, 166, 200] : [148, 163, 184, 175], getLineColor: [255, 255, 255, 200], updateTriggers: { getElevation: [ctx.extrude3D, ctx.selectedTractId, minHvi] }, onClick: (info: PickingInfo<NeighborhoodTract>) => { if (info.object) ctx.onSelectTract(info.object.id); }, onHover: (info: PickingInfo<NeighborhoodTract>) => { ctx.onHoverChange(info.object ? { kind: 'tract', data: info.object, x: info.x, y: info.y } : null); } });
  }
}

class SensorGridLayerPlugin implements MapLayerPlugin {
  readonly id = 'sensor-grid';
  readonly label = 'Microclimate Sensor Nodes';
  readonly description = 'Live community LoRaWAN & municipal weather masts';
  readonly defaultVisible = true;
  readonly legendSummary = 'Cobalt = Community IoT · Slate = Municipal';

  createLayer(ctx: MapLayerContext): Layer {
    const sensorTypeFilter = ctx.sensorTypeFilter ?? 'all';
    const minHvi = ctx.minHviFilter ?? 0;
    const elevByTract = new Map(ctx.tracts.map((t) => [t.id, getTractElevationMeters(t, ctx.extrude3D, ctx.selectedTractId, minHvi)]));
    const data = sensorTypeFilter === 'all' ? ctx.sensors : ctx.sensors.filter((s) => s.sensorType === sensorTypeFilter);
    return new ScatterplotLayer<SensorNode>({ id: 'sensor-grid-layer', data, pickable: true, stroked: true, filled: true, radiusUnits: 'pixels', getPosition: (d) => [d.lng, d.lat, ctx.extrude3D ? (elevByTract.get(d.tractId) ?? 400) + 45 : 0], getRadius: (d) => d.sensorType === 'municipal_station' ? 7 : 6, getFillColor: (d) => d.status === 'maintenance' ? [217, 119, 6, 235] : d.sensorType === 'community_iot' ? [29, 78, 216, 240] : [15, 23, 42, 240], getLineColor: [255, 255, 255, 255], lineWidthMinPixels: 2, updateTriggers: { getPosition: [ctx.extrude3D, ctx.selectedTractId, minHvi] }, onHover: (info: PickingInfo<SensorNode>) => { ctx.onHoverChange(info.object ? { kind: 'sensor', data: info.object, x: info.x, y: info.y } : null); } });
  }
}

class CitizenReportLayerPlugin implements MapLayerPlugin {
  readonly id = 'citizen-reports';
  readonly label = 'Citizen Heat Observations';
  readonly description = 'Verified neighborhood heat distress reports';
  readonly defaultVisible = true;
  readonly legendSummary = 'Crimson = Extreme · Amber = High · Sky = Moderate';

  createLayer(ctx: MapLayerContext): Layer {
    const minHvi = ctx.minHviFilter ?? 0;
    const elevByTract = new Map(ctx.tracts.map((t) => [t.id, getTractElevationMeters(t, ctx.extrude3D, ctx.selectedTractId, minHvi)]));
    return new ScatterplotLayer<CitizenReport>({ id: 'citizen-reports-layer', data: ctx.reports, pickable: true, stroked: true, filled: true, radiusUnits: 'pixels', getPosition: (d) => [d.lng, d.lat, ctx.extrude3D ? (elevByTract.get(d.tractId) ?? 400) + 60 : 0], getRadius: (d) => d.severity === 'extreme' ? 8 : d.severity === 'high' ? 7 : 5.5, getFillColor: (d) => d.severity === 'extreme' ? [185, 28, 28, 235] : d.severity === 'high' ? [217, 119, 6, 235] : [2, 132, 199, 235], getLineColor: [255, 255, 255, 255], lineWidthMinPixels: 2, updateTriggers: { getPosition: [ctx.extrude3D, ctx.selectedTractId, minHvi] }, onHover: (info: PickingInfo<CitizenReport>) => { ctx.onHoverChange(info.object ? { kind: 'report', data: info.object, x: info.x, y: info.y } : null); } });
  }
}

class WildfireEventLayerPlugin implements MapLayerPlugin {
  readonly id = 'wildfire-events';
  readonly label = 'Wildfire Incident Zones';
  readonly description = 'Demonstration wildfire perimeters for planning';
  readonly defaultVisible = true;
  readonly legendSummary = 'Red zone = active or monitored wildfire scenario';

  createLayer(ctx: MapLayerContext): Layer {
    return new ScatterplotLayer<WildfireEvent>({ id: 'wildfire-events-layer', data: ctx.wildfires, pickable: true, stroked: true, filled: true, radiusUnits: 'meters', getPosition: (event) => [event.lng, event.lat], getRadius: (event) => Math.max(420, Math.sqrt(event.acres) * 52), getFillColor: (event) => event.status === 'active' ? [220, 38, 38, 62] : [245, 158, 11, 58], getLineColor: (event) => event.status === 'active' ? [185, 28, 28, 230] : [180, 83, 9, 220], lineWidthMinPixels: 3, updateTriggers: { getRadius: [ctx.wildfires] }, onHover: (info: PickingInfo<WildfireEvent>) => { ctx.onHoverChange(info.object ? { kind: 'wildfire', data: info.object, x: info.x, y: info.y } : null); } });
  }
}

export function createDefaultMapLayerPlugins(): MapLayerPlugin[] {
  return [new ThermalPolygonLayerPlugin(), new HeatDensityLayerPlugin(), new CanopyColumnLayerPlugin(), new SensorGridLayerPlugin(), new CitizenReportLayerPlugin(), new WildfireEventLayerPlugin()];
}
