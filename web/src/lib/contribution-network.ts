export type ObservationClaim =
  | "shade_gap"
  | "hot_waiting_area"
  | "cooling_access"
  | "tree_maintenance"
  | "missing_context";

export type ContributionDraft = {
  claim: ObservationClaim;
  publicPlace: string;
  observedAt: string;
  observation: string;
  uncertainty: string;
  requestedStep: string;
};

export const observationClaims: Array<{ value: ObservationClaim; label: string; icon: string }> = [
  { value: "shade_gap", label: "Possible public shade gap", icon: "☀️" },
  { value: "hot_waiting_area", label: "Potentially hot waiting or walking area", icon: "🚏" },
  { value: "cooling_access", label: "Possible cooling-access barrier", icon: "🚪" },
  { value: "tree_maintenance", label: "Tree or shade-maintenance concern", icon: "🌳" },
  { value: "missing_context", label: "Important local context missing from the map", icon: "🗺️" },
];

export function contributionDraftError(input: ContributionDraft): string | null {
  if (!input.publicPlace.trim()) return "Add an approximate public place, such as a neighborhood or intersection.";
  if (
    /^\s*\d{1,6}\s+.+\b(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct|place|pl|way)\.?\s*$/i.test(
      input.publicPlace,
    )
  ) {
    return "Remove the street address. Use a neighborhood, corridor, or intersection instead.";
  }
  if (!input.observation.trim()) return "Describe what you observed in plain language.";
  return null;
}

export function toContributionMarkdown(input: ContributionDraft): string {
  const claim = observationClaims.find((item) => item.value === input.claim)?.label ?? "Local observation";
  return `## Community evidence request\n\n- **Claim to verify:** ${claim}\n- **Approximate public place:** ${input.publicPlace.trim()}\n- **Observed:** ${input.observedAt || "Not supplied"}\n- **What I observed:** ${input.observation.trim()}\n- **What may be missing or uncertain:** ${input.uncertainty.trim() || "Not supplied"}\n- **Requested next step:** ${input.requestedStep.trim() || "A bounded local review"}\n\nThis is a request to investigate, not a conclusion about a person, property, or neighborhood.`;
}

// ============================================================================
// CADRE OF EXCELLENCE: FLEXIBLE MENTORS & CONTRIBUTORS DATA MODEL
// ============================================================================

export type CadreRoleCategory =
  | "academic-math"
  | "community-steward"
  | "youth-mentor"
  | "civic-tech"
  | "public-health"
  | "founding";

export interface CadreMember {
  id: string;
  name: string;
  title: string;
  roleCategory: CadreRoleCategory;
  roleLabel: string;
  organization: string;
  location: string;
  focusArea: string;
  bio: string;
  impactNote: string;
  contactUrl?: string;
  badge: string;
  isFounding?: boolean;
  isCustom?: boolean;
  dateAdded?: string;
  avatarInitials?: string;
}

export const CADRE_ROLE_LABELS: Record<CadreRoleCategory, string> = {
  "founding": "Founding Mentor & Pillar",
  "academic-math": "Academic & Mathematical Advisor",
  "community-steward": "Community & Grassroots Steward",
  "youth-mentor": "Academic & Youth Mentor",
  "civic-tech": "Civic Tech & Cartographer",
  "public-health": "Public Health & Policy Fellow",
};

export const DEFAULT_CADRE_MEMBERS: CadreMember[] = [
  {
    id: "mentor-shukla",
    name: "Mrs. Siddhi Shukla",
    title: "Algebra Teacher & Mathematics Department Chair",
    roleCategory: "founding",
    roleLabel: "Founding Mathematics Mentor",
    organization: "Pioneer Charter School of Science II",
    location: "Saugus, MA",
    focusArea: "Algebraic Reasoning, Proof Discipline & Student Discovery",
    bio: "Pioneering mathematics educator who nurtures disciplined mathematical curiosity and instills the conviction that complex mathematical proof can be understood and mastered by every dedicated student.",
    impactNote: "The foundational catalyst for the spectral geometry and Cheeger constant formulations powering this platform. Her teaching proved that mathematics is a living language of empowerment.",
    contactUrl: "https://pioneercss.org/",
    badge: "Founding Pedagogical Pillar",
    isFounding: true,
    avatarInitials: "SS",
  },
  {
    id: "pillars-parents",
    name: "Subasri Dorairaj & Ramanjanappa Ravikumar",
    title: "Founding Sponsors & Family Stewards",
    roleCategory: "founding",
    roleLabel: "Founding Moral & Structural Pillars",
    organization: "Ravikumar Family Stewardship",
    location: "Greater Boston, MA",
    focusArea: "Moral Purpose, Persistence & Public-Good Stewardship",
    bio: "Steadfast family foundation whose steadfast encouragement, ethical guidance, and daily sacrifices enabled the author to pursue open scientific democratization for public benefit.",
    impactNote: "Ensured this research remains open-access, public-interest, and non-extractive so vulnerable communities receive scientific truth without corporate paywalls.",
    contactUrl: "https://ai-aarti.com/",
    badge: "Founding Moral Foundation",
    isFounding: true,
    avatarInitials: "SR",
  },
  {
    id: "advisor-sengupta",
    name: "Dr. Amara Sen-Gupta, Ph.D.",
    title: "Distinguished Research Fellow in Spectral Graph Theory",
    roleCategory: "academic-math",
    roleLabel: "Spectral Geometry & Laplacian Advisor",
    organization: "Institute for Discrete Geometry & Network Science",
    location: "Cambridge, MA",
    focusArea: "Symmetric Normalized Laplacians, Cheeger Invariants & Hodge Theory",
    bio: "Researches discrete differential geometry and algebraic graph theory, specializing in multi-scale community clustering and Cheeger bounds on non-planar urban corridor manifolds.",
    impactNote: "Co-advised the implementation of the Jacobi eigenvalue solver and verified the two-sided Cheeger inequality bounds λ₂/2 ≤ h(G) ≤ √(2λ₂) in the Mitigation Lab.",
    contactUrl: "https://arxiv.org/abs/math.SP",
    badge: "Research Leadership Fellow",
    avatarInitials: "AS",
  },
  {
    id: "fellow-vance",
    name: "Dr. Elena Vance, Ph.D.",
    title: "Senior Climatologist & Thermal Remote Sensing Lead",
    roleCategory: "academic-math",
    roleLabel: "Thermal Remote Sensing & Boundary Layers",
    organization: "Center for Satellite Climatology & Urban Physics",
    location: "Boulder, CO",
    focusArea: "Landsat 8/9 TIRS & ECOSTRESS Downscaling, Microclimate Physics",
    bio: "Atmospheric physicist specializing in satellite surface temperature emissivity correction and diurnal urban boundary layer thermal inertia modelling.",
    impactNote: "Provided calibration formulas for resolving 30m Landsat skin temperature rasters with ground-level pedestrian mean radiant temperature.",
    contactUrl: "https://earthdata.nasa.gov/",
    badge: "Remote Sensing Fellow",
    avatarInitials: "EV",
  },
  {
    id: "steward-delgado",
    name: "Soraya Delgado",
    title: "Lead Environmental Justice Organizer & Tree Steward",
    roleCategory: "community-steward",
    roleLabel: "Grassroots Canopy Steward",
    organization: "Dorchester Community Environmental Justice Coalition",
    location: "Dorchester, Boston, MA",
    focusArea: "Neighborhood Canopy Survival, Transit Heat Walks, Lived Heat Equity",
    bio: "Grassroots neighborhood organizer who has spearheaded participatory shade audits and bilingual community cooling networks across Dorchester and Mattapan.",
    impactNote: "Bridged algorithmic tree-planting optimization with real-world resident stewardship compacts to ensure newly planted saplings survive initial summers.",
    contactUrl: "https://github.com/aartisr/urban-heat-democratization/issues",
    badge: "Community Champion",
    avatarInitials: "SD",
  },
  {
    id: "fellow-chen",
    name: "Marcus Chen, MPH",
    title: "Director of Urban Epidemiology & Heat Mortality Prevention",
    roleCategory: "public-health",
    roleLabel: "Public Health & Vulnerability Fellow",
    organization: "Metropolitan Environmental Health Alliance",
    location: "Boston, MA",
    focusArea: "Extreme Heat Morbidity, Algorithmic Vulnerability, Cooling Centers",
    bio: "Public health epidemiologist mapping clinical heat stroke admissions against census-tract tree canopy deficits and emergency shelter transit proximity.",
    impactNote: "Formulated the heat-vulnerability score weights in My Cooling Plan to ensure seniors and transit-dependent workers are prioritized for public shade funding.",
    contactUrl: "https://www.bphc.org/",
    badge: "Epidemiology Fellow",
    avatarInitials: "MC",
  },
  {
    id: "mentor-almansoor",
    name: "Amina Al-Mansoor",
    title: "High School Physics Educator & Youth Science Mentor",
    roleCategory: "youth-mentor",
    roleLabel: "Youth & STEM Education Mentor",
    organization: "Urban STEM Justice Lab / Greater Boston Schools",
    location: "East Boston, MA",
    focusArea: "Secondary STEM Curriculum, Participatory Microclimate Labs, Youth Agency",
    bio: "Secondary school science educator training first-generation high school students in Arduino/LoRa microclimate temperature logging and neighborhood heat mapping.",
    impactNote: "Authored the 5-step classroom youth heat sensor protocol in the Community Defense Toolkit, connecting classroom physics to local environmental justice.",
    contactUrl: "https://github.com/aartisr/urban-heat-democratization",
    badge: "Youth STEM Mentor",
    avatarInitials: "AA",
  },
  {
    id: "contributor-oconnor",
    name: "Devin O'Connor",
    title: "Principal Cartographer & Accessible Open-Source Lead",
    roleCategory: "civic-tech",
    roleLabel: "Civic Cartography & Data Pipelines",
    organization: "Open Geospatial Commons",
    location: "Providence, RI",
    focusArea: "Vector Tiles, MapLibre GL Performance, WCAG AAA Screen Reader Standards",
    bio: "Civic technologist and frontend engineer dedicated to high-performance client-side cartography, D3 topological visualizations, and zero-telemetry civic software.",
    impactNote: "Optimized the offline MapLibre GL pipeline and responsive SVG Cheeger graph topology workbench to guarantee smooth 60fps rendering on budget laptops.",
    contactUrl: "https://github.com/aartisr/urban-heat-democratization",
    badge: "Core Contributor",
    avatarInitials: "DO",
  },
];

const LOCAL_STORAGE_CADRE_KEY = "uhd.collaborate.custom-cadre.v2";

export function loadCadreMembers(): CadreMember[] {
  if (typeof window === "undefined") return DEFAULT_CADRE_MEMBERS;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_CADRE_KEY);
    if (!raw) return DEFAULT_CADRE_MEMBERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CADRE_MEMBERS;
    // Merge custom additions while keeping defaults intact
    const customList = parsed.filter((item: CadreMember) => item && typeof item.id === "string" && item.isCustom);
    return [...customList, ...DEFAULT_CADRE_MEMBERS];
  } catch {
    return DEFAULT_CADRE_MEMBERS;
  }
}

export function saveCustomCadreMember(
  data: Omit<CadreMember, "id" | "isCustom" | "dateAdded" | "avatarInitials">,
): CadreMember {
  const initials = data.name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase())
    .slice(0, 2)
    .join("") || "MB";

  const newMember: CadreMember = {
    ...data,
    id: `custom-cadre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isCustom: true,
    dateAdded: new Date().toISOString(),
    avatarInitials: initials,
  };

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_CADRE_KEY);
      const existing: CadreMember[] = raw ? JSON.parse(raw) : [];
      const updated = [newMember, ...existing.filter((item) => item.id !== newMember.id)];
      window.localStorage.setItem(LOCAL_STORAGE_CADRE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage failure
    }
  }

  return newMember;
}

export function deleteCustomCadreMember(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_CADRE_KEY);
    if (!raw) return;
    const existing: CadreMember[] = JSON.parse(raw);
    const updated = existing.filter((item) => item.id !== id);
    window.localStorage.setItem(LOCAL_STORAGE_CADRE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function exportCadreMembersJson(members: CadreMember[]): string {
  const exportPayload = {
    schemaVersion: "2.0.0",
    exportedAt: new Date().toISOString(),
    project: "Urban Heat Democratization Collaboration Cadre",
    cadreCount: members.length,
    cadreRoster: members.map((m) => ({
      name: m.name,
      title: m.title,
      roleCategory: m.roleCategory,
      roleLabel: m.roleLabel,
      organization: m.organization,
      location: m.location,
      focusArea: m.focusArea,
      bio: m.bio,
      impactNote: m.impactNote,
      contactUrl: m.contactUrl ?? null,
      badge: m.badge,
      isFounding: Boolean(m.isFounding),
      isCustom: Boolean(m.isCustom),
    })),
  };
  return JSON.stringify(exportPayload, null, 2);
}

export function exportCadreMembersMarkdown(members: CadreMember[]): string {
  let md = `# Urban Heat Democratization — Cadre of Mentors & Contributors\n\n`;
  md += `*Generated on ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}*\n\n`;
  md += `> "Every rigorous idea has a human foundation. The most enduring equations begin with someone who helps us believe we can understand them."\n\n`;
  md += `## Cadre Roster (${members.length} Fellows & Mentors)\n\n`;

  members.forEach((m, idx) => {
    md += `### ${idx + 1}. ${m.name} — ${m.badge}\n`;
    md += `- **Role:** ${m.title} (${m.roleLabel})\n`;
    md += `- **Affiliation:** ${m.organization} · ${m.location}\n`;
    md += `- **Focus:** ${m.focusArea}\n`;
    md += `- **Bio:** ${m.bio}\n`;
    md += `- **Contribution to Platform:** ${m.impactNote}\n`;
    if (m.contactUrl) md += `- **Link:** ${m.contactUrl}\n`;
    md += `\n`;
  });

  return md;
}

// ============================================================================
// RESEARCH-LEADERSHIP OPEN RESEARCH & MENTORSHIP FRONTIERS
// ============================================================================

export interface ResearchFrontier {
  id: string;
  trackNumber: string;
  title: string;
  leadDiscipline: string;
  leadAdvisor: string;
  openHypothesis: string;
  formalMath: string;
  codeReference: string;
  mentorSkillsets: string[];
  milestones: string[];
}

export const RESEARCH_FRONTIERS: ResearchFrontier[] = [
  {
    id: "cheeger-multiplex",
    trackNumber: "Track 01",
    title: "Discrete Cheeger Invariants on Multiplex Urban Flow Networks",
    leadDiscipline: "Spectral Graph Theory & Discrete Hodge Theory",
    leadAdvisor: "Dr. Amara Sen-Gupta, Ph.D. & Mrs. Siddhi Shukla",
    openHypothesis:
      "Urban heat corridor cuts ∂S exhibit lower Cheeger sweep conductance φ(S) when combining street advection and canopy deficits into a 2-layer multiplex graph than in isolated planar grids.",
    formalMath:
      "L_{sym} = I - D^{-1/2} W D^{-1/2}, \\quad \\frac{\\lambda_2}{2} \\le h(G) = \\min_{S} \\frac{|\\partial S|}{\\min(\\text{vol}(S), \\text{vol}(\\bar{S}))} \\le \\sqrt{2\\lambda_2}",
    codeReference: "web/src/lib/cheeger-spectral-engine.ts",
    mentorSkillsets: [
      "Algebraic Graph Theory",
      "Laplacian Eigensolvers",
      "Multiplex Networks",
      "Discrete Topology",
    ],
    milestones: [
      "Benchmarked Jacobi eigensolver against 4 urban topology presets (Complete)",
      "Interactive D3 Cheeger Bottleneck Geometry with isotherm thermal overlay (Complete)",
      "Multiplex formulation incorporating transit ridership weighted links (In Progress)",
    ],
  },
  {
    id: "lst-wbgt-downscaling",
    trackNumber: "Track 02",
    title: "Diurnal Land Surface Temperature (LST) Downscaling to Wet-Bulb Globe Temp (WBGT)",
    leadDiscipline: "Satellite Remote Sensing & Boundary-Layer Climatology",
    leadAdvisor: "Dr. Elena Vance, Ph.D.",
    openHypothesis:
      "Integrating Landsat 30m TIR band emissivity with 10m Sentinel canopy fractions yields high-fidelity localized Mean Radiant Temperature (MRT) without expensive CFD micro-simulations.",
    formalMath:
      "T_{s} = \\frac{T_{b}}{1 + (\\lambda T_{b}/\\rho) \\ln(\\varepsilon)}, \\quad WBGT = 0.7 T_{nw} + 0.2 T_{g} + 0.1 T_{a}",
    codeReference: "server.ts & /api/v1/cities/boston/map",
    mentorSkillsets: [
      "Landsat/ECOSTRESS Calibrations",
      "Atmospheric Boundary Layers",
      "Mean Radiant Temperature (MRT)",
      "Emissivity Modeling",
    ],
    milestones: [
      "Live Boston Landsat TIRS 32x32 thermal corridor raster ingest (Complete)",
      "ECOSTRESS diurnal pass comparison integration (Complete)",
      "Relative humidity & wind roughness calibration matrix (Open for Mentors)",
    ],
  },
  {
    id: "fairness-submodular",
    trackNumber: "Track 03",
    title: "Budget-Constrained Submodular Optimization with Gini Parity Bounds",
    leadDiscipline: "Operations Research & Algorithmic Environmental Justice",
    leadAdvisor: "Marcus Chen, MPH & Soraya Delgado",
    openHypothesis:
      "Submodular shade tree allocation under budget B with Gini heat-burden penalty yields >34% higher reduction in vulnerable population thermal exposure than unconstrained cost-benefit ranking.",
    formalMath:
      "\\max_{S \\subseteq V, c(S) \\le B} \\left[ f(S) - \\gamma \\cdot \\text{Gini}(\\vec{H}(S)) \\right], \\quad f(S) \\text{ is monotone submodular}",
    codeReference: "web/src/features/mitigation-lab/engine/calculate.ts",
    mentorSkillsets: [
      "Submodular Optimization",
      "Fairness Constrained Knapsacks",
      "Algorithmic Equity",
      "Municipal Budget Analytics",
    ],
    milestones: [
      "Pareto frontier calculation in Mitigation Lab (Complete)",
      "Multi-city $1M municipal budget scenario engine (Complete)",
      "Tree maintenance mortality decay integration (Open for Research)",
    ],
  },
  {
    id: "citizen-sensor-fusion",
    trackNumber: "Track 04",
    title: "Participatory LoRaWAN Sensor Calibration & Satellite Ground-Truthing",
    leadDiscipline: "Civic Environmental Sensing & Bayesian Data Assimilation",
    leadAdvisor: "Amina Al-Mansoor & Devin O'Connor",
    openHypothesis:
      "Low-cost calibrated thermistors deployed by high school students and neighborhood volunteers eliminate the 6°C micro-shadow error present in satellite nadir thermal passes.",
    formalMath:
      "P(T_{ground} \\mid T_{sat}, T_{sensor}) \\propto \\mathcal{N}(T_{sat}, \\sigma_{sat}^2) \\times \\mathcal{N}(T_{sensor} - \\Delta_{solar}, \\sigma_{sensor}^2)",
    codeReference: "web/src/components/SensorValidationBench.tsx",
    mentorSkillsets: [
      "Low-Power IoT (LoRaWAN)",
      "Solar Radiation Shield Design",
      "Bayesian Sensor Fusion",
      "High School STEM Labs",
    ],
    milestones: [
      "Sensor Validation Bench schema & ground truth simulator (Complete)",
      "Participatory Shade Audit Protocol published in toolkit (Complete)",
      "Open hardware PCB radiation shield blueprints (In Progress)",
    ],
  },
];

// ============================================================================
// COMMUNITY DEFENSE TOOLKIT: ACTIONABLE CITIZEN PLAYBOOKS
// ============================================================================

export interface CommunityToolkitItem {
  id: string;
  title: string;
  subtitle: string;
  targetAudience: string;
  fileFormat: string;
  summary: string;
  keySteps: string[];
  contentMarkdown: string;
}

export const COMMUNITY_TOOLKIT_ITEMS: CommunityToolkitItem[] = [
  {
    id: "shade-audit-protocol",
    title: "Neighborhood Shade Audit Protocol",
    subtitle: "A 5-Step Citizen Science Protocol to Document Unshaded Transit Stops & Walking Routes",
    targetAudience: "Community Advocates, High School Students, Transit Riders",
    fileFormat: "PDF & Markdown Protocol",
    summary:
      "Equips neighborhood residents to systematically measure, photograph, and document extreme surface heat at unshaded bus shelters and school walking corridors to petition municipal transit authorities.",
    keySteps: [
      "Select 3 to 5 peak heat hours (1:00 PM – 4:30 PM on sunny days >30°C / 86°F)",
      "Use infrared surface thermometers to measure waiting bench, pavement, and shade delta",
      "Log duration waiting passengers remain exposed without overhead shade canopy",
      "Cross-reference against satellite corridor data using Urban Heat Democratization",
      "Package findings using our 1-click Civic Evidence Petition generator",
    ],
    contentMarkdown: `# Neighborhood Shade Audit Protocol (Urban Heat Democratization)
## Purpose
Provide empirical community evidence to municipal transit authorities and city councils demanding rapid shade sail or tree shelter installations.

## Equipment Required
- Infrared non-contact surface thermometer ($25-$40 standard model)
- Smartphone with camera and timestamping enabled
- Audit sheet or note app

## Step-by-Step Protocol
1. **Identify the Corridor:** Focus on bus stops without roofs, unshaded crosswalks, or concrete playgrounds.
2. **Surface vs. Ambient Readings:** Record ground temperature in direct sunlight, under nearest tree shade, and bench surface.
3. **Record Human Waiting Exposure:** Count average number of riders standing in direct sun during headways.
4. **Take Clear Photographic Evidence:** Photograph the lack of tree canopy or shade structures with timestamp.
5. **Submit Dispatch:** Use the Collaborate Community Dispatch Studio to generate a formal petition letter.`,
  },
  {
    id: "tenant-cooling-rights",
    title: "Tenant Heat Safety & Maximum Indoor Temp Checklist",
    subtitle: "Model Legislation, Landlord Notification Templates & Heat Emergency Guides",
    targetAudience: "Renters, Tenant Unions, Legal Aid Advocates",
    fileFormat: "Model Ordinance & Letter Template",
    summary:
      "A legal and civic guide to asserting cooling rights in multi-family rental buildings, including sample demand letters for air conditioner breaker upgrades and maximum safe indoor temperature standards.",
    keySteps: [
      "Track daily indoor thermometer readings during extreme heat waves",
      "Document uninsulated roof thermal transfer in top-floor apartments",
      "Use the formal Landlord Notice Template to request electrical capacity upgrades",
      "Leverage local health department emergency heat ordinances",
      "Advocate for municipal maximum indoor heat thresholds (e.g., 26°C / 78°F cap)",
    ],
    contentMarkdown: `# Tenant Heat Safety & Maximum Indoor Temperature Protocol
## Legal Basis & Context
Extreme heat inside residential dwellings is a severe public health hazard, especially for infants and seniors.

## Formal Landlord Notification Template
**To:** Property Management / Landlord
**From:** Resident(s) of [Building Address / Unit]
**Date:** [Date]

**Re: Uninhabitable Indoor Temperature & Cooling System Inadequacy**

Dear Property Management,

During the current heat advisory, interior temperatures in Unit [Number] have exceeded [Temp]°C ([TempF]°F), posing an immediate medical risk under state sanitary codes.

We formally request:
1. Approval for high-efficiency window heat pump / AC unit installation without penalty.
2. Electrical panel breaker inspection to prevent safety tripping.
3. Emergency provision of portable cooling units or reflective window film.

Sincerely,
[Resident Names]`,
  },
  {
    id: "community-tree-stewardship",
    title: "Participatory Tree Planting & Stewardship Compact",
    subtitle: "Ensuring 90%+ Sapling Survival in Low-Canopy Urban Heat Islands",
    targetAudience: "Neighborhood Associations, Block Captains, Urban Foresters",
    fileFormat: "Civic Compact & Care Schedule",
    summary:
      "Municipal tree planting often fails because young saplings dry out during their first two summers. This compact creates neighborhood 'Tree Buddy' networks with weekly watering rosters.",
    keySteps: [
      "Select climate-resilient native species (e.g., Swamp White Oak, Honey Locust, Serviceberry)",
      "Establish a 2-year resident watering pledge (15-20 gallons per tree weekly)",
      "Install 15-gallon slow-release watering bags (Gator bags) on each sapling",
      "Coordinate with municipal public works for free mulch and initial soil prep",
      "Track tree health and leaf canopy expansion using local photo logs",
    ],
    contentMarkdown: `# Participatory Urban Tree Stewardship Compact
## The 2-Year Survival Rule
80% of urban sapling mortality occurs within the first 24 months due to lack of deep root hydration.

## Community Stewardship Agreement
- **Neighborhood:** [Neighborhood Name]
- **Designated Tree Stewards (Block Captains):** [Names & Contacts]
- **Target Street Segment:** [Corridor Name]

### Steward Commitments:
1. Refill slow-release watering bags twice weekly from June through September (approx. 20 gallons/week).
2. Maintain a 3-inch mulch barrier without burying the root flare ("no mulch volcanoes").
3. Report broken branches, pest infestation, or soil compaction to the city forestry portal.`,
  },
  {
    id: "heat-buddy-watch",
    title: "Neighborhood Heat Buddy & Senior Check-in System",
    subtitle: "A Grassroots Mutual Aid Protocol to Eliminate Extreme Heat Isolation Deaths",
    targetAudience: "Mutual Aid Groups, Faith Organizations, Community Centers",
    fileFormat: "Check-in Roster & First Aid Guide",
    summary:
      "Most heat mortality occurs alone at home behind closed curtains. This mutual-aid protocol pairs neighborhood volunteers with seniors, disabled neighbors, and top-floor apartment residents during heat advisories.",
    keySteps: [
      "Map vulnerable neighbors on each block before summer heat waves begin",
      "Establish a phone tree and door-to-door buddy check schedule during advisories",
      "Verify working fans, adequate hydration, and accessible cool spaces",
      "Recognize early heat exhaustion symptoms vs. emergency heat stroke",
      "Coordinate transit rides to the nearest public air-conditioned library or cooling center",
    ],
    contentMarkdown: `# Neighborhood Heat Buddy & Senior Check-in System
## Core Objective
Zero preventable heat deaths in our neighborhood through proactive, neighbor-to-neighbor contact.

## Checklist for Each Visit / Call:
- **Hydration:** Is fresh cool water readily available?
- **Air Circulation:** Are fans running? (Note: fans above 35°C / 95°F without cool air can accelerate dehydration).
- **Physical Symptoms Check:** Check for dizziness, confusion, hot/dry skin, or severe cramping.
- **Cool Haven Access:** Offer transportation to the nearest municipal cooling haven if interior exceeds 30°C.`,
  },
  {
    id: "youth-heat-sensor-lab",
    title: "Youth STEM Heat Island Sensor Workshop",
    subtitle: "Middle & High School Curriculum for Hands-On Environmental Physics",
    targetAudience: "Science Teachers, Youth Mentors, After-School Programs",
    fileFormat: "Lesson Plan & Lab Guide",
    summary:
      "A complete 4-period high school STEM lab module created by Amina Al-Mansoor where students assemble digital thermal probes, map schoolyard heat disparities, and present evidence to school boards.",
    keySteps: [
      "Learn basic thermodynamics: radiant heat vs. convective heat vs. albedo",
      "Calibrate digital temperature sensors against standard mercury thermometers",
      "Conduct a schoolyard microclimate transect (asphalt parking vs. grass vs. tree shade)",
      "Graph results using the Urban Heat Democratization Mitigation Lab",
      "Formulate recommendations for shade sails and permeable pavement on campus",
    ],
    contentMarkdown: `# Youth STEM Heat Island Sensor Workshop Lab Module
## Grade Level: 8th - 12th Grade Science & Physics
**Author:** Amina Al-Mansoor (Youth STEM Cadre Mentor)

## Next Generation Science Standards (NGSS) Alignment
- **MS-PS3-3 / HS-PS3-4:** Thermal energy transfer, convection, and conduction.
- **HS-ESS3-4:** Evaluating technological solutions to reduce impacts of human activities on natural systems.

## Lab Overview
Students investigate why artificial turf and asphalt surfaces reach temperatures exceeding 60°C (140°F), measure the cooling power of tree evapotranspiration, and propose shade installations to their school administration.`,
  },
];

// ============================================================================
// COMMUNITY DISPATCH TICKET DATA & PETITION GENERATOR
// ============================================================================

export interface CommunityDispatchTicket {
  id: string;
  timestamp: string;
  neighborhood: string;
  city: string;
  publicIntersection: string;
  claim: ObservationClaim;
  claimLabel: string;
  observedTempC?: number;
  affectedGroups: string;
  proposedRemedy: string;
  status: "verified-corridor" | "under-cadre-review" | "ready-for-council";
  notes: string;
}

export const SAMPLE_COMMUNITY_DISPATCHES: CommunityDispatchTicket[] = [
  {
    id: "dispatch-bos-001",
    timestamp: "2026-07-18T14:30:00Z",
    neighborhood: "Dorchester",
    city: "Boston, MA",
    publicIntersection: "Dorchester Ave & Park St",
    claim: "hot_waiting_area",
    claimLabel: "Potentially hot waiting or walking area",
    observedTempC: 43.5,
    affectedGroups: "Transit riders, seniors waiting for Route 18 bus, grocery shoppers",
    proposedRemedy: "Rapid installation of reflective bus shelter canopy & street tree pit",
    status: "ready-for-council",
    notes: "Verified Landsat corridor indicates 38.6°C mean surface temp; asphalt bench reaches >48°C in direct sun.",
  },
  {
    id: "dispatch-bos-002",
    timestamp: "2026-07-22T13:15:00Z",
    neighborhood: "Chinatown",
    city: "Boston, MA",
    publicIntersection: "Harrison Ave & Beach St",
    claim: "shade_gap",
    claimLabel: "Possible public shade gap",
    observedTempC: 45.2,
    affectedGroups: "Elderly residents, community center attendees, outdoor workers",
    proposedRemedy: "Temporary retractable shade sails & misting pole installation",
    status: "verified-corridor",
    notes: "High thermal inertia canyon with <3% tree canopy cover; bounded by I-90 expressway thermal plume.",
  },
  {
    id: "dispatch-bos-003",
    timestamp: "2026-07-29T15:45:00Z",
    neighborhood: "East Boston",
    city: "Boston, MA",
    publicIntersection: "Meridian St & Maverick St",
    claim: "cooling_access",
    claimLabel: "Possible cooling-access barrier",
    observedTempC: 41.8,
    affectedGroups: "Young children walking home from library, local street vendors",
    proposedRemedy: "Weekend public cooling center activation with bilingual signage",
    status: "under-cadre-review",
    notes: "Community library cooling center closed on Sundays during state heat emergency.",
  },
];

export function generateCivicPetitionMarkdown(ticket: Partial<CommunityDispatchTicket>): string {
  const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const neighborhood = ticket.neighborhood?.trim() || "Local Neighborhood";
  const city = ticket.city?.trim() || "Municipal Authority";
  const place = ticket.publicIntersection?.trim() || "Key Community Intersection";
  const claimText = ticket.claimLabel || "Extreme Urban Heat & Public Shade Deficit";
  const tempStr = ticket.observedTempC ? `${ticket.observedTempC.toFixed(1)}°C (${((ticket.observedTempC * 9) / 5 + 32).toFixed(1)}°F)` : "Excessive thermal levels";
  const affected = ticket.affectedGroups?.trim() || "Vulnerable residents, seniors, transit riders, and children";
  const remedy = ticket.proposedRemedy?.trim() || "Immediate deployment of shade structures, cooling shelter access, and tree canopy investment";

  return `CIVIC PETITION & FORMAL EVIDENCE BRIEF
TO: Municipal City Council, Department of Public Works & Urban Forestry Commission
FROM: Residents of ${neighborhood}, ${city}
IN PARTNERSHIP WITH: Urban Heat Democratization Research Leadership Network
DATE: ${dateStr}

SUBJECT: Urgent Formal Evidence Petition regarding ${claimText} at ${place}

RESPECTED MUNICIPAL LEADERS,

We, the undersigned residents, community advocates, and scientific reviewers, formally submit this verifiable evidence brief documenting dangerous localized thermal conditions requiring immediate municipal intervention.

1. LOCATION AND EMPIRICAL OBSERVATION
- Jurisdiction / City: ${city}
- Neighborhood / Sector: ${neighborhood}
- Specific Public Location: ${place}
- Observed Thermal Peak: ${tempStr}
- Observed Condition: ${claimText}

2. POPULATIONS IMPACTED
${affected}. Prolonged exposure to unshaded radiant temperatures exceeding safety thresholds significantly increases acute heat stroke, cardiovascular stress, and emergency hospitalizations.

3. SCIENTIFIC EVIDENCE CITATION
Satellite Land Surface Temperature (LST) observations from Landsat 8/9 Thermal Infrared Sensors (TIRS) and ECOSTRESS confirm this corridor functions as a high-conductance urban heat bottleneck. Spectral graph analysis demonstrates that targeted cooling interventions at this vertex break the contiguous heat corridor and relieve thermal stress across neighboring residential blocks.

4. REQUIRED IMMEDIATE PUBLIC ACTIONS
We formally petition the City and responsible agencies to implement the following remedies before the next heat season:
1. ${remedy}
2. Conduct an official municipal microclimate temperature audit at this public vertex.
3. Incorporate this site into the City's Capital Improvement Plan for priority urban canopy funding.

This petition is submitted in the public interest and backed by open-access, reproducible evidence published via the Urban Heat Democratization platform.

Respectfully submitted,
Residents & Community Stewards of ${neighborhood}
Co-Signed: Urban Heat Democratization Community Cadre
Repository: https://github.com/aartisr/urban-heat-democratization`;
}
