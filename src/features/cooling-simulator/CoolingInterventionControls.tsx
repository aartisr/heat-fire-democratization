import { Layers, Trees } from 'lucide-react';
import { AppSlider } from '../../shared/ui/primitives.tsx';

const CANOPY_MILESTONES = [
  { pct: 5, label: '+5% Street Infill' },
  { pct: 12, label: '+12% Green Corridors' },
  { pct: 20, label: '+20% Equity Focus' },
  { pct: 30, label: '+30% Forestation Surge' },
] as const;

export function CoolingInterventionControls({
  tractCount,
  canopyIncreasePct,
  onCanopyIncreaseChange,
  showSecondaryLevers,
  onShowSecondaryLeversChange,
  coolRoofAdoptionPct,
  onCoolRoofAdoptionChange,
  reflectivePavementPct,
  onReflectivePavementChange,
  meanSimulatedCanopyPct,
  targetCanopyPct,
}: {
  tractCount: number;
  canopyIncreasePct: number;
  onCanopyIncreaseChange: (value: number) => void;
  showSecondaryLevers: boolean;
  onShowSecondaryLeversChange: (value: boolean) => void;
  coolRoofAdoptionPct: number;
  onCoolRoofAdoptionChange: (value: number) => void;
  reflectivePavementPct: number;
  onReflectivePavementChange: (value: number) => void;
  meanSimulatedCanopyPct: number;
  targetCanopyPct: number;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2"><Trees className="h-4 w-4 text-teal-700" /><span className="text-sm font-semibold text-slate-900">Tree Canopy Expansion Slider</span><span className="text-xs text-slate-400">·</span><span className="font-mono tabular-nums text-sm font-bold text-teal-700">+{canopyIncreasePct}% Coverage</span></div>
          <p className="text-xs text-slate-500 max-w-xl">Increases vegetative shade and evapotranspirative cooling across all {tractCount} census tracts. Drag to observe city-wide cooling response.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {CANOPY_MILESTONES.map((milestone) => <button key={milestone.pct} type="button" onClick={() => onCanopyIncreaseChange(milestone.pct)} className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 ${canopyIncreasePct === milestone.pct ? 'bg-teal-700 text-white' : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50 hover:text-teal-900'}`}>{milestone.label}</button>)}
        </div>
      </div>
      <div className="mt-4 px-1"><AppSlider ariaLabel="Tree canopy coverage expansion range slider" value={canopyIncreasePct} min={0} max={40} step={1} onValueChange={onCanopyIncreaseChange} /><div className="mt-2 flex justify-between text-[11px] font-mono tabular-nums text-slate-500"><span>0% (Existing Baseline)</span><span>+10% Infill</span><span>+20% High Target</span><span>+30% Forestation</span><span>+40% Saturation Max</span></div></div>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between"><button type="button" onClick={() => onShowSecondaryLeversChange(!showSecondaryLevers)} className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"><Layers className="h-3.5 w-3.5" /><span>{showSecondaryLevers ? 'Hide' : 'Show'} Complementary Levers (Cool Roofs & Pavements)</span></button><span className="text-xs text-slate-400 font-mono tabular-nums">Mean Canopy: {meanSimulatedCanopyPct.toFixed(1)}% (Target: {targetCanopyPct}%)</span></div>
        {showSecondaryLevers && <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100"><InterventionSlider label="Cool Roof Adoption" value={coolRoofAdoptionPct} max={80} ariaLabel="Cool roof retrofit adoption slider" onChange={onCoolRoofAdoptionChange} /><InterventionSlider label="Reflective Pavement Coating" value={reflectivePavementPct} max={60} ariaLabel="Reflective pavement coating slider" onChange={onReflectivePavementChange} /></div>}
      </div>
    </div>
  );
}

function InterventionSlider({ label, value, max, ariaLabel, onChange }: { label: string; value: number; max: number; ariaLabel: string; onChange: (value: number) => void }) {
  return <div><div className="mb-1.5 flex justify-between text-xs"><span className="font-medium text-slate-700">{label}</span><span className="font-mono tabular-nums font-semibold text-blue-700">{value}%</span></div><AppSlider ariaLabel={ariaLabel} value={value} min={0} max={max} step={5} onValueChange={onChange} /></div>;
}
