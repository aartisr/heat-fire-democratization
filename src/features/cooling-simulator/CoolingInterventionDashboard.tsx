import {
  ArrowUpDown,
  Download,
  Filter,
  Flame,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  ThermometerSnowflake,
  Trees,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CoolingInterventionEngine } from '../../core/domain/cooling-simulator.ts';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import {
  formatCurrency,
  formatDeltaTemp,
  formatPopulation,
  formatTemp,
  tierLabel,
} from '../../shared/lib/format.ts';
import type {
  CityProfile,
  NeighborhoodTract,
  SimulationResult,
} from '../../shared/schemas/heat.ts';
import { AppSlider } from '../../shared/ui/primitives.tsx';
import {
  D3CoolingBarChart,
  type NeighborhoodCoolingBarData,
} from './D3CoolingBarChart.tsx';

const CANOPY_MILESTONES = [
  { pct: 5, label: '+5% Street Infill' },
  { pct: 12, label: '+12% Green Corridors' },
  { pct: 20, label: '+20% Equity Focus' },
  { pct: 30, label: '+30% Forestation Surge' },
] as const;

type SortOption = 'cooling-desc' | 'hvi-desc' | 'temp-desc' | 'alpha';
type TierFilter = 'all' | 'critical' | 'elevated' | 'moderate' | 'nominal';

const domainEngine = new CoolingInterventionEngine();

export interface CoolingInterventionDashboardProps {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  onResultChange?: (result: SimulationResult) => void;
  className?: string;
}

export function CoolingInterventionDashboard({
  city,
  tracts,
  onResultChange,
  className = '',
}: CoolingInterventionDashboardProps) {
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const selectTract = useAtlasStore((s) => s.selectTract);
  const showToast = useAtlasStore((s) => s.showToast);

  // Simulation controls state
  const [canopyIncreasePct, setCanopyIncreasePct] = useState<number>(18);
  const [coolRoofAdoptionPct, setCoolRoofAdoptionPct] = useState<number>(20);
  const [reflectivePavementPct, setReflectivePavementPct] = useState<number>(15);
  const [showSecondaryLevers, setShowSecondaryLevers] = useState<boolean>(false);

  // Chart & table controls
  const [sortBy, setSortBy] = useState<SortOption>('cooling-desc');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [comparisonMode, setComparisonMode] = useState<boolean>(false);

  // Compute live simulation across all tracts
  const simulationResult = useMemo<SimulationResult>(() => {
    return domainEngine.simulate(city, tracts, {
      cityId: city.id,
      tractId: null,
      canopyIncreasePct,
      coolRoofAdoptionPct,
      reflectivePavementPct,
      newCoolingCenters: 2,
    });
  }, [
    city,
    tracts,
    canopyIncreasePct,
    coolRoofAdoptionPct,
    reflectivePavementPct,
  ]);

  // Notify parent of updated simulation results safely inside useEffect
  useEffect(() => {
    onResultChange?.(simulationResult);
  }, [simulationResult, onResultChange]);

  // Map simulation output to chart items
  const chartData = useMemo<NeighborhoodCoolingBarData[]>(() => {
    const resultMap = new Map(
      simulationResult.affectedTracts.map((item) => [item.tractId, item]),
    );

    return tracts.map((tract) => {
      const sim = resultMap.get(tract.id);
      const tempDropC = sim ? sim.tempDropC : 0;
      const projectedTempC = sim ? sim.projectedTempC : tract.landSurfaceTempC;
      const projectedCanopyPct = Math.min(
        100,
        Number((tract.treeCanopyPct + canopyIncreasePct).toFixed(1)),
      );

      return {
        tractId: tract.id,
        name: tract.name,
        district: tract.district,
        baselineTempC: tract.landSurfaceTempC,
        projectedTempC,
        tempDropC,
        baselineCanopyPct: tract.treeCanopyPct,
        projectedCanopyPct,
        heatVulnerabilityIndex: tract.heatVulnerabilityIndex,
        equityPriorityTier: tract.equityPriorityTier,
        population: tract.population,
      };
    });
  }, [tracts, simulationResult, canopyIncreasePct]);

  // Filter and sort for visualization and table
  const filteredAndSortedData = useMemo(() => {
    let list = chartData;

    if (tierFilter !== 'all') {
      list = list.filter((d) => d.equityPriorityTier === tierFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.district.toLowerCase().includes(q),
      );
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'cooling-desc') return b.tempDropC - a.tempDropC;
      if (sortBy === 'hvi-desc')
        return b.heatVulnerabilityIndex - a.heatVulnerabilityIndex;
      if (sortBy === 'temp-desc') return b.baselineTempC - a.baselineTempC;
      return a.name.localeCompare(b.name);
    });
  }, [chartData, tierFilter, searchQuery, sortBy]);

  // Calculate highest cooling tract
  const peakCoolingTract = useMemo(() => {
    if (chartData.length === 0) return null;
    return [...chartData].sort((a, b) => b.tempDropC - a.tempDropC)[0];
  }, [chartData]);

  // Current mean canopy vs target
  const meanSimulatedCanopyPct = useMemo(() => {
    if (tracts.length === 0) return 0;
    const sum = tracts.reduce(
      (acc, t) => acc + t.treeCanopyPct + canopyIncreasePct,
      0,
    );
    return Math.min(100, sum / tracts.length);
  }, [tracts, canopyIncreasePct]);

  const handleReset = () => {
    setCanopyIncreasePct(0);
    setCoolRoofAdoptionPct(0);
    setReflectivePavementPct(0);
    selectTract(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'Tract ID',
      'Neighborhood',
      'District',
      'Priority Tier',
      `Baseline Temp (°${temperatureUnit})`,
      `Projected Temp (°${temperatureUnit})`,
      `Cooling Drop (°${temperatureUnit})`,
      'Baseline Canopy (%)',
      'Simulated Canopy (%)',
      'HVI Score',
      'Population',
    ];

    const rows = filteredAndSortedData.map((d) => [
      d.tractId,
      `"${d.name}"`,
      `"${d.district}"`,
      d.equityPriorityTier,
      formatTemp(d.baselineTempC, temperatureUnit).replace('°C', '').replace('°F', ''),
      formatTemp(d.projectedTempC, temperatureUnit).replace('°C', '').replace('°F', ''),
      formatDeltaTemp(-d.tempDropC, temperatureUnit).replace('°C', '').replace('°F', ''),
      d.baselineCanopyPct.toFixed(1),
      d.projectedCanopyPct.toFixed(1),
      d.heatVulnerabilityIndex.toFixed(1),
      d.population,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `${city.id}_canopy_cooling_simulation_${canopyIncreasePct}pct.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${filteredAndSortedData.length} tracts simulation dataset`);
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* 1. Header & Summary Headline */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Cooling Intervention Dashboard
            </h1>
            <span className="text-xs text-slate-400 font-medium">·</span>
            <span className="text-xs text-slate-600 font-medium">
              {city.name}, {city.state}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Simulate neighborhood-level thermal reduction and microclimate
            cooling via urban tree canopy expansion.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Baseline</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Range Slider Control Station */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Trees className="h-4 w-4 text-teal-700" />
              <span className="text-sm font-semibold text-slate-900">
                Tree Canopy Expansion Slider
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="font-mono tabular-nums text-sm font-bold text-teal-700">
                +{canopyIncreasePct}% Coverage
              </span>
            </div>
            <p className="text-xs text-slate-500 max-w-xl">
              Increases vegetative shade and evapotranspirative cooling across
              all {tracts.length} census tracts. Drag to observe city-wide cooling
              response.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CANOPY_MILESTONES.map((m) => (
              <button
                key={m.pct}
                type="button"
                onClick={() => setCanopyIncreasePct(m.pct)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  canopyIncreasePct === m.pct
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50 hover:text-teal-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 px-1">
          <AppSlider
            ariaLabel="Tree canopy coverage expansion range slider"
            value={canopyIncreasePct}
            min={0}
            max={40}
            step={1}
            onValueChange={setCanopyIncreasePct}
          />
          <div className="mt-2 flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
            <span>0% (Existing Baseline)</span>
            <span>+10% Infill</span>
            <span>+20% High Target</span>
            <span>+30% Forestation</span>
            <span>+40% Saturation Max</span>
          </div>
        </div>

        {/* Optional Secondary Levers Toggle */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowSecondaryLevers(!showSecondaryLevers)}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                {showSecondaryLevers ? 'Hide' : 'Show'} Complementary Levers
                (Cool Roofs & Pavements)
              </span>
            </button>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Mean Canopy: {meanSimulatedCanopyPct.toFixed(1)}% (Target:{' '}
              {city.targetCanopyPct}%)
            </span>
          </div>

          {showSecondaryLevers && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Cool Roof Adoption
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-blue-700">
                    {coolRoofAdoptionPct}%
                  </span>
                </div>
                <AppSlider
                  ariaLabel="Cool roof retrofit adoption slider"
                  value={coolRoofAdoptionPct}
                  min={0}
                  max={80}
                  step={5}
                  onValueChange={setCoolRoofAdoptionPct}
                />
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Reflective Pavement Coating
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-blue-700">
                    {reflectivePavementPct}%
                  </span>
                </div>
                <AppSlider
                  ariaLabel="Reflective pavement coating slider"
                  value={reflectivePavementPct}
                  min={0}
                  max={60}
                  step={5}
                  onValueChange={setReflectivePavementPct}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Key Impact KPI Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ThermometerSnowflake className="h-3.5 w-3.5 text-teal-700" />
            <span>City Mean Temp Drop</span>
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-teal-700">
            {formatDeltaTemp(
              -simulationResult.projectedTempDropC,
              temperatureUnit,
            )}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
            {formatTemp(simulationResult.baselineTempC, temperatureUnit)} →{' '}
            {formatTemp(simulationResult.projectedTempC, temperatureUnit)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Flame className="h-3.5 w-3.5 text-amber-700" />
            <span>Peak Neighborhood Drop</span>
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {peakCoolingTract
              ? formatDeltaTemp(-peakCoolingTract.tempDropC, temperatureUnit)
              : '-0.0°'}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-600">
            {peakCoolingTract ? peakCoolingTract.name : 'All tracts'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5 text-blue-700" />
            <span>Priority Residents Benefited</span>
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatPopulation(simulationResult.vulnerableResidentsReached)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            In Critical & Elevated tracts
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-teal-700" />
            <span>Est. Energy Saved</span>
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatPopulation(simulationResult.annualEnergySavingsMwh)} MWh
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            ~{formatCurrency(simulationResult.annualEnergySavingsMwh * 165)}/yr
            savings
          </div>
        </div>
      </div>

      {/* 4. Dynamic D3 Bar Chart Section */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Simulated Temperature Reduction by Neighborhood
            </h2>
            <p className="text-xs text-slate-500">
              Dynamic D3 bar chart mapping evapotranspiration and shade cooling
              across all {filteredAndSortedData.length} tracts
            </p>
          </div>

          {/* Chart Controls Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setComparisonMode(false)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 transition-colors ${
                  !comparisonMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cooling Drop (ΔT)
              </button>
              <button
                type="button"
                onClick={() => setComparisonMode(true)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 transition-colors ${
                  comparisonMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Before vs After
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <select
                aria-label="Sort neighborhood bars"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                <option value="cooling-desc">Highest Cooling Gain</option>
                <option value="hvi-desc">Highest Vulnerability (HVI)</option>
                <option value="temp-desc">Highest Baseline Temp</option>
                <option value="alpha">Alphabetical Name</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tier filter strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-600">Filter Tier:</span>
            {(
              [
                { id: 'all', label: `All (${chartData.length})` },
                { id: 'critical', label: 'Critical' },
                { id: 'elevated', label: 'Elevated' },
                { id: 'moderate', label: 'Moderate' },
                { id: 'nominal', label: 'Nominal' },
              ] as const
            ).map((tier) => (
              <button
                key={tier.id}
                type="button"
                onClick={() => setTierFilter(tier.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-xs transition-colors ${
                  tierFilter === tier.id
                    ? 'bg-slate-900 text-white font-medium'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs">
            {!comparisonMode ? (
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
                  <span>Standard Cooling</span>
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-800" />
                  <span>Critical Priority Tract</span>
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-900" />
                  <span>City Mean Benchmark</span>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm bg-orange-600" />
                  <span>Baseline Surface Temp</span>
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
                  <span>Projected Post-Canopy Temp</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Dynamic D3 Chart Canvas */}
        <div className="mt-4 min-h-[380px]">
          {filteredAndSortedData.length > 0 ? (
            <D3CoolingBarChart
              data={filteredAndSortedData}
              cityMeanDropC={simulationResult.projectedTempDropC}
              temperatureUnit={temperatureUnit}
              selectedTractId={selectedTractId}
              onSelectTract={(id) => selectTract(id === selectedTractId ? null : id)}
              height={380}
              comparisonMode={comparisonMode}
            />
          ) : (
            <div className="flex h-64 items-center justify-center text-xs text-slate-500">
              No neighborhoods matching the selected filters.
            </div>
          )}
        </div>
      </div>

      {/* 5. Detailed Neighborhood Impact Data Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 p-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Neighborhood Cooling Impact Ledger
            </h3>
            <p className="text-xs text-slate-500">
              Click any row to highlight its corresponding bar on the D3 chart
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search neighborhood or district..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-medium">Neighborhood</th>
                <th className="px-4 py-2.5 font-medium">District</th>
                <th className="px-4 py-2.5 text-right font-medium">Canopy Cover</th>
                <th className="px-4 py-2.5 text-right font-medium">Baseline Temp</th>
                <th className="px-4 py-2.5 text-right font-medium">Projected Temp</th>
                <th className="px-4 py-2.5 text-right font-medium">Net Cooling Gain</th>
                <th className="px-4 py-2.5 text-right font-medium">HVI Tier</th>
                <th className="px-4 py-2.5 text-right font-medium">Residents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAndSortedData.map((row) => {
                const isSelected = row.tractId === selectedTractId;
                return (
                  <tr
                    key={row.tractId}
                    onClick={() =>
                      selectTract(isSelected ? null : row.tractId)
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80 font-medium'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{row.district}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {row.baselineCanopyPct.toFixed(1)}% →{' '}
                      <span className="font-semibold text-teal-700">
                        {row.projectedCanopyPct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {formatTemp(row.baselineTempC, temperatureUnit)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatTemp(row.projectedTempC, temperatureUnit)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-teal-700">
                      {formatDeltaTemp(-row.tempDropC, temperatureUnit)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium">
                      <span
                        className={
                          row.equityPriorityTier === 'critical'
                            ? 'text-red-700'
                            : row.equityPriorityTier === 'elevated'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }
                      >
                        {tierLabel(row.equityPriorityTier)} (
                        {row.heatVulnerabilityIndex.toFixed(0)})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {formatPopulation(row.population)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
