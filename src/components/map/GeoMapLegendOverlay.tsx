import type { GeoLayerControls } from './LayerLegend.tsx';
import { LayerLegend } from './LayerLegend.tsx';

export function GeoMapLegendOverlay({ position, controls, onChange, subtitle, heatRangeLabels }: {
  position: 'bottom-left' | 'top-left' | 'bottom-right' | 'top-right';
  controls: GeoLayerControls;
  onChange: (controls: GeoLayerControls) => void;
  subtitle?: string;
  heatRangeLabels?: { cool: string; base: string; severe: string };
}) {
  const positionClass = {
    'bottom-left': 'bottom-4 left-4',
    'top-left': 'top-4 left-4',
    'bottom-right': 'bottom-10 right-4',
    'top-right': 'top-4 right-14',
  }[position];
  return <div className={`absolute z-10 ${positionClass}`}><LayerLegend controls={controls} onChange={onChange} subtitle={subtitle} heatRangeLabels={heatRangeLabels} /></div>;
}
