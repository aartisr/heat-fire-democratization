import type { HeatSinkRankedZone } from "./types";

export type AddressAdviceRole = "renter" | "owner" | "community" | "organization";
export type ApproximatePlaceMode = "label" | "study_area";
export type ExposureProfile = "standard" | "top_floor" | "west_glass" | "outdoor_commute";
export type BudgetTier = "zero" | "diy" | "upgrade" | "community";
export type HeatSeverity = "warm" | "heatwave" | "extreme";
export type HouseholdSensitivity = "older_adult" | "cost_constrained" | "respiratory" | "outdoor_worker";
export type PlanLanguage = "en" | "es" | "ht" | "pt" | "vi" | "zh";

export type AddressAdviceInput = {
  placeLabel: string;
  cityId: string;
  placeMode: ApproximatePlaceMode;
  coarseAreaId: string;
  role: AddressAdviceRole;
};

export type CoolingProfileOptions = {
  exposure: ExposureProfile;
  budgetTier: BudgetTier;
  heatSeverity: HeatSeverity;
  sensitivities: HouseholdSensitivity[];
  language: PlanLanguage;
};

export type ActionGroup = {
  eyebrow: string;
  title: string;
  description: string;
  actions: string[];
  sources: AddressAdviceSourceId[];
};

export type AddressAdviceSourceId = "cdc" | "uswds" | "epa";

export const addressAdviceSources: Record<AddressAdviceSourceId, { label: string; url: string; use: string }> = {
  cdc: {
    label: "CDC heat guidance",
    url: "https://www.cdc.gov/extreme-heat/prevention/index.html",
    use: "Basis for heat-safety information and links.",
  },
  uswds: {
    label: "USWDS address guidance",
    url: "https://designsystem.digital.gov/patterns/create-a-user-profile/address/",
    use: "Basis for clear location-input and privacy cues.",
  },
  epa: {
    label: "EPA EnviroAtlas data scale",
    url: "https://www.epa.gov/enviroatlas/about-data",
    use: "Basis for describing evidence scale and limits.",
  },
};

const roleCopy: Record<AddressAdviceRole, { label: string; siteActions: string[] }> = {
  renter: {
    label: "I rent",
    siteActions: [
      "Check what window shading or portable cooling options your lease permits.",
      "Ask the landlord about cooling maintenance, exterior shade, and building heat protections.",
      "If the issue affects neighbors, bring a specific question to a tenant group or local housing resource.",
    ],
  },
  owner: {
    label: "I own or manage a home",
    siteActions: [
      "Before planned roof work, ask a qualified professional about cool-roof, insulation, and air-sealing options.",
      "Protect healthy existing trees and investigate a feasible shade or planting site with utility, drainage, and maintenance checks.",
      "Check local incentives, permits, and contractor requirements before committing to a project.",
    ],
  },
  community: {
    label: "I work with neighbors",
    siteActions: [
      "Identify one route, stop, crossing, school path, or public space that needs a shade or cooling-access review.",
      "Invite people who use the place to name what the map may miss: access, safety, hours, shade, or maintenance.",
      "Ask a local steward for a bounded response such as a site visit, shade audit, or cooling-resource update.",
    ],
  },
  organization: {
    label: "I represent an organization",
    siteActions: [
      "Choose one public-interest location and name the decision this evidence could inform.",
      "Pair a site observation with a local data steward, an accountable decision owner, and community review.",
      "Propose a bounded pilot with before-and-after measures rather than a promised temperature outcome.",
    ],
  },
};

export const addressAdviceRoles = (Object.entries(roleCopy) as Array<[AddressAdviceRole, typeof roleCopy[AddressAdviceRole]]>)
  .map(([value, entry]) => ({ value, label: entry.label }));

export const addressAdviceStudyCities = [
  {
    id: "boston",
    label: "Boston, MA · bundled study city",
    coarseAreas: [
      { id: "north", label: "Northern study area" },
      { id: "central", label: "Central study area" },
      { id: "south", label: "Southern study area" },
      { id: "east", label: "Eastern study area" },
      { id: "west", label: "Western study area" },
    ],
  },
];

const zipCodePattern = /^\s*\d{5}(?:-\d{4})?\s*$/;
const streetAddressLikePattern = /^\s*\d{1,6}\s+[a-z#]/i;
const coordinatePattern = /^\s*[+-]?\d{1,3}(?:\.\d+)?\s*,\s*[+-]?\d{1,3}(?:\.\d+)?\s*$/;

export function approximatePlaceError(value: string): string | null {
  if (coordinatePattern.test(value)) {
    return "Use a neighborhood, ZIP code, intersection, or rough study area—not precise coordinates.";
  }
  if (!zipCodePattern.test(value) && streetAddressLikePattern.test(value)) {
    return "Use a neighborhood, ZIP code, intersection, or rough study area—not a street address.";
  }
  return null;
}

export function buildAddressAdvicePlan(input: AddressAdviceInput): ActionGroup[] {
  const site = roleCopy[input.role];
  return [
    {
      eyebrow: "During heat",
      title: "Stay safe first",
      description: "Use official heat and local public-health guidance for today’s conditions.",
      actions: [
        "Find air-conditioned space, drink water regularly, and plan shade and rest breaks.",
        "Check on neighbors, friends, and family who may need support.",
        "Use local emergency services for urgent symptoms or a heat emergency.",
      ],
      sources: ["cdc"],
    },
    {
      eyebrow: "For your role",
      title: "Investigate what you can influence",
      description: `These are questions to explore as someone who says: “${site.label}.”`,
      actions: site.siteActions,
      sources: ["epa"],
    },
    {
      eyebrow: "For the block",
      title: "Turn a concern into shared evidence",
      description: "A map can point to a question; local observation helps test it.",
      actions: [
        "Record a non-identifying observation: date, time, public location, and what you noticed.",
        "Choose one claim to verify, such as a shade gap, a hot waiting area, or an inaccessible cooling resource.",
        "Bring the observation to a relevant local steward and request one bounded next step.",
      ],
      sources: ["epa"],
    },
  ];
}

export function displayPlace(input: AddressAdviceInput): string {
  const label = input.placeLabel.trim();
  if (input.placeMode === "study_area") {
    const city = addressAdviceStudyCities.find((entry) => entry.id === input.cityId);
    return city?.coarseAreas.find((area) => area.id === input.coarseAreaId)?.label ?? "your selected study area";
  }
  return label || "your selected area";
}

export const phaseTwoComprehensionChecks = [
  "The page states that a street address is not accepted in this phase.",
  "The page states that the place label stays in the browser and is not sent to the evidence service.",
  "The evidence card labels its scale and states that no spectral result is shown.",
] as const;

export const addressAdviceLimits = [
  "This tool does not measure indoor temperature or personal heat risk.",
  "It does not inspect a parcel, certify a property, or guarantee the impact of an action.",
  "A spectral result is shown only when supported neighborhood-scale data and its documented quality checks are available.",
];

export type PersonalizedIntervention = {
  id: string;
  title: string;
  horizon: "Next 2 hours" | "This week" | "This season" | "Block coalition";
  timingWindow: string;
  costRange: string;
  budgetTier: BudgetTier;
  mechanism: string;
  estimatedEffectNote: string;
  reliefDeltaC: number;
  programOrRight: string;
  roles: AddressAdviceRole[];
  exposures: ExposureProfile[];
  sensitivities: HouseholdSensitivity[];
  steps: string;
};

const INTERVENTION_CATALOG: PersonalizedIntervention[] = [
  {
    id: "night-flush-timing",
    title: "Timed cross-ventilation & morning seal",
    horizon: "Next 2 hours",
    timingWindow: "Open ~9 PM–8 AM · Seal ~9 AM–8 PM",
    costRange: "$0",
    budgetTier: "zero",
    mechanism: "Thermal flywheel purge: replaces stored daytime heat only when outdoor air is cooler than indoor air.",
    estimatedEffectNote: "Illustrative indoor peak delay of 1.2–2.2 °C in multi-story units when outdoor night air drops below 23 °C.",
    reliefDeltaC: 1.5,
    programOrRight: "CDC & ASHRAE passive ventilation practice",
    roles: ["renter", "owner", "community", "organization"],
    exposures: ["standard", "top_floor", "west_glass", "outdoor_commute"],
    sensitivities: ["cost_constrained", "older_adult", "respiratory"],
    steps: "Check outdoor vs. indoor feel before opening windows; close sunlit blinds before 9:30 AM and only flush once evening breeze cools below room air.",
  },
  {
    id: "cooling-center-transit",
    title: "Identify cool refuge hours & shaded travel window",
    horizon: "Next 2 hours",
    timingWindow: "Plan arrival before 11:30 AM peak",
    costRange: "$0 (free transit / public libraries & BCYF centers)",
    budgetTier: "zero",
    mechanism: "Physiological core-temperature recovery (2+ hours in conditioned space slows cumulative heat strain).",
    estimatedEffectNote: "Prevents multi-day heat accumulation when indoor nights remain above 26 °C (80 °F).",
    reliefDeltaC: 0.4,
    programOrRight: "Boston 311 · BPL branches & BCYF cooling centers",
    roles: ["renter", "owner", "community", "organization"],
    exposures: ["standard", "top_floor", "west_glass", "outdoor_commute"],
    sensitivities: ["older_adult", "cost_constrained", "respiratory", "outdoor_worker"],
    steps: "Confirm library or community-center AC hours by calling 311 before leaving; pair with a buddy check-in for elders living alone.",
  },
  {
    id: "exterior-shade-screen",
    title: "Block west/south solar gain outside the glass",
    horizon: "This week",
    timingWindow: "Install before next multi-day heat wave",
    costRange: "$25–$120 DIY",
    budgetTier: "diy",
    mechanism: "Intercepts solar radiation before it warms window glass and interior drywall (far higher leverage than indoor curtains).",
    estimatedEffectNote: "Illustrative 35–65% drop in direct afternoon solar heat gain on west-facing windows.",
    reliefDeltaC: 1.7,
    programOrRight: "Lease check for removable tension solar screens / exterior awnings",
    roles: ["renter", "owner"],
    exposures: ["west_glass", "top_floor", "standard"],
    sensitivities: ["cost_constrained", "older_adult"],
    steps: "Start with removable tension mesh screens, exterior bamboo blinds, or light-colored blackout backing facing outward where lease-permitted.",
  },
  {
    id: "fan-evaporative-safety",
    title: "Safe airflow & fan temperature cutoff check",
    horizon: "Next 2 hours",
    timingWindow: "Use fans safely; pause convective heating > 99 °F",
    costRange: "$0–$45",
    budgetTier: "diy",
    mechanism: "Increases sweat evaporation below ~35–37 °C air temperature; above ~37 °C dry air, fans can accelerate heat gain unless paired with cooling centers.",
    estimatedEffectNote: "Extends comfort range by ~1.5–2.5 °C in moderate indoor humidity when paired with damp skin/hydration.",
    reliefDeltaC: 0.7,
    programOrRight: "CDC Extreme Heat Fan Guidance",
    roles: ["renter", "owner", "community"],
    exposures: ["top_floor", "west_glass", "standard"],
    sensitivities: ["older_adult", "cost_constrained", "respiratory"],
    steps: "Set a box fan blowing outward at a hot upper window after sunset to pull cooler air through shaded rooms; shift to cooled public spaces if room air approaches 95+ °F.",
  },
  {
    id: "mass-save-weatherization",
    title: "No-cost attic air sealing, insulation & utility relief check",
    horizon: "This season",
    timingWindow: "Schedule ahead of summer utility peak",
    costRange: "$0–$500 after rebates (up to 100% covered for income-eligible renters & owners)",
    budgetTier: "upgrade",
    mechanism: "Reduces conductive roof-to-ceiling heat flux into top-floor rooms and cuts summer AC electricity demand.",
    estimatedEffectNote: "Top-floor radiant load drops substantially when attic R-value and bypasses are sealed.",
    reliefDeltaC: 1.9,
    programOrRight: "Mass Save Home Energy Assessment · MA LIHEAP & Discount Rate",
    roles: ["owner", "renter"],
    exposures: ["top_floor", "west_glass", "standard"],
    sensitivities: ["cost_constrained", "older_adult", "respiratory"],
    steps: "Renters in 1–4 unit buildings and homeowners can request a Mass Save assessment and income-eligible AC/heat-pump incentives or utility discount rates.",
  },
  {
    id: "cool-roof-envelope",
    title: "High-albedo cool roof & heat-pump assessment",
    horizon: "This season",
    timingWindow: "Align with scheduled roof replacement or HVAC cycle",
    costRange: "$1,200–$5,000+ (before rebates)",
    budgetTier: "upgrade",
    mechanism: "Raises roof solar reflectance from ~0.10 to >0.65, cutting midday roof surface temperature and conductive attic heating.",
    estimatedEffectNote: "Published benchmark programs indicate multi-degree roof-surface reduction paired with high-efficiency cooling.",
    reliefDeltaC: 2.1,
    programOrRight: "Mass Save Whole-Home / Partial-Home Heat Pump Rebates · EPA Cool Roof guidance",
    roles: ["owner", "organization"],
    exposures: ["top_floor", "standard", "west_glass"],
    sensitivities: ["cost_constrained", "older_adult"],
    steps: "Obtain 2–3 written quotes comparing reflective roof membrane/coating options, attic ventilation, and cold-climate heat pumps that also dehumidify.",
  },
  {
    id: "corridor-shade-steward",
    title: "Request a bus-stop, crosswalk & schoolyard shade audit",
    horizon: "Block coalition",
    timingWindow: "Document 2 PM–5 PM peak conditions with 1 non-identifying note",
    costRange: "$0 civic filing · $5k–$75k municipal grant scope",
    budgetTier: "community",
    mechanism: "Bridges pedestrian thermal bottlenecks (Cheeger seams / unshaded transit stops) where riders wait without refuge.",
    estimatedEffectNote: "Shaded structures and canopy corridors reduce mean radiant temperature along exposed walking paths.",
    reliefDeltaC: 1.4,
    programOrRight: "Boston 311 Street Trees · MBTA Bus Stop Shade / Municipal Forestry",
    roles: ["community", "organization", "renter", "owner"],
    exposures: ["outdoor_commute", "standard", "west_glass"],
    sensitivities: ["outdoor_worker", "older_adult", "respiratory"],
    steps: "Log the intersection, time of day, and transit line without resident identifiers; attach a bounded request for a shade canopy or tree pit review.",
  },
  {
    id: "hydration-shift-protocol",
    title: "Errand & outdoor work shift + electrolyte hydration plan",
    horizon: "Next 2 hours",
    timingWindow: "Complete exposed outdoor tasks before 10:30 AM or after 6:30 PM",
    costRange: "$0–$15",
    budgetTier: "diy",
    mechanism: "Reduces metabolic heat production during peak solar irradiance and prevents progressive dehydration.",
    estimatedEffectNote: "Avoids peak solar + pavement re-radiation load during the 12:30 PM–5:30 PM hazard plateau.",
    reliefDeltaC: 0.6,
    programOrRight: "OSHA Water · Rest · Shade & CDC heat prevention",
    roles: ["renter", "owner", "community", "organization"],
    exposures: ["outdoor_commute", "standard"],
    sensitivities: ["outdoor_worker", "older_adult", "respiratory"],
    steps: "Drink cool water every 20 minutes during outdoor activity, wear light loose breathable fabric, and take mandatory shaded breaks before feeling dizzy.",
  },
];

const BUDGET_ORDER: Record<BudgetTier, number> = {
  zero: 0,
  diy: 1,
  upgrade: 2,
  community: 3,
};

export function buildPersonalizedInterventions(
  input: AddressAdviceInput,
  profile: CoolingProfileOptions,
): PersonalizedIntervention[] {
  const maxBudgetRank = BUDGET_ORDER[profile.budgetTier];
  const scored = INTERVENTION_CATALOG.map((item) => {
    let score = 0;
    if (item.roles.includes(input.role)) score += 4;
    if (item.exposures.includes(profile.exposure)) score += 4;
    const itemBudget = BUDGET_ORDER[item.budgetTier];
    if (itemBudget <= maxBudgetRank) {
      score += 3;
    } else if (profile.budgetTier === "zero" && itemBudget > 0) {
      score -= 4;
    }
    for (const sensitivity of profile.sensitivities) {
      if (item.sensitivities.includes(sensitivity)) {
        score += 2;
      }
    }
    if (item.horizon === "Next 2 hours") score += 1;
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || b.item.reliefDeltaC - a.item.reliefDeltaC);
  return scored.slice(0, 6).map((entry) => entry.item);
}

export type DiurnalWindowKind = "flush" | "seal" | "peak_care";

export type DiurnalHourPoint = {
  hour: number;
  label: string;
  outdoorC: number;
  unmitigatedIndoorC: number;
  plannedIndoorC: number;
  windowKind: DiurnalWindowKind;
  guidance: string;
};

export type DiurnalSimulationResult = {
  points: DiurnalHourPoint[];
  peakOutdoorC: number;
  peakUnmitigatedIndoorC: number;
  peakPlannedIndoorC: number;
  estimatedIndoorPeakReliefC: number;
  morningSealHour: number;
  eveningFlushHour: number;
};

const SEVERITY_BASELINES: Record<HeatSeverity, { minC: number; maxC: number }> = {
  warm: { minC: 20.5, maxC: 30.0 },
  heatwave: { minC: 23.8, maxC: 33.8 },
  extreme: { minC: 26.2, maxC: 37.2 },
};

const EXPOSURE_PENALTY_C: Record<ExposureProfile, number> = {
  standard: 0.4,
  top_floor: 2.8,
  west_glass: 2.3,
  outdoor_commute: 1.0,
};

export function simulateDiurnalComfort(params: {
  heatSeverity: HeatSeverity;
  exposure: ExposureProfile;
  checkedReliefC: number;
}): DiurnalSimulationResult {
  const { minC, maxC } = SEVERITY_BASELINES[params.heatSeverity];
  const amp = (maxC - minC) / 2;
  const meanC = (maxC + minC) / 2;
  const exposurePenalty = EXPOSURE_PENALTY_C[params.exposure];
  const boundedRelief = Math.max(0, Math.min(4.2, params.checkedReliefC));

  const points: DiurnalHourPoint[] = [];
  let peakOutdoorC = -Infinity;
  let peakUnmitigatedIndoorC = -Infinity;
  let peakPlannedIndoorC = -Infinity;
  let morningSealHour = 9;
  let eveningFlushHour = 21;
  let foundMorningSeal = false;
  let foundEveningFlush = false;

  for (let hour = 5; hour <= 24; hour += 1) {
    const wrappedHour = hour === 24 ? 0 : hour;
    const outdoorPhase = ((hour - 15) / 24) * 2 * Math.PI;
    const outdoorC = Number((meanC + amp * Math.cos(outdoorPhase)).toFixed(1));

    // Indoor temperature in unshaded urban housing peaks ~2h later and sheds heat slowly overnight.
    const indoorPhase = ((hour - 17.2) / 24) * 2 * Math.PI;
    const westAfternoonBump = params.exposure === "west_glass" && hour >= 14 && hour <= 19
      ? 1.4 * Math.sin(((hour - 14) / 5) * Math.PI)
      : 0;
    const unmitigatedBase = meanC + 1.8 + exposurePenalty + (amp * 0.72) * Math.cos(indoorPhase) + westAfternoonBump;
    const unmitigatedIndoorC = Number(unmitigatedBase.toFixed(1));

    const afternoonDamping = hour >= 11 && hour <= 21 ? 1.0 : 0.65;
    const plannedIndoorC = Number(Math.max(minC + 1.2, unmitigatedBase - boundedRelief * afternoonDamping).toFixed(1));

    let windowKind: DiurnalWindowKind = "seal";
    let guidance = "Keep sunlit blinds shut and limit oven/dryer heat indoors.";

    if (outdoorC <= plannedIndoorC - 0.3 && (hour <= 10 || hour >= 20)) {
      windowKind = "flush";
      guidance = "Outdoor air is cooler than indoors—open cross-windows and flush warm room air.";
      if (hour >= 18 && !foundEveningFlush) {
        eveningFlushHour = hour;
        foundEveningFlush = true;
      }
    } else if (hour >= 13 && hour <= 18) {
      windowKind = "peak_care";
      guidance = "Peak thermal load—stay hydrated, pause strenuous outdoor errands, use AC or cooling center if needed.";
    } else if (hour >= 8 && hour <= 12 && !foundMorningSeal) {
      morningSealHour = hour;
      foundMorningSeal = true;
    }

    if (outdoorC > peakOutdoorC) peakOutdoorC = outdoorC;
    if (unmitigatedIndoorC > peakUnmitigatedIndoorC) peakUnmitigatedIndoorC = unmitigatedIndoorC;
    if (plannedIndoorC > peakPlannedIndoorC) peakPlannedIndoorC = plannedIndoorC;

    const displayHour = wrappedHour === 0 ? "12 AM" : wrappedHour < 12 ? `${wrappedHour} AM` : wrappedHour === 12 ? "12 PM" : `${wrappedHour - 12} PM`;
    points.push({
      hour,
      label: displayHour,
      outdoorC,
      unmitigatedIndoorC,
      plannedIndoorC,
      windowKind,
      guidance,
    });
  }

  return {
    points,
    peakOutdoorC: Number(peakOutdoorC.toFixed(1)),
    peakUnmitigatedIndoorC: Number(peakUnmitigatedIndoorC.toFixed(1)),
    peakPlannedIndoorC: Number(peakPlannedIndoorC.toFixed(1)),
    estimatedIndoorPeakReliefC: Number(Math.max(0, peakUnmitigatedIndoorC - peakPlannedIndoorC).toFixed(1)),
    morningSealHour,
    eveningFlushHour,
  };
}

export function celsiusToFahrenheit(c: number): number {
  return Number(((c * 9) / 5 + 32).toFixed(1));
}

export type BostonQuadrantSummary = {
  areaId: string;
  label: string;
  cellCount: number;
  meanPotentialScore: number;
  cheegerSeamCells: number;
  meanConductance: number;
};

export function summarizeBostonQuadrants(zones: HeatSinkRankedZone[]): BostonQuadrantSummary[] {
  if (!zones.length) return [];
  const lngs = zones.map((z) => z.centroid[0]).sort((a, b) => a - b);
  const lats = zones.map((z) => z.centroid[1]).sort((a, b) => a - b);
  const midLng = lngs[Math.floor(lngs.length / 2)] ?? -71.06;
  const midLat = lats[Math.floor(lats.length / 2)] ?? 42.32;
  const lngBand = 0.025;
  const latBand = 0.02;

  const buckets: Record<string, HeatSinkRankedZone[]> = {
    north: [],
    central: [],
    south: [],
    east: [],
    west: [],
  };

  for (const zone of zones) {
    const [lng, lat] = zone.centroid;
    const dLng = lng - midLng;
    const dLat = lat - midLat;
    if (Math.abs(dLng) <= lngBand && Math.abs(dLat) <= latBand) {
      buckets.central.push(zone);
    } else if (Math.abs(dLat) >= Math.abs(dLng)) {
      (dLat >= 0 ? buckets.north : buckets.south).push(zone);
    } else {
      (dLng >= 0 ? buckets.east : buckets.west).push(zone);
    }
  }

  const labels: Record<string, string> = {
    north: "Northern study area",
    central: "Central study area",
    south: "Southern study area",
    east: "Eastern study area",
    west: "Western study area",
  };

  return Object.entries(buckets).map(([areaId, items]) => {
    const count = items.length;
    return {
      areaId,
      label: labels[areaId] ?? areaId,
      cellCount: count,
      meanPotentialScore: count
        ? Number((items.reduce((sum, item) => sum + item.potentialScore, 0) / count).toFixed(1))
        : 0,
      cheegerSeamCells: items.filter((item) => item.cheegerBoundary).length,
      meanConductance: count
        ? Number((items.reduce((sum, item) => sum + item.conductance, 0) / count).toFixed(3))
        : 0,
    };
  });
}

export function buildOutreachMessage(
  input: AddressAdviceInput,
  profile: CoolingProfileOptions,
  checkedTitles: string[],
): string {
  const place = displayPlace(input);
  const topFocus = checkedTitles.length ? checkedTitles.slice(0, 3).join("; ") : "window shading, cooling maintenance, and heat-safety preparedness";

  if (input.role === "renter") {
    return [
      `Subject: Heat-season preparation and unit cooling question (${place})`,
      "",
      "Hello,",
      `Ahead of upcoming high-heat weeks near ${place}, I am reviewing practical ways to keep our apartment safe without exceeding building rules.`,
      `Could you confirm: (1) whether removable window solar screens or tension shades are permitted on sunlit windows, (2) scheduled maintenance for any building cooling equipment or common-area cool space, and (3) whether we may coordinate a no-cost Mass Save multi-unit insulation/air-sealing check?`,
      `Priority notes from my checklist: ${topFocus}.`,
      "",
      "Thank you for helping keep residents safe during summer heat.",
    ].join("\n");
  }

  if (input.role === "owner") {
    return [
      `Subject: Scope request — passive cooling & weatherization assessment (${place})`,
      "",
      "Hello,",
      `I am preparing a summer heat-resilience scope for a property in ${place} (exposure focus: ${profile.exposure.replace("_", " ")}).`,
      `Please advise on: (1) attic air sealing and R-value upgrades eligible for Mass Save rebates, (2) cool-roof or exterior solar-shading options before roof/window work, and (3) high-efficiency heat-pump cooling sizing with dehumidification.`,
      `Checklist focus: ${topFocus}.`,
    ].join("\n");
  }

  if (input.role === "community") {
    return [
      `Subject: Neighborhood shade & cooling-access review request (${place})`,
      "",
      "Hello,",
      `Neighbors near ${place} are gathering non-identifying daytime observations of exposed transit stops, school/senior walking corridors, and cooling-center access hours.`,
      `Could a local steward partner with residents for a bounded 30-minute walk-audit and prioritize near-term fixes (${topFocus})?`,
    ].join("\n");
  }

  return [
    `Subject: Bounded heat-resilience pilot inquiry (${place})`,
    "",
    "Hello,",
    `Our organization is scoping a community-reviewed heat-equity check near ${place} pairing 70m–100m neighborhood context with resident-verified observations.`,
    `We are requesting an accountable steward meeting to review governance gates and bounded evaluation steps (${topFocus}).`,
  ].join("\n");
}

export type MultilingualQuickCard = {
  languageLabel: string;
  heading: string;
  safetyLine: string;
  windowLine: string;
  supportLine: string;
  privacyLine: string;
};

const QUICK_CARDS: Record<PlanLanguage, MultilingualQuickCard> = {
  en: {
    languageLabel: "English",
    heading: "Quick Heat Safety & Passive Cooling Card",
    safetyLine: "Stay cool first: rest in air-conditioning for 2+ hours during hot afternoons, drink water often, and call emergency services for confusion, dizziness, or fainting.",
    windowLine: "Window timing: open cross-windows only at night/early morning when outside air is cooler than inside; close sunlit shades before 9:30 AM.",
    supportLine: "Free local cooling & energy help: dial 311 for public libraries/cooling centers and ask about Mass Save no-cost insulation or utility discount programs.",
    privacyLine: "Privacy note: your neighborhood label stays only in this browser and is never uploaded.",
  },
  es: {
    languageLabel: "Español",
    heading: "Tarjeta rápida de seguridad ante el calor y enfriamiento pasivo",
    safetyLine: "Protéjase primero: descanse en un espacio con aire acondicionado por más de 2 horas en tardes calurosas, tome agua con frecuencia y llame a emergencias si hay mareos o confusión.",
    windowLine: "Horario de ventanas: abra ventanas opuestas solo de noche o temprano cuando el aire exterior sea más fresco; cierre persianas al sol antes de las 9:30 AM.",
    supportLine: "Ayuda gratuita: llame al 311 para ubicar bibliotecas o centros de enfriamiento y consulte programas gratuitos de aislamiento y descuento eléctrico (Mass Save / LIHEAP).",
    privacyLine: "Privacidad: la ubicación aproximada permanece solo en su navegador y nunca se envía.",
  },
  ht: {
    languageLabel: "Kreyòl Ayisyen",
    heading: "Kat rapid pou pwoteksyon kont chalè ak refwadisman",
    safetyLine: "Pwoteje tèt ou anvan: repoze nan lè kondisyone pou omwen 2 èdtan lè apremidi a cho anpil, bwè dlo souvan, epi rele ijans si yon moun santi vètij oswa konfizyon.",
    windowLine: "Lè pou fenèt yo: louvri fenèt yo sèlman lannwit oswa granmaten lè deyò a pi fre pase andedan; fèmen rido kote solèy la frape anvan 9:30 AM.",
    supportLine: "Èd gratis nan kominote a: rele 311 pou jwenn bibliyotèk oswa sant refwadisman, epi mande enfòmasyon sou pwogram Mass Save ak rabè elektrisite.",
    privacyLine: "Konfidansyalite: non katye ou antre a rete nan navigatè sa a sèlman.",
  },
  pt: {
    languageLabel: "Português",
    heading: "Cartão rápido de segurança térmica e resfriamento passivo",
    safetyLine: "Proteja-se primeiro: permaneça em local climatizado por 2+ horas nas tardes quentes, hidrate-se com frequência e acione emergência em caso de tontura ou confusão.",
    windowLine: "Horário das janelas: abra janelas para ventilação cruzada apenas à noite ou cedo quando o ar externo estiver mais fresco; feche cortinas ensolaradas antes das 9h30.",
    supportLine: "Apoio gratuito: ligue 311 para centros de resfriamento/bibliotecas e verifique avaliações gratuitas de isolamento e descontos de energia (Mass Save / LIHEAP).",
    privacyLine: "Privacidade: sua referência de bairro fica apenas neste navegador e não é transmitida.",
  },
  vi: {
    languageLabel: "Tiếng Việt",
    heading: "Thẻ nhanh phòng chống nắng nóng & làm mát tự nhiên",
    safetyLine: "An toàn là trên hết: nghỉ ngơi tại nơi có điều hòa ít nhất 2 giờ vào buổi chiều nóng, uống nước thường xuyên và gọi cấp cứu nếu chóng mặt hoặc lú lẫn.",
    windowLine: "Giờ đóng mở cửa sổ: chỉ mở cửa thông gió vào ban đêm hoặc sáng sớm khi ngoài trời mát hơn; kéo rèm che nắng hướng tây/nam trước 9:30 sáng.",
    supportLine: "Hỗ trợ miễn phí: gọi 311 để tìm thư viện hoặc trung tâm làm mát công cộng và hỏi về chương trình cách nhiệt miễn phí / giảm tiền điện (Mass Save / LIHEAP).",
    privacyLine: "Quyền riêng tư: khu vực bạn nhập chỉ lưu trên trình duyệt này và không được gửi đi.",
  },
  zh: {
    languageLabel: "简体中文",
    heading: "高温防护与被动降温速查卡",
    safetyLine: "安全第一：炎热午后尽量在空调室内休息2小时以上，定时补水；若出现头晕、意识模糊等症状请立即拨打急救电话。",
    windowLine: "开窗时机：仅在夜间或清晨室外温度低于室内时开窗对流通风；上午9:30前拉上向阳窗帘或外遮阳。",
    supportLine: "免费社区资源：拨打311查询公共图书馆和避暑中心，并了解Mass Save免费保温隔热评估及电费减免项目。",
    privacyLine: "隐私保护：您输入的街区名称仅保存在当前浏览器中，绝不会上传至服务器。",
  },
};

export const planLanguages: Array<{ id: PlanLanguage; label: string }> = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "ht", label: "Kreyòl" },
  { id: "pt", label: "Português" },
  { id: "vi", label: "Tiếng Việt" },
  { id: "zh", label: "中文" },
];

export function getMultilingualQuickCard(language: PlanLanguage): MultilingualQuickCard {
  return QUICK_CARDS[language] ?? QUICK_CARDS.en;
}

export function buildPrintableBriefMarkdown(params: {
  input: AddressAdviceInput;
  profile: CoolingProfileOptions;
  interventions: PersonalizedIntervention[];
  checkedIds: string[];
  simulation: DiurnalSimulationResult;
  outreachDraft: string;
}): string {
  const place = displayPlace(params.input);
  const roleLabel = roleCopy[params.input.role].label;
  const completedCount = params.interventions.filter((i) => params.checkedIds.includes(i.id)).length;

  return [
    `# Personal & Neighborhood Cooling Brief — ${place}`,
    "",
    `- **Privacy guarantee:** Generated strictly inside your browser. No street address or household preferences were sent to any server.`,
    `- **Perspective:** ${roleLabel} · Exposure: ${params.profile.exposure} · Budget tier: ${params.profile.budgetTier}`,
    `- **Checklist progress:** ${completedCount} of ${params.interventions.length} prioritized actions selected`,
    "",
    "## Daily Thermal Timing (Illustrative Diurnal Model — Not a Parcel Thermometer)",
    `- **Seal sunlit windows by:** ${params.simulation.morningSealHour}:00 AM`,
    `- **Begin evening cross-ventilation flush around:** ${params.simulation.eveningFlushHour > 12 ? params.simulation.eveningFlushHour - 12 : params.simulation.eveningFlushHour}:00 ${params.simulation.eveningFlushHour >= 12 ? "PM" : "AM"}`,
    `- **Illustrative indoor peak shift with checked actions:** ${params.simulation.peakUnmitigatedIndoorC.toFixed(1)} °C (${celsiusToFahrenheit(params.simulation.peakUnmitigatedIndoorC)} °F) → ${params.simulation.peakPlannedIndoorC.toFixed(1)} °C (${celsiusToFahrenheit(params.simulation.peakPlannedIndoorC)} °F)`,
    "",
    "## Prioritized Action Menu",
    ...params.interventions.map((item, idx) => {
      const mark = params.checkedIds.includes(item.id) ? "[x]" : "[ ]";
      return `${idx + 1}. ${mark} **${item.title}** (${item.horizon} · ${item.costRange})\n   - Timing: ${item.timingWindow}\n   - Action: ${item.steps}\n   - Program / Reference: ${item.programOrRight}`;
    }),
    "",
    "## Outreach / Request Draft",
    "```text",
    params.outreachDraft,
    "```",
    "",
    "## Boundaries & Disclaimers",
    ...addressAdviceLimits.map((line) => `- ${line}`),
  ].join("\n");
}
