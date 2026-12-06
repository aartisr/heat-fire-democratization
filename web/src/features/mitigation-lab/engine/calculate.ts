import { interventionById } from "../domain/intervention-registry";
import type { LabBaseline, LabResult, MitigationScenario } from "../domain/types";
import { composeInfluences } from "./compose-influences";
import { explainShift } from "./explain";
import { coolingContinuity } from "./graph-adapter";
import { radialInfluence } from "./rasterize";

export function calculateScenario(baseline: LabBaseline, scenario: MitigationScenario): LabResult {
  const fields = scenario.interventions.flatMap((placed) => {
    const definition = interventionById(placed.definitionId);
    if (!definition) return [];
    const strength = placed.parameters.strength ?? definition.defaultParameters.strength ?? 0.5;
    const radius = placed.parameters.radius ?? definition.defaultParameters.radius ?? 0.12;
    
    // Mechanism-specific scenario weights. These are planning assumptions, not
    // calibrated city physics; the UI must keep the result labeled as modeled.
    let mechanismMultiplier = 0.62;
    if (definition.mechanisms.includes("canopy_shade") || definition.mechanisms.includes("evapotranspiration")) {
      mechanismMultiplier = 0.72; // High latent cooling & radiative attenuation
    } else if (definition.mechanisms.includes("surface_albedo")) {
      mechanismMultiplier = 0.65; // High shortwave reflection
    } else if (definition.mechanisms.includes("cooling_access")) {
      mechanismMultiplier = 0.80; // Structural graph seam connection
    }

    const field = radialInfluence(baseline.width, baseline.height, placed.geometry, strength * mechanismMultiplier, radius);
    return [field];
  });

  const influence = composeInfluences(fields);
  const priority = new Float32Array(baseline.priority.length);
  let changedCells = 0;
  let totalShift = 0;

  for (let index = 0; index < priority.length; index += 1) {
    const rawShift = influence[index] ?? 0;
    const shift = rawShift * 0.68;
    priority[index] = Math.max(0, Math.min(1, baseline.priority[index] * (1 - shift)));
    if (shift > 0.015) {
      changedCells += 1;
      totalShift += shift;
    }
  }

  const averagePriorityShift = changedCells ? totalShift / changedCells : 0;
  const connectedShare = coolingContinuity(priority, baseline.width, baseline.height);
  const explanation = explainShift(changedCells, averagePriorityShift, scenario.interventions.length);

  return {
    priority,
    changedCells,
    averagePriorityShift,
    connectedShare,
    explanation,
    isDeterministic: true,
  };
}
