# City Contract Standard
*Universal City Structure & Onboarding Framework v1.0*

**Status**: ACTIVE  
**Last Updated**: 2026-12-08  
**Version**: 1.0 (LOCKED - ALL CITIES MUST CONFORM)

---

## Purpose

This document defines the **single, universal contract** that ALL cities must follow. It eliminates inconsistencies, enables generic tooling, and makes onboarding **fast and repeatable**.

Every new city onboarding follows this exact structure. No exceptions.

---

## Directory Structure (MANDATORY)

```
data/cities/{city-id}/
├── boundary/                          # Official study boundary
│   ├── candidates/                    # (Optional) Pre-approved boundary candidates
│   │   └── {candidate-id}/
│   │       ├── README.md
│   │       └── polygon.geojson        # Must be FeatureCollection with Polygon/MultiPolygon
│   └── registered/
│       └── {boundary-id}.geojson      # PROMOTED: Active boundary for map display
│
├── thermal/                           # Raw + processed thermal data (satellite/model)
│   ├── candidates/                    # Processing candidates under review
│   │   └── {thermal-id}/
│   │       ├── *_metadata.json        # Processing approval record (required)
│   │       ├── array.tif              # LST/brightness temperature data
│   │       └── valid_mask.tif         # QA mask (1=valid, 0=invalid)
│   ├── processed/                     # Composites/merged products for release
│   │   └── {composite-id}/
│   │       ├── *_metadata.json        # Composite spec + promotion eligibility
│   │       ├── heatmap.geojson        # PROMOTED: Heat surface overlay
│   │       └── components.json        # Component fingerprint (for graphs)
│   ├── inventory_requests.json        # Provider query state (search results)
│   ├── scene_inventory.json           # Acquired scene catalog
│   └── download_manifest.json         # Provider delivery receipts
│
├── overlays/                          # Non-thermal data layers (cooling, action, etc.)
│   ├── candidates/                    # Overlay candidates under review
│   │   └── {overlay-id}/
│   │       └── overlay_candidate_metadata.json
│   ├── promoted/                      # ACTIVE: Released overlays
│   │   └── {layer-id}.geojson         # e.g., graphCoolingAccess.geojson
│   └── archive/                       # Previous versions (for reference)
│
├── metadata/                          # Onboarding contract & decision records (CRITICAL)
│   ├── city_profile.json              # City identity, region, population, etc.
│   ├── boundary_promotion.json        # Boundary release decision + checksums
│   ├── boundary_validation.json       # Boundary QA results
│   ├── boundary_provenance.json       # Boundary source tracking
│   ├── thermal_sources.json           # Thermal data registry (all sources)
│   ├── thermal_acquisition_plan.json  # Acquisition strategy + selected scenes
│   ├── thermal_candidate_review.json  # Candidate QA evaluation results
│   ├── thermal_promotion.json         # Thermal release decision + checksums
│   ├── independent_sensor_comparison.json (if multi-sensor)
│   ├── independent_sensor_review.json (if multi-sensor)
│   ├── scoped_spectral_preflight.json (if spectral/action layers exist)
│   ├── componentwise_graph_readiness.json (if graph-based analysis)
│   ├── componentwise_graph_sensitivity.json (if graph-based analysis)
│   ├── map_layers.json                # ACTIVE: Layer manifest for web display
│   ├── jurisdiction_decision.json     # (Optional) Policy authority selection
│   └── source_manifest.json           # Data source/license registry
│
├── guides/                            # Public documentation
│   ├── study_guide.md                 # How to interpret this city's data
│   ├── classroom_guide.md             # Teaching materials (if applicable)
│   └── data_sources.md                # Attribution + methodology
│
├── sources/                           # Data provenance & acquisition logs
│   ├── README.md
│   └── {provider-name}/
│       └── acquisition_logs.json      # Query parameters, receipt dates, etc.
│
├── README.md                          # City overview + status summary
└── city_onboarding_progress.md        # (Optional) Multi-stage onboarding log
```

---

## Metadata Files (MANDATORY CONTRACT RECORDS)

Every metadata file is a **decision record**. Each has a standard schema.

### `city_profile.json` (REQUIRED)
```json
{
  "id": "boston",
  "name": "Boston",
  "region": "United States / Massachusetts",
  "country": "USA",
  "population": "696,328 (2020 Census)",
  "timezone": "US/Eastern",
  "baselineTempC": 10.5,
  "canopyCoverage": "27%",
  "planningCostMultiplier": 1.0,
  "description": "...",
  "releaseStage": "thermal_only|validated_review|bundled|spectral_candidate",
  "onboardingStage": 1-5,
  "lastUpdated": "2026-12-08T21:03:00Z",
  "keywords": ["urban_heat", "equity", "cooling_access"]
}
```

### `boundary_promotion.json` (REQUIRED)
```json
{
  "cityId": "boston",
  "status": "promoted|candidate|rejected",
  "promotionEligible": true,
  "boundaryId": "gis-city-boundary-2024",
  "source": "Boston GIS",
  "sourcePath": "https://...",
  "checksum": "sha256:abc123...",
  "featureCount": 1,
  "geometry": "MultiPolygon|Polygon",
  "areaKm2": 232.1,
  "acquisitionDate": "2024-01-01",
  "qa": {
    "topologyValid": true,
    "projectionValid": "EPSG:4326",
    "featuresDense": true
  },
  "approvedBy": "domain_expert",
  "approvedAt": "2026-12-01T10:00:00Z",
  "registeredAt": "data/cities/boston/boundary/registered/boundary.geojson",
  "registeredChecksum": "sha256:xyz789...",
  "notes": "..."
}
```

### `thermal_sources.json` (REQUIRED - REGISTRY)
```json
{
  "registry": [
    {
      "sourceId": "landsat-8-summer-2024",
      "provider": "USGS / Landsat 8",
      "sensor": "Landsat 8 / TIRS1",
      "resolution": "30m",
      "temporalResolution": "16 days",
      "startDate": "2024-06-01",
      "endDate": "2024-09-30",
      "scenes": ["LC08_L2SP_012030_20240625_02_T1", "LC08_L2SP_012031_20240625_02_T1"],
      "coverage": 95.5,
      "acquisitionApproach": "summer_composite",
      "status": "promoted|candidate|archived"
    },
    {
      "sourceId": "ecostress-spring-2026",
      "provider": "NASA / ECOSTRESS",
      "sensor": "ECOSTRESS / TIR",
      "resolution": "70m",
      "temporalResolution": "5 days (passes)",
      "startDate": "2026-03-27",
      "endDate": "2026-04-07",
      "acquisitions": ["ECO_L2T_LSTE_v002_..."],
      "coverage": 94.98,
      "acquisitionApproach": "independent_validation",
      "status": "promoted|candidate|archived"
    }
  ]
}
```

### `thermal_acquisition_plan.json` (REQUIRED)
```json
{
  "cityId": "boston",
  "objective": "Summer 2024 thermal surface with 30m resolution",
  "selectedSensor": "landsat-8",
  "temporalWindow": "2024-06-01 to 2024-09-30",
  "desiredResolution": "30m",
  "targetCoverage": 90.0,
  "status": "processing_approved|candidate_selection|rejected",
  "processingReview": {
    "selectedSceneId": "LC08_L2SP_012030_20240625_02_T1",
    "sceneQaSha256": "sha256:abc123...",
    "approvedAt": "2026-12-01T10:00:00Z"
  }
}
```

### `thermal_promotion.json` (REQUIRED)
```json
{
  "cityId": "boston",
  "status": "promoted|candidate|rejected",
  "promotionEligible": true,
  "thermalSourceId": "landsat-8-summer-2024",
  "thermalArtifact": "data/cities/boston/thermal/processed/composite/heatmap.geojson",
  "thermalChecksum": "sha256:...",
  "thermalFeatures": 15692,
  "temperatureRange": {
    "minC": 15.2,
    "maxC": 42.8,
    "medianC": 28.5
  },
  "qa": {
    "coverage": 95.5,
    "maskValid": true,
    "statsValid": true
  },
  "approvedBy": "domain_expert",
  "approvedAt": "2026-12-01T12:00:00Z",
  "mapsLayerPath": "overlays/promoted/heatmap.geojson",
  "mapsLayerChecksum": "sha256:...",
  "notes": "Composite from Landsat 8 summer 2024, 30m resolution"
}
```

### `map_layers.json` (REQUIRED - WEB MANIFEST)
```json
{
  "cityId": "boston",
  "releaseStage": "thermal_only|spectral_candidate|spectral_promoted|full_featured",
  "reviewOnly": false,
  "lastUpdated": "2026-12-08T21:00:00Z",
  "layers": [
    {
      "id": "heatmap",
      "type": "overlay",
      "label": "Summer Surface Temperature",
      "source": "Landsat 8 (2024)",
      "path": "overlays/promoted/heatmap.geojson",
      "checksum": "sha256:...",
      "colormap": "turbo",
      "opacity": 0.7
    },
    {
      "id": "graphCoolingAccess",
      "type": "overlay",
      "label": "Graph-based Cooling Access",
      "source": "Local analysis",
      "path": "overlays/promoted/graphCoolingAccess.geojson",
      "checksum": "sha256:...",
      "opacity": 0.5
    }
  ],
  "boundary": {
    "path": "boundary/registered/boundary.geojson",
    "checksum": "sha256:...",
    "featureId": "geometry"
  }
}
```

### `independent_sensor_review.json` (IF MULTI-SENSOR - STAGE 4)
```json
{
  "cityId": "bengaluru",
  "comparisonDate": "2026-12-08T20:00:00Z",
  "sensorPair": ["landsat-8", "ecostress"],
  "reviewGates": [
    {
      "gateId": "technical_sensor_and_qa",
      "status": "approved|pending|rejected",
      "approvedAt": "2026-12-08T20:30:00Z",
      "approvedBy": "domain_expert",
      "evidence": "..."
    },
    {
      "gateId": "local_climate_interpretation",
      "status": "approved",
      "approvedAt": "2026-12-08T20:40:00Z",
      "approvedBy": "domain_expert",
      "evidence": "..."
    },
    {
      "gateId": "release_scope_and_limitations",
      "status": "approved",
      "approvedAt": "2026-12-08T20:50:00Z",
      "approvedBy": "domain_expert",
      "evidence": "..."
    }
  ]
}
```

### `scoped_spectral_preflight.json` (IF SPECTRAL/ACTION LAYERS - STAGE 4-5)
```json
{
  "cityId": "bengaluru",
  "status": "blockers_resolved_awaiting_spectral_release_review|preflight_complete|failed",
  "candidates": [
    {
      "id": "heatmap",
      "type": "spectral_overlay",
      "path": "overlays/promoted/heatmap.geojson",
      "checksum": "sha256:...",
      "featureCount": 7691
    }
  ],
  "blockers": [
    {
      "blockerId": "independent_sensor_review",
      "status": "resolved|pending"
    },
    {
      "blockerId": "scale_sensitivity_interpretation",
      "status": "pending"
    },
    {
      "blockerId": "scoped_spectral_release_review",
      "status": "pending"
    }
  ]
}
```

---

## Onboarding Stages (SEQUENTIAL - ALL CITIES FOLLOW)

### Stage 1: Profile & Boundary
**Goal**: Define city scope  
**Input**: City name, region, coordinates  
**Output**: 
- `city_profile.json` ✅
- `boundary_promotion.json` ✅
- `boundary/registered/boundary.geojson` ✅

**Gate**: Boundary must be valid GeoJSON with ≥1 feature

---

### Stage 2: Thermal Data Acquisition
**Goal**: Select + acquire summer thermal data  
**Input**: Acquisition strategy (sensor, temporal window)  
**Output**:
- `thermal_sources.json` ✅
- `thermal_acquisition_plan.json` ✅
- `thermal/candidates/*/` (processed scenes) ✅

**Gate**: ≥90% boundary coverage + valid QA

---

### Stage 3: Thermal Promotion
**Goal**: Release thermal layer to map  
**Input**: QA-approved candidate from Stage 2  
**Output**:
- `thermal_promotion.json` ✅
- `thermal/processed/{id}/heatmap.geojson` ✅
- `map_layers.json` (heatmap added) ✅

**Gate**: Heatmap must have ≥90% coverage + valid geometry

---

### Stage 4: Independent Sensor Validation (OPTIONAL - IF MULTI-SENSOR)
**Goal**: Validate thermal with independent data (ECOSTRESS, MODIS, etc.)  
**Input**: Second thermal sensor acquired over same city  
**Output**:
- `independent_sensor_comparison.json` ✅
- `independent_sensor_review.json` (3 gates) ✅
- `scoped_spectral_preflight.json` (if spectral ready) ✅

**Gate**: All 3 review gates must be explicitly approved

---

### Stage 5: Scoped Spectral/Action Release (OPTIONAL - IF APPLICABLE)
**Goal**: Release spectral/action layers (component-wise graphs, cooling access, etc.)  
**Input**: Spectral candidate + sensitivity analysis + domain review  
**Output**:
- Scale sensitivity interpretation ✅
- Scoped spectral release review ✅
- `overlays/promoted/{id}.geojson` ✅
- `map_layers.json` (new layers added) ✅

**Gate**: Scale sensitivity + release review approved

---

## Onboarding Workflow (GENERIC - APPLIES TO ALL CITIES)

### New City Checklist

```
1. Create city directory structure
   mkdir -p data/cities/{city-id}/{boundary,thermal,overlays,metadata,guides,sources}
   mkdir -p data/cities/{city-id}/thermal/candidates
   mkdir -p data/cities/{city-id}/boundary/candidates
   mkdir -p data/cities/{city-id}/boundary/registered

2. Create city_profile.json
   python scripts/init_city_profile.py --city {city-id} --name "{City Name}" --region "{Region}"

3. Add boundary (Stage 1)
   python scripts/promote_boundary.py --city {city-id} --source-path {path}

4. Acquire thermal data (Stage 2)
   python scripts/plan_thermal_acquisition.py --city {city-id} --sensor landsat-8 --window "2024-06-01:2024-09-30"
   # Manual: Download scenes to thermal/candidates/

5. Process + QA candidates
   python scripts/process_thermal_candidate.py --city {city-id} --candidate-id {id}

6. Promote thermal to map (Stage 3)
   python scripts/promote_thermal.py --city {city-id} --candidate-id {id}

7. (Optional) Add independent sensor for validation (Stage 4)
   python scripts/validate_with_independent_sensor.py --city {city-id} --sensor ecostress

8. (Optional) Release spectral/action layers (Stage 5)
   python scripts/review_scoped_spectral.py --city {city-id} --approve

9. Verify package readiness
   python scripts/validate_bundled_package.py --city {city-id}
```

---

## Consistency Rules (NON-NEGOTIABLE)

| Rule | Enforcement |
|------|-------------|
| **All cities must have** `city_profile.json` | Script validation, pre-commit hook |
| **All cities must have** `boundary_promotion.json` | Script validation, pre-commit hook |
| **All cities must have** `thermal_sources.json` | Script validation, pre-commit hook |
| **All cities must have** `map_layers.json` | Script validation, pre-commit hook |
| **Thermal data must be** in `thermal/processed/` | Storage structure enforcement |
| **Overlays must be in** `overlays/promoted/` | Storage structure enforcement |
| **Boundary must be in** `boundary/registered/` | Storage structure enforcement |
| **Checksums must match** registered → map_layers | Runtime validation |
| **All metadata must be** JSON + UTF-8 | Linting + parsing |
| **Onboarding must follow** stages 1→5 | Workflow controller |
| **Stage gates must be** explicitly approved | Decision record checks |

---

## Code Patterns (FOR GENERIC TOOLING)

### Python: Generic City Loader
```python
from pathlib import Path
from core.cities import get_city_profile

city_key = "boston"
profile = get_city_profile(Path.cwd(), city_key)

# Access uniform structure
print(f"City: {profile.name}")
print(f"Boundary: {profile.boundary_path}")  # Always: boundary/registered/boundary.geojson
print(f"Heatmap: {profile.heatmap_path}")    # Always: thermal/processed/*/heatmap.geojson
print(f"Map Manifest: {profile.map_layers_path}")  # Always: metadata/map_layers.json
```

### TypeScript: Generic City API
```typescript
import { normalizeCityKey, loadCityManifest } from "./server/cityData";

const cityId = normalizeCityKey("New York");
const manifest = loadCityManifest(cityId);

// Access uniform structure
console.log(manifest.layers);     // Always: array of layer objects
console.log(manifest.boundary);   // Always: { path, checksum, featureId }
console.log(manifest.releaseStage); // Always: thermal_only | spectral_candidate | ...
```

---

## Migration Path (EXISTING CITIES → STANDARD)

**All existing cities MUST conform to this standard by 2026-12-15.**

### Status by City

| City | Current Stage | Standard Compliant | Actions |
|------|---------------|--------------------|---------|
| Boston | 3 (Thermal) | ⚠️ PARTIAL | Verify map_layers.json, boundary registration |
| Bengaluru | 4 (Multi-Sensor) | ✅ YES | No changes required |
| Chicago | 3 (Thermal) | ⚠️ PARTIAL | Verify map_layers.json, standardize metadata |
| Houston | 3 (Thermal) | ⚠️ PARTIAL | Verify map_layers.json, standardize metadata |
| Los Angeles | 3 (Thermal) | ⚠️ PARTIAL | Verify map_layers.json, standardize metadata |
| New York City | 3 (Thermal) | ⚠️ PARTIAL | Verify map_layers.json, standardize metadata |

**Compliance Validation Script**:
```bash
python scripts/validate_all_cities_contract.py
# Output: PASS/FAIL per city + remediation steps
```

---

## Adding a New City (FAST TRACK)

**Timeline: 2-4 hours end-to-end**

```bash
# 1. Initialize (5 minutes)
python scripts/init_city.py --city santa-fe --name "Santa Fe" --region "New Mexico"

# 2. Add boundary (30 minutes)
cp /path/to/boundary.geojson data/cities/santa-fe/boundary/candidates/my-boundary.geojson
python scripts/promote_boundary.py --city santa-fe --candidate-id my-boundary

# 3. Plan thermal acquisition (10 minutes)
python scripts/plan_thermal_acquisition.py --city santa-fe --sensor landsat-8 --window "2024-06-01:2024-09-30"

# 4. Download + process (1-2 hours)
# (Manual: Download from USGS, place in thermal/candidates/)
python scripts/process_thermal_candidate.py --city santa-fe --candidate-id ls8_summer_2024

# 5. Promote thermal (10 minutes)
python scripts/promote_thermal.py --city santa-fe --candidate-id ls8_summer_2024

# 6. Validate package (5 minutes)
python scripts/validate_bundled_package.py --city santa-fe

# DONE! Santa Fe is ready for thermal release.
```

**Result**:
- ✅ City directory structure initialized
- ✅ All mandatory metadata files created
- ✅ Boundary promoted to `boundary/registered/`
- ✅ Thermal heatmap in `thermal/processed/`
- ✅ `map_layers.json` auto-generated
- ✅ Web will show Santa Fe immediately on next build

---

## Governance

**Who enforces this?**
- **Pre-commit hooks**: Validate structure + JSON schema
- **CI/CD pipeline**: Run `validate_all_cities_contract.py` on every PR
- **Code review**: City metadata files must follow schema
- **Runtime checks**: Backend rejects cities missing mandatory files

**What if a city deviates?**
1. CI/CD pipeline FAILS
2. PR blocked with remediation steps
3. Must conform before merge

**What if someone adds a new metadata file type?**
1. Update this document (LOCKED unless by consensus)
2. Update schema validation
3. Update all existing cities
4. Update scripts

---

## Maintenance

**Review Cycle**: Quarterly (every 3 months)  
**Last Updated**: 2026-12-08  
**Next Review**: 2027-03-08

---

## Related Documents

- [BENGALURU_ONBOARDING_PROGRESS.md](./docs/BENGALURU_ONBOARDING_PROGRESS.md) - Example of Stage 4 completion
- [BOSTON_CLASSROOM_GUIDE.md](./docs/BOSTON_CLASSROOM_GUIDE.md) - Public guide template
- [core/city_onboarding_contract.py](./core/city_onboarding_contract.py) - Python validation logic
- [server/cityData.ts](./server/cityData.ts) - TypeScript city loader
