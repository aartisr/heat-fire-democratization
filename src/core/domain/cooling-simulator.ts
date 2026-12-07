import type {
  CityProfile,
  NeighborhoodTract,
  SimulationInput,
  SimulationResult,
  TractSimulationPreview,
} from '../../shared/schemas/heat.ts';
import { analyzeHeatFireResilience } from './heat-fire-resilience.ts';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export class CoolingInterventionEngine {
  simulate(
    city: CityProfile,
    tracts: NeighborhoodTract[],
    input: SimulationInput,
  ): SimulationResult {
    const targetTracts =
      input.tractId !== null
        ? tracts.filter((t) => t.id === input.tractId)
        : tracts;

    const effectiveTracts = targetTracts.length > 0 ? targetTracts : tracts;
    const isSingleTract = input.tractId !== null && targetTracts.length === 1;
    const scopeLabel = isSingleTract
      ? `${effectiveTracts[0].name}, ${city.name}`
      : `${city.name} Metropolitan Portfolio (${effectiveTracts.length} tracts)`;

    let sumPop = 0;
    let sumWeightedBaseTemp = 0;
    let sumWeightedProjTemp = 0;
    let sumWeightedBaseHvi = 0;
    let sumWeightedProjHvi = 0;
    let sumCanopyDrop = 0;
    let sumRoofDrop = 0;
    let sumPavementDrop = 0;
    let vulnerableResidentsReached = 0;
    let totalCostUsd = 0;
    let annualEnergySavingsMwh = 0;

    const affectedTracts: TractSimulationPreview[] = [];

    for (const tract of effectiveTracts) {
      // Diminishing marginal evapotranspiration returns as canopy approaches 45%
      const canopyRoom = Math.max(0.15, (48 - tract.treeCanopyPct) / 48);
      const canopyCooling =
        (input.canopyIncreasePct / 10) * 1.18 * canopyRoom;

      // Cool roof radiative forcing scales with urban density & existing roof gap
      const roofRoom = Math.max(0.2, (95 - tract.coolRoofPct) / 100);
      const coolRoofCooling =
        (input.coolRoofAdoptionPct / 100) * 1.45 * roofRoom;

      // Reflective pavement cools most strongly in highly impervious corridors
      const imperviousWeight = tract.imperviousSurfacePct / 100;
      const pavementCooling =
        (input.reflectivePavementPct / 100) * 1.15 * imperviousWeight;

      const rawDrop = canopyCooling + coolRoofCooling + pavementCooling;
      // Nonlinear microclimate saturation cap
      const tractTempDrop = Math.min(5.8, rawDrop * 0.94);
      const projectedTemp = Math.max(24, tract.landSurfaceTempC - tractTempDrop);

      const centerDistribution = isSingleTract
        ? input.newCoolingCenters
        : input.newCoolingCenters / Math.max(1, effectiveTracts.length);

      const coolingCenterHviDrop = Math.min(9.5, centerDistribution * 3.4);
      const thermalHviDrop = tractTempDrop * 3.6 + (input.canopyIncreasePct * 0.28);
      const projectedHvi = Math.max(
        6,
        tract.heatVulnerabilityIndex - thermalHviDrop - coolingCenterHviDrop,
      );

      // Cost modeling (realistic civic capital outlays scaled per tract population)
      const households = tract.population / 2.65;
      const canopyCost =
        (input.canopyIncreasePct / 100) * households * 420;
      const roofCost =
        (input.coolRoofAdoptionPct / 100) * households * 610;
      const pavementCost =
        (input.reflectivePavementPct / 100) *
        (tract.imperviousSurfacePct / 100) *
        households *
        340;
      const centerCost = centerDistribution * 485000;

      totalCostUsd += canopyCost + roofCost + pavementCost + centerCost;

      // Peak cooling energy savings in MWh/year
      const tractMwhSaved =
        households *
        (tractTempDrop * 0.42 + (input.coolRoofAdoptionPct / 100) * 0.55);
      annualEnergySavingsMwh += tractMwhSaved;

      if (
        tract.equityPriorityTier === 'critical' ||
        tract.equityPriorityTier === 'elevated'
      ) {
        vulnerableResidentsReached += tract.population;
      }

      sumPop += tract.population;
      sumWeightedBaseTemp += tract.landSurfaceTempC * tract.population;
      sumWeightedProjTemp += projectedTemp * tract.population;
      sumWeightedBaseHvi += tract.heatVulnerabilityIndex * tract.population;
      sumWeightedProjHvi += projectedHvi * tract.population;
      sumCanopyDrop += canopyCooling * tract.population;
      sumRoofDrop += coolRoofCooling * tract.population;
      sumPavementDrop += pavementCooling * tract.population;

      affectedTracts.push({
        tractId: tract.id,
        name: tract.name,
        baselineTempC: round1(tract.landSurfaceTempC),
        projectedTempC: round1(projectedTemp),
        tempDropC: round2(tractTempDrop),
        baselineHvi: round1(tract.heatVulnerabilityIndex),
        projectedHvi: round1(projectedHvi),
      });
    }

    const safePop = Math.max(1, sumPop);
    const baselineTempC = round1(sumWeightedBaseTemp / safePop);
    const projectedTempC = round1(sumWeightedProjTemp / safePop);
    const projectedTempDropC = round2(baselineTempC - projectedTempC);
    const baselineHvi = round1(sumWeightedBaseHvi / safePop);
    const projectedHvi = round1(sumWeightedProjHvi / safePop);
    const hviReductionPoints = round1(baselineHvi - projectedHvi);

    const annualDollarSavings = annualEnergySavingsMwh * 165;
    const paybackYears =
      annualDollarSavings > 1000
        ? round1(Math.min(35, totalCostUsd / annualDollarSavings))
        : 0;

    return {
      cityId: city.id,
      tractId: isSingleTract ? effectiveTracts[0].id : null,
      scopeLabel,
      baselineTempC,
      projectedTempC,
      projectedTempDropC,
      baselineHvi,
      projectedHvi,
      hviReductionPoints,
      residentsProtected: sumPop,
      vulnerableResidentsReached,
      estimatedCostUsd: Math.round(totalCostUsd),
      annualEnergySavingsMwh: Math.round(annualEnergySavingsMwh),
      costPerResidentUsd: Math.round(totalCostUsd / safePop),
      paybackYears,
      resilience: analyzeHeatFireResilience(effectiveTracts),
      breakdown: {
        canopyCoolingC: round2(sumCanopyDrop / safePop),
        coolRoofCoolingC: round2(sumRoofDrop / safePop),
        reflectivePavementCoolingC: round2(sumPavementDrop / safePop),
        coolingCenterHviDrop: round1(
          isSingleTract
            ? Math.min(9.5, input.newCoolingCenters * 3.4)
            : Math.min(
                9.5,
                (input.newCoolingCenters / Math.max(1, effectiveTracts.length)) * 3.4,
              ),
        ),
      },
      affectedTracts: affectedTracts.sort((a, b) => b.tempDropC - a.tempDropC),
    };
  }
}
