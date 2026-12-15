import type { GeoLayerControls } from './LayerLegend.tsx';

export function getGeoMapLayerPlan(controls: GeoLayerControls, interactive: boolean) {
  return {
    heat: { visible: interactive && controls.heatIsland.visible, opacity: controls.heatIsland.opacity },
    canopy: { visible: interactive && controls.treeCanopy.visible, civicVisible: controls.treeCanopy.visible, opacity: controls.treeCanopy.opacity },
    sensors: { visible: interactive && controls.sensors.visible, opacity: controls.sensors.opacity },
    reportsVisible: interactive,
  };
}
