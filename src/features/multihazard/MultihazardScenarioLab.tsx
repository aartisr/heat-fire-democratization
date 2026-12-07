import { AlertTriangle, Building2, Car, CloudFog, Flame, Route, ShieldAlert, Wind } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { useMultihazardReadinessQuery, useMultihazardScenarioQuery, useMultihazardSourceStatusesQuery } from '../../entities/tract/api/use-city-queries.ts';
import { AppSlider } from '../../shared/ui/primitives.tsx';
import type { MultihazardScenarioInput } from '../../shared/schemas/multihazard.ts';
import { ScenarioMetric } from './ScenarioMetric.tsx';

const baselineDefaults = (cityId: MultihazardScenarioInput['cityId']): MultihazardScenarioInput => ({
  cityId,
  smokePenalty: 0,
  windPenalty: 0,
  firePenalty: 0,
  trafficMultiplier: 1,
  closureRate: 0,
  shelterCapacityMultiplier: 1,
  seed: 42,
});

const stressDefaults = (cityId: MultihazardScenarioInput['cityId']): MultihazardScenarioInput => ({
  cityId,
  smokePenalty: 1,
  windPenalty: 0.7,
  firePenalty: 1.5,
  trafficMultiplier: 1.35,
  closureRate: 0.2,
  shelterCapacityMultiplier: 0.75,
  seed: 42,
});

export function MultihazardScenarioLab() {
  const activeCityId = useAtlasStore((state) => state.activeCityId);
  const [scenario, setScenario] = useState(() => stressDefaults(activeCityId));
  const baselineInput = useMemo(() => baselineDefaults(activeCityId), [activeCityId]);
  const stressInput = useMemo(() => ({ ...scenario, cityId: activeCityId }), [scenario, activeCityId]);
  const baseline = useMultihazardScenarioQuery(baselineInput);
  const stress = useMultihazardScenarioQuery(stressInput);
  const sources = useMultihazardSourceStatusesQuery(activeCityId);
  const readiness = useMultihazardReadinessQuery(activeCityId);

  const update = (patch: Partial<MultihazardScenarioInput>) => setScenario((current) => ({ ...current, ...patch }));
  const stressResult = stress.data;
  const baselineResult = baseline.data;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-orange-200 bg-orange-50 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-orange-700">Planning scenario lab</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-orange-950">Find the resilience gap.</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-orange-950/75">Compare baseline refuge access with a transparent heat–smoke–fire disruption scenario. This is a synthetic planning proxy, not an evacuation instruction or emergency forecast.</p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div><h2 className="text-sm font-semibold text-slate-950">Baseline versus stress test</h2><p className="mt-1 text-xs text-slate-500">Same synthetic network and refuge inventory; only scenario assumptions change.</p></div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-600">Seed {scenario.seed}</span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><div className="text-xs font-semibold text-slate-800">Baseline</div><div className="mt-1 text-[11px] text-slate-500">No modeled disruption</div><div className="mt-4 grid grid-cols-2 gap-3">{baselineResult ? <><ScenarioMetric label="Reachable" value={baselineResult.reachablePopulation.toLocaleString()} icon={Route} tone="text-emerald-700" /><ScenarioMetric label="Unmet demand" value={baselineResult.unmetRefugeDemand.toLocaleString()} icon={AlertTriangle} tone="text-slate-900" /><ScenarioMetric label="Route time" value={`${baselineResult.medianRouteMinutes} min`} icon={Car} /><ScenarioMetric label="Capacity" value={baselineResult.availableRefugeCapacity.toLocaleString()} icon={Building2} /></> : <div className="col-span-2 h-32 animate-pulse rounded bg-slate-200" />}</div></div>
            <div className="rounded-lg border border-orange-200 bg-orange-50/60 p-4"><div className="text-xs font-semibold text-orange-950">Stress test</div><div className="mt-1 text-[11px] text-orange-900/65">Current controls below</div><div className="mt-4 grid grid-cols-2 gap-3">{stressResult ? <><ScenarioMetric label="Reachable" value={stressResult.reachablePopulation.toLocaleString()} icon={Route} tone="text-orange-800" /><ScenarioMetric label="Unmet demand" value={stressResult.unmetRefugeDemand.toLocaleString()} icon={AlertTriangle} tone="text-red-800" /><ScenarioMetric label="Route time" value={`${stressResult.medianRouteMinutes} min`} icon={Car} /><ScenarioMetric label="Capacity" value={stressResult.availableRefugeCapacity.toLocaleString()} icon={Building2} /></> : <div className="col-span-2 h-32 animate-pulse rounded bg-orange-100" />}</div></div>
          </div>
          {baselineResult && stressResult && <div className="mt-4 rounded-lg border border-slate-200 bg-slate-950 p-4 text-white"><div className="text-[11px] uppercase tracking-[0.12em] text-slate-400">Scenario delta</div><div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-4"><div><div className="text-[10px] text-slate-400">Reachable change</div><div className="font-mono text-lg font-semibold text-orange-300">{(stressResult.reachablePopulation - baselineResult.reachablePopulation).toLocaleString()}</div></div><div><div className="text-[10px] text-slate-400">Demand change</div><div className="font-mono text-lg font-semibold text-red-300">+{(stressResult.unmetRefugeDemand - baselineResult.unmetRefugeDemand).toLocaleString()}</div></div><div><div className="text-[10px] text-slate-400">Travel change</div><div className="font-mono text-lg font-semibold text-amber-300">{(stressResult.medianRouteMinutes - baselineResult.medianRouteMinutes).toFixed(1)} min</div></div><div><div className="text-[10px] text-slate-400">Confidence</div><div className="font-mono text-lg font-semibold text-teal-300">{Math.round(stressResult.routeConfidence * 100)}%</div></div></div></div>}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2"><Flame className="h-4 w-4 text-orange-700" /><h2 className="text-sm font-semibold text-slate-950">Stress assumptions</h2></div>
          <p className="mt-1 text-xs leading-5 text-slate-500">Adjust one factor at a time to see which disruption creates the largest resilience gap.</p>
          <div className="mt-5 space-y-5">
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><CloudFog className="h-3.5 w-3.5" /> Smoke penalty</span><span className="font-mono">{scenario.smokePenalty.toFixed(1)}×</span></div><AppSlider ariaLabel="Smoke penalty" value={scenario.smokePenalty} min={0} max={4} step={0.1} onValueChange={(value) => update({ smokePenalty: value })} /></div>
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><Wind className="h-3.5 w-3.5" /> Wind penalty</span><span className="font-mono">{scenario.windPenalty.toFixed(1)}×</span></div><AppSlider ariaLabel="Wind penalty" value={scenario.windPenalty} min={0} max={4} step={0.1} onValueChange={(value) => update({ windPenalty: value })} /></div>
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><Flame className="h-3.5 w-3.5" /> Fire exposure</span><span className="font-mono">{scenario.firePenalty.toFixed(1)}×</span></div><AppSlider ariaLabel="Fire exposure penalty" value={scenario.firePenalty} min={0} max={8} step={0.1} onValueChange={(value) => update({ firePenalty: value })} /></div>
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><Car className="h-3.5 w-3.5" /> Traffic multiplier</span><span className="font-mono">{scenario.trafficMultiplier.toFixed(2)}×</span></div><AppSlider ariaLabel="Traffic multiplier" value={scenario.trafficMultiplier} min={0.25} max={4} step={0.05} onValueChange={(value) => update({ trafficMultiplier: value })} /></div>
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><Route className="h-3.5 w-3.5" /> Random closure rate</span><span className="font-mono">{Math.round(scenario.closureRate * 100)}%</span></div><AppSlider ariaLabel="Random closure rate" value={scenario.closureRate} min={0} max={0.8} step={0.05} onValueChange={(value) => update({ closureRate: value })} /></div>
            <div><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-medium text-slate-700"><Building2 className="h-3.5 w-3.5" /> Refuge capacity</span><span className="font-mono">{Math.round(scenario.shelterCapacityMultiplier * 100)}%</span></div><AppSlider ariaLabel="Refuge capacity multiplier" value={scenario.shelterCapacityMultiplier} min={0} max={1} step={0.05} onValueChange={(value) => update({ shelterCapacityMultiplier: value })} /></div>
          </div>
          <div className="mt-5 border-t border-slate-200 pt-4 text-[10px] leading-4 text-slate-500">All outputs are planning proxies based on a deterministic synthetic network. Verify official conditions and guidance before any real-world action.</div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="source-health-heading">
        <div className="flex items-center justify-between gap-3"><div><h2 id="source-health-heading" className="text-sm font-semibold text-slate-950">Source readiness</h2><p className="mt-1 text-xs text-slate-500">The model stays explicit about which evidence is connected, configured, or missing.</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-600">Adapter gate</span></div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{(sources.data ?? []).map((source) => <div key={source.id} className="rounded-lg border border-slate-200 p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-800">{source.label}</span><span className={`h-2 w-2 rounded-full ${source.status === 'connected' ? 'bg-emerald-500' : source.status === 'missing' ? 'bg-slate-300' : 'bg-amber-400'}`} aria-label={source.status} /></div><div className="mt-2 text-[10px] uppercase tracking-[0.1em] text-slate-500">{source.status} · {source.truthStatus}</div><p className="mt-1 text-[10px] leading-4 text-slate-500">{source.detail}</p></div>)}</div>
        {readiness.data && <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="text-xs font-semibold text-slate-900">Release readiness: <span className={readiness.data.status === 'ready' ? 'text-emerald-700' : readiness.data.status === 'partial' ? 'text-amber-700' : 'text-red-700'}>{readiness.data.status}</span></div><div className="text-[10px] text-slate-500">Operational use: disabled by design</div></div><div className="mt-2 flex flex-wrap gap-2 text-[10px]"><span className={`rounded-full px-2 py-1 ${readiness.data.capability.screening ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>Screening {readiness.data.capability.screening ? 'ready' : 'blocked'}</span><span className={`rounded-full px-2 py-1 ${readiness.data.capability.routeComparison ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>Route comparison {readiness.data.capability.routeComparison ? 'ready' : 'blocked'}</span></div>{readiness.data.warnings.length > 0 && <p className="mt-2 text-[10px] leading-4 text-amber-800">{readiness.data.warnings[0]}</p>}</div>}
      </section>
    </div>
  );
}
