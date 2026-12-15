import { useEffect, useMemo, useState } from 'react';
import { CoolingInterventionEngine } from '../../core/domain/cooling-simulator.ts';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import type {
  CityProfile,
  NeighborhoodTract,
  SimulationResult,
} from '../../shared/schemas/heat.ts';
import type { NeighborhoodCoolingBarData } from './D3CoolingBarChart.tsx';
import {
  buildNeighborhoodCoolingData,
  buildCoolingSimulationCsvExport,
  filterAndSortNeighborhoodCoolingData,
  meanProjectedCanopy,
  type SortOption,
  type TierFilter,
} from './dashboard-model.ts';
import { CoolingKpiStrip } from './CoolingKpiStrip.tsx';
import { CoolingImpactLedger } from './CoolingImpactLedger.tsx';
import { CoolingChartPanel } from './CoolingChartPanel.tsx';
import { CoolingInterventionControls } from './CoolingInterventionControls.tsx';
import { CoolingDashboardHeader } from './CoolingDashboardHeader.tsx';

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
    return buildNeighborhoodCoolingData(tracts, simulationResult, canopyIncreasePct);
  }, [tracts, simulationResult, canopyIncreasePct]);

  // Filter and sort for visualization and table
  const filteredAndSortedData = useMemo(() => {
    return filterAndSortNeighborhoodCoolingData(chartData, tierFilter, searchQuery, sortBy);
  }, [chartData, tierFilter, searchQuery, sortBy]);

  // Calculate highest cooling tract
  const peakCoolingTract = useMemo(() => {
    if (chartData.length === 0) return null;
    return [...chartData].sort((a, b) => b.tempDropC - a.tempDropC)[0];
  }, [chartData]);

  // Current mean canopy vs target
  const meanSimulatedCanopyPct = useMemo(() => {
    if (tracts.length === 0) return 0;
    return meanProjectedCanopy(tracts, canopyIncreasePct);
  }, [tracts, canopyIncreasePct]);

  const handleReset = () => {
    setCanopyIncreasePct(0);
    setCoolRoofAdoptionPct(0);
    setReflectivePavementPct(0);
    selectTract(null);
  };

  const handleExportCsv = () => {
    const exportData = buildCoolingSimulationCsvExport(
      filteredAndSortedData,
      city.id,
      canopyIncreasePct,
      temperatureUnit,
    );
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(exportData.content));
    link.setAttribute('download', exportData.filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${exportData.rowCount} tracts simulation dataset`);
  };

  return (
    <div className={`space-y-6 ${className}`}>
      <CoolingDashboardHeader cityName={city.name} state={city.state} onReset={handleReset} onExport={handleExportCsv} />

      <CoolingInterventionControls tractCount={tracts.length} canopyIncreasePct={canopyIncreasePct} onCanopyIncreaseChange={setCanopyIncreasePct} showSecondaryLevers={showSecondaryLevers} onShowSecondaryLeversChange={setShowSecondaryLevers} coolRoofAdoptionPct={coolRoofAdoptionPct} onCoolRoofAdoptionChange={setCoolRoofAdoptionPct} reflectivePavementPct={reflectivePavementPct} onReflectivePavementChange={setReflectivePavementPct} meanSimulatedCanopyPct={meanSimulatedCanopyPct} targetCanopyPct={city.targetCanopyPct} />

      {/* 3. Key Impact KPI Metrics Strip */}
      <CoolingKpiStrip
        result={simulationResult}
        temperatureUnit={temperatureUnit}
        peakTract={peakCoolingTract}
      />

      <CoolingChartPanel rows={filteredAndSortedData} chartCount={chartData.length} cityMeanDropC={simulationResult.projectedTempDropC} temperatureUnit={temperatureUnit} selectedTractId={selectedTractId} comparisonMode={comparisonMode} sortBy={sortBy} tierFilter={tierFilter} onComparisonModeChange={setComparisonMode} onSortChange={setSortBy} onTierFilterChange={setTierFilter} onSelectTract={(id) => selectTract(id === selectedTractId ? null : id)} />

      <CoolingImpactLedger
        rows={filteredAndSortedData}
        temperatureUnit={temperatureUnit}
        selectedTractId={selectedTractId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectTract={selectTract}
      />
    </div>
  );
}
