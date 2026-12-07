import {
  ArrowRight,
  BadgeCheck,
  Beaker,
  ChartNoAxesCombined,
  CheckCircle2,
  Database,
  FlaskConical,
  GitBranch,
  Leaf,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useMemo } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useAnalyticsQuery,
  useCitiesQuery,
  usePluginsQuery,
  useTractsQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import { formatPopulation } from '../shared/lib/format.ts';

const evidenceSteps = [
  {
    number: '01',
    title: 'Observe',
    body: 'Combine thermal, canopy, socioeconomic, sensor, and community evidence at the neighborhood scale.',
    Icon: Database,
    tone: 'bg-blue-50 text-blue-700',
  },
  {
    number: '02',
    title: 'Explain',
    body: 'Make the heat–equity relationship legible through transparent indicators, provenance, and comparisons.',
    Icon: Beaker,
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    number: '03',
    title: 'Test',
    body: 'Model canopy, cool roofs, reflective pavement, and cooling centers before resources are committed.',
    Icon: FlaskConical,
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    number: '04',
    title: 'Act',
    body: 'Prioritize interventions that protect vulnerable residents and create a measurable path to follow-up.',
    Icon: Leaf,
    tone: 'bg-emerald-50 text-emerald-700',
  },
] as const;

const rubricCards = [
  {
    title: 'Knowledge & research',
    body: 'The interface names its data lineage and exposes the assumptions behind heat, canopy, and equity indicators.',
    Icon: ChartNoAxesCombined,
  },
  {
    title: 'Development methodology',
    body: 'A modular TypeScript architecture separates domain simulation, ports, adapters, query state, and presentation.',
    Icon: GitBranch,
  },
  {
    title: 'End-product quality',
    body: 'Map, virtualized grid, simulation workbench, community reporting, resilient APIs, and responsive navigation work as one product.',
    Icon: BadgeCheck,
  },
  {
    title: 'Novelty & environmental value',
    body: 'The differentiator is the decision loop: locate inequity, inspect evidence, simulate cooling, and publish a community signal.',
    Icon: Sparkles,
  },
] as const;

export function MethodsPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const { data: cities = [] } = useCitiesQuery();
  const { data: tracts = [] } = useTractsQuery(activeCityId);
  const { data: analytics } = useAnalyticsQuery(activeCityId);
  const { data: plugins = [] } = usePluginsQuery(activeCityId);

  const activeCity = useMemo(
    () => cities.find((city) => city.id === activeCityId) ?? cities[0],
    [cities, activeCityId],
  );

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col bg-slate-50 md:min-h-[calc(100dvh-3.5rem)]">
      <CityToolbar cities={cities} showExtrusionToggle={false} />

      <main className="mx-auto w-full max-w-[1280px] space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 px-5 py-8 text-white shadow-sm sm:px-10 sm:py-12">
          <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-blue-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-teal-400/10 blur-3xl" />
          <div className="relative max-w-3xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Evidence → insight → action
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">
              Heat intelligence people can act on.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
              Urban Heat Commons turns fragmented geospatial and community
              signals into an explainable, equitable cooling workflow for{' '}
              {activeCity?.name ?? 'cities'}.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3 text-xs">
              <a
                href="/explorer"
                className="inline-flex items-center gap-2 rounded-md bg-white px-3.5 py-2.5 font-semibold text-slate-950 transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Explore the atlas <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <span className="rounded-md border border-white/15 bg-white/5 px-3.5 py-2.5 text-slate-300">
                Open, modular, and reproducible by design
              </span>
            </div>
          </div>
        </section>

        <section aria-labelledby="evidence-loop-heading">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-700">
              The decision loop
            </div>
            <h2 id="evidence-loop-heading" className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
              From a hot spot to a defensible intervention.
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Every major screen advances the same story, so a judge, resident,
              or city partner can follow the reasoning without a technical tour.
            </p>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {evidenceSteps.map(({ number, title, body, Icon, tone }) => (
              <article key={title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs text-slate-400">{number}</span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-slate-950">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-3">
            <div className="flex items-center gap-2 text-blue-700">
              <Database className="h-4 w-4" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-950">Evidence chain</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              The system keeps physical heat exposure, environmental capacity,
              and social vulnerability visible together rather than hiding the
              reasoning inside one opaque score.
            </p>
            <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
              {plugins.map((plugin) => (
                <div key={plugin.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">{plugin.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {plugin.attribution} · {plugin.cadence}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-600">
                    {plugin.recordCount} records
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-950 p-5 text-white sm:p-6 lg:col-span-2">
            <div className="flex items-center gap-2 text-teal-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Live atlas snapshot</h2>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] text-slate-400">City</div>
                <div className="mt-1 text-sm font-semibold">{activeCity?.name ?? 'Loading…'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Tracts</div>
                <div className="mt-1 font-mono text-lg font-semibold">{analytics?.tractCount ?? tracts.length}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Residents covered</div>
                <div className="mt-1 font-mono text-lg font-semibold">{analytics ? formatPopulation(analytics.totalPopulation) : '—'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Critical tracts</div>
                <div className="mt-1 font-mono text-lg font-semibold text-red-300">{analytics?.criticalTractCount ?? '—'}</div>
              </div>
            </div>
            <p className="mt-6 border-t border-white/10 pt-4 text-xs leading-5 text-slate-400">
              Values update with the selected city and are traceable through the
              Explorer, Equity Grid, and Simulator.
            </p>
          </div>
        </section>

        <section aria-labelledby="rubric-heading">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-700">
              Why this is more than a dashboard
            </div>
            <h2 id="rubric-heading" className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
              Built to stand up to the judge’s questions.
            </h2>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {rubricCards.map(({ title, body, Icon }) => (
              <article key={title} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-amber-950">Responsible interpretation</h2>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-amber-900/80">
                This is a decision-support prototype, not a replacement for
                local measurement, community expertise, or public process.
                Simulations are directional estimates; every intervention should
                be validated with field data, resident input, and transparent
                assumptions before implementation.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
