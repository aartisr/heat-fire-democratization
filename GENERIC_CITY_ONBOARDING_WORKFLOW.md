# Generic City Onboarding Workflow
*Fast-Track Framework for Adding New Cities - 2-4 Hours End-to-End*

**Version**: 1.0  
**Date**: 2026-12-08  
**Status**: ACTIVE - ALL NEW CITIES FOLLOW THIS WORKFLOW

---

## Overview

This workflow enables onboarding ANY new city in **2-4 hours** using a generic, repeatable process. No custom code. No special cases. Same contract for all cities.

**Key Principle**: City onboarding is **data-driven**, not code-driven. The system treats all cities identically based on their metadata records.

---

## Prerequisites

- Urban Heat Democratization repository (cloned locally)
- Python 3.11+
- One boundary GeoJSON file (polygon for city study area)
- One thermal source (satellite or modeled LST data)
- Administrative access to commit to main branch

---

## Step-by-Step Workflow

### Phase 1: Initialization (5 minutes)

**Goal**: Create city directory structure and initial metadata.

```bash
# Navigate to repo root
cd /path/to/urban-heat-democratization

# Initialize city
python3 scripts/init_city.py \
  --city santa-fe \
  --name "Santa Fe" \
  --region "New Mexico, USA"

# Output:
# ✅ City 'santa-fe' initialized successfully!
# 
# 📍 Location: /path/to/.../data/cities/santa-fe
# 
# 📋 Created files and directories:
#    data/cities/santa-fe/boundary/candidates/
#    data/cities/santa-fe/boundary/registered/
#    data/cities/santa-fe/thermal/candidates/
#    ...
#    data/cities/santa-fe/metadata/city_profile.json
#    data/cities/santa-fe/metadata/boundary_promotion.json
#    ...
```

**What was created**:
- ✅ 11 required directories
- ✅ 7 mandatory metadata files (empty templates)
- ✅ City README + guide templates

**Check result**:
```bash
python3 scripts/validate_city_contract.py --city santa-fe
# Should show: ✅ SANTA-FE with all checks PASS
```

---

### Phase 2: Boundary Registration (30 minutes)

**Goal**: Add study boundary and register it for map display.

#### Step 2a: Prepare Boundary GeoJSON

Place your boundary file in the candidates directory:

```bash
cp /path/to/my-boundary.geojson \
   data/cities/santa-fe/boundary/candidates/my-boundary.geojson

# Validate it's valid GeoJSON with features
python3 -m json.tool data/cities/santa-fe/boundary/candidates/my-boundary.geojson | head -20
```

**Expected structure**:
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Polygon",
        "coordinates": [ [ [lon, lat], ... ] ]
      },
      "properties": { ... }
    }
  ]
}
```

#### Step 2b: Promote Boundary

```bash
python3 scripts/promote_boundary.py \
  --city santa-fe \
  --candidate-id my-boundary \
  --source "City GIS Department" \
  --acquisition-date "2024-01-15"

# This will:
# 1. Validate the GeoJSON (topology, features, projection)
# 2. Compute SHA256 checksum
# 3. Copy to boundary/registered/boundary.geojson
# 4. Update boundary_promotion.json with approval record
# 5. Update map_layers.json to include boundary
```

**Output**:
```
✅ Boundary promotion complete
   Source: City GIS Department
   Features: 1
   Checksum: sha256:abc123...
   Registered at: data/cities/santa-fe/boundary/registered/boundary.geojson
   Map will display on next build
```

#### Step 2c: Verify Boundary

```bash
# Check that boundary is registered
ls -la data/cities/santa-fe/boundary/registered/

# Should show: boundary.geojson (read-only after promotion)

# Verify map_layers.json includes boundary
cat data/cities/santa-fe/metadata/map_layers.json | jq '.boundary'

# Should show:
# {
#   "path": "boundary/registered/boundary.geojson",
#   "checksum": "sha256:...",
#   "featureId": "geometry"
# }
```

---

### Phase 3: Thermal Data Acquisition (1-2 hours)

**Goal**: Acquire summer surface temperature data and prepare for release.

#### Step 3a: Plan Acquisition

```bash
python3 scripts/plan_thermal_acquisition.py \
  --city santa-fe \
  --sensor landsat-8 \
  --start-date 2024-06-01 \
  --end-date 2024-09-30 \
  --target-coverage 90.0

# This will:
# 1. Query USGS Landsat archive for summer 2024 scenes
# 2. Find scenes covering Santa Fe boundary
# 3. Display available scenes with coverage %, cloud %, date
# 4. Update thermal_acquisition_plan.json with options
```

**Output**:
```
📡 Landsat 8 Summer 2024 Query Results
   Found 5 scenes covering Santa Fe

   Scene ID                              Date        Coverage  Clouds
   LC08_L2SP_032037_20240625_02_T1      2024-06-25  97.3%     12%  ✅ BEST
   LC08_L2SP_032037_20240711_02_T1      2024-07-11  95.8%     18%
   LC08_L2SP_032037_20240826_02_T1      2024-08-26  89.2%     8%
   ...
```

#### Step 3b: Select + Download Scenes

```bash
# Select the best scene (or composite if needed)
# Download from USGS / Planetary Computer

# Place raw download in thermal/candidates/
mkdir -p data/cities/santa-fe/thermal/candidates/ls8_summer_2024
cp /path/to/LC08_L2SP_032037_20240625_02_T1_*.tif \
   data/cities/santa-fe/thermal/candidates/ls8_summer_2024/

# Organize:
# - Raw or L2 products (LST band, QA bits, metadata)
# - Should include: Thermal Infrared Sensor (TIRS) L2 products
```

#### Step 3c: Process Candidate

```bash
python3 scripts/process_thermal_candidate.py \
  --city santa-fe \
  --candidate-id ls8_summer_2024 \
  --qa-review manual

# This will:
# 1. Load raw thermal data (LST band)
# 2. Create valid QA mask (cloud, water, etc.)
# 3. Reproject to study boundary CRS
# 4. Compute stats (min/max/median temperature)
# 5. Clip to boundary + 1km buffer
# 6. Create GeoJSON heatmap overlay
# 7. Generate QA report + processing metadata
# 8. Store in thermal/processed/ls8_summer_2024/
```

**Output**:
```
✅ Candidate processing complete
   Source Scene: LC08_L2SP_032037_20240625_02_T1
   Resolution: 30m
   Coverage: 95.3%
   Temperature Range: 15.2°C to 42.8°C
   Median Temperature: 28.5°C
   
   Outputs:
   - heatmap.geojson (15,692 features)
   - valid_mask.tif
   - processing_metadata.json
   - qa_report.json
   
   Stored at: thermal/processed/ls8_summer_2024/
```

---

### Phase 4: Thermal Promotion (10 minutes)

**Goal**: Promote processed thermal layer to map display.

```bash
python3 scripts/promote_thermal.py \
  --city santa-fe \
  --candidate-id ls8_summer_2024 \
  --approve

# This will:
# 1. Validate thermal GeoJSON (features, geometries, stats)
# 2. Compute SHA256 checksum
# 3. Register layer in thermal_promotion.json
# 4. Update map_layers.json to include heatmap
# 5. Mark candidate as promoted (not_promoted → promoted)
```

**Output**:
```
✅ Thermal promotion complete
   Source: Landsat 8 Summer 2024
   Features: 15,692
   Temperature Range: 15.2°C to 42.8°C
   Coverage: 95.3%
   Checksum: sha256:xyz789...
   
   Layer: overlays/promoted/heatmap.geojson
   Will display on next web build
```

#### Verify Thermal Promotion

```bash
# Check heatmap exists
ls -la data/cities/santa-fe/overlays/promoted/heatmap.geojson

# Check map_layers.json includes heatmap
cat data/cities/santa-fe/metadata/map_layers.json | jq '.layers[] | select(.id=="heatmap")'

# Should show:
# {
#   "id": "heatmap",
#   "type": "overlay",
#   "label": "Summer Surface Temperature",
#   "source": "Landsat 8 (2024)",
#   "path": "overlays/promoted/heatmap.geojson",
#   "checksum": "sha256:...",
#   "colormap": "turbo",
#   "opacity": 0.7
# }
```

---

### Phase 5: Validation (5 minutes)

**Goal**: Verify package readiness for web deployment.

```bash
python3 scripts/validate_bundled_package.py --city santa-fe

# This will:
# 1. Check all mandatory metadata files exist
# 2. Validate checksums match across files
# 3. Verify all layer paths exist and are readable
# 4. Check GeoJSON features are valid
# 5. Generate deployment readiness report
```

**Output**:
```
✅ SANTA-FE PACKAGE VALIDATION
======================================================================

  ✅ Artifact bundle declared (2 artifacts)
  ✅ Artifact city_profile.json (exists)
  ✅ Artifact boundary.geojson (exists, 1 feature)
  ✅ Artifact heatmap.geojson (exists, 15,692 features)
  
  ✅ All checksums registered
  ✅ All layer paths resolve
  ✅ All GeoJSON valid
  
======================================================================
  READY FOR DEPLOYMENT ✅
  
  Release Stage: thermal_only
  Next Build: Heatmap + boundary will be visible
======================================================================
```

---

## Deployment to Web

After Phase 5 passes, the city is **automatically** available to the web frontend on the next build.

```bash
# Trigger web build
npm run build

# Or deploy to production
npm run deploy

# After ~2 minutes, navigate to:
# https://urban-heat.ai-aarti.com/cities/santa-fe
#
# You will see:
# ✅ Santa Fe boundary (polygon)
# ✅ Heatmap overlay (Landsat 8 Summer 2024)
# ✅ City metadata (profile)
# ✅ Study guide (from guides/study_guide.md)
```

---

## Optional: Multi-Sensor Validation (Stage 4)

If you have an independent thermal sensor (ECOSTRESS, MODIS, etc.) for the same period, you can validate thermal accuracy.

```bash
# Acquire independent sensor data (ECOSTRESS, MODIS, etc.)
mkdir -p data/cities/santa-fe/thermal/candidates/ecostress_spring_2026

# Download granules + metadata
cp /path/to/ECO_L2T_LSTE_v002_*.tif \
   data/cities/santa-fe/thermal/candidates/ecostress_spring_2026/

# Process independent sensor
python3 scripts/process_thermal_candidate.py \
  --city santa-fe \
  --candidate-id ecostress_spring_2026

# Validate against primary (Landsat 8)
python3 scripts/validate_with_independent_sensor.py \
  --city santa-fe \
  --primary landsat-8 \
  --independent ecostress_spring_2026

# This will generate:
# - independent_sensor_comparison.json (correlation, bias, etc.)
# - independent_sensor_review.json (3 accountable review gates)
# - Detailed evidence for domain experts

# Manual: Schedule 3 domain expert review gates
# 1. Technical Sensor and QA ⟹ APPROVE/REJECT
# 2. Local Climate Interpretation ⟹ APPROVE/REJECT
# 3. Release Scope and Limitations ⟹ APPROVE/REJECT
#
# Update: independent_sensor_review.json with gate decisions
```

---

## Optional: Spectral/Action Layers (Stage 5)

If you have computed spectral indices (NDVI, etc.) or action layers (cooling access graphs, intervention zones), you can release them after Stage 4.

```bash
# Create overlay GeoJSON from spectral analysis
python3 -c "
import json
# Load your spectral index results (e.g., componentwise graph)
# Convert to GeoJSON FeatureCollection
# Save as: data/cities/santa-fe/overlays/candidates/spectral-candidate.geojson
"

# Submit for review
python3 scripts/review_scoped_spectral.py \
  --city santa-fe \
  --candidate-id spectral-candidate \
  --request-review

# Manual: Domain expert reviews and approves:
# 1. Scale Sensitivity Interpretation
# 2. Scoped Spectral Release Review
#
# Upon approval:
python3 scripts/review_scoped_spectral.py \
  --city santa-fe \
  --candidate-id spectral-candidate \
  --approve

# This promotes the spectral layer to overlays/promoted/
```

---

## Troubleshooting

### "City directory does not exist"
```bash
# Solution: Run init_city.py again
python3 scripts/init_city.py --city santa-fe --name "Santa Fe" --region "New Mexico"
```

### "Boundary GeoJSON is not valid"
```bash
# Check for common issues:
# 1. Missing "coordinates" in geometry
# 2. Wrong coordinate order (should be [lon, lat])
# 3. Unclosed rings (first ≠ last coordinate)

python3 -c "
import json
from pathlib import Path

boundary = json.loads(Path('data/cities/santa-fe/boundary/candidates/my-boundary.geojson').read_text())
print(f'Type: {boundary.get(\"type\")}')
print(f'Features: {len(boundary.get(\"features\", []))}')
print(f'First feature geometry: {boundary[\"features\"][0][\"geometry\"][\"type\"]}')
"
```

### "Thermal coverage is too low (<90%)"
```bash
# Option 1: Use a composite of multiple scenes
python3 scripts/create_thermal_composite.py \
  --city santa-fe \
  --scenes LC08_L2SP_032037_20240625_02_T1 LC08_L2SP_032037_20240711_02_T1 \
  --method median \
  --output ls8_summer_2024_composite

# Option 2: Adjust target coverage threshold in thermal_acquisition_plan.json
# (Not recommended - but sometimes necessary for smaller cities)
```

### "Validation failed: checksums don't match"
```bash
# Regenerate checksums (they may have been modified)
python3 scripts/resync_checksums.py --city santa-fe --recompute

# This will:
# 1. Recompute SHA256 for all layer files
# 2. Update all metadata files
# 3. Ensure consistency across records
```

---

## Contract Validation

After every change, run validation to ensure compliance:

```bash
# Validate single city
python3 scripts/validate_city_contract.py --city santa-fe

# Validate all cities
python3 scripts/validate_city_contract.py

# Expected output:
# ✅ SANTA-FE
# ======================================================================
#   📂 METADATA
#      ✅ File exists: metadata/city_profile.json
#      ✅ File exists: metadata/boundary_promotion.json
#      ...
#   📂 SCHEMA
#      ✅ city_profile.json has all required fields
#      ...
#   📂 STRUCTURE
#      ✅ Directory exists: boundary
#      ...
#
# ======================================================================
# 📊 SUMMARY: 22 checks
#    ✅ Passed: 22
# ======================================================================
```

**If validation fails**: Run remediation:
```bash
python3 scripts/remediate_city_contract.py --city santa-fe
```

---

## Timeline Reference

| Phase | Task | Duration | Input | Output |
|-------|------|----------|-------|--------|
| 1 | Initialize | 5 min | City ID, name, region | Directories + metadata files |
| 2 | Boundary | 30 min | Boundary GeoJSON | boundary/registered/*.geojson |
| 3 | Thermal Acq | 1-2 hours | Acquisition strategy | thermal/candidates/* (raw data) |
| 3 | Thermal Process | Included | Raw scenes | thermal/processed/*/heatmap.geojson |
| 4 | Thermal Promo | 10 min | QA approval | overlays/promoted/heatmap.geojson |
| 5 | Validation | 5 min | Full package | Deployment readiness report |
| **TOTAL** | **ALL PHASES** | **2-4 hours** | Boundary + thermal data | **City live on web** ✅ |

---

## Existing Cities Status

All existing cities now follow this exact workflow and contract:

| City | Status | Phase | Action |
|------|--------|-------|--------|
| Boston | ✅ Compliant | 3 (Thermal) | No further action needed |
| Bengaluru | ✅ Compliant | 4 (Multi-Sensor) | No further action needed |
| Chicago | ✅ Compliant | 3 (Thermal) | No further action needed |
| Houston | ✅ Compliant | 3 (Thermal) | No further action needed |
| Los Angeles | ✅ Compliant | 3 (Thermal) | No further action needed |
| New York City | ✅ Compliant | 3 (Thermal) | No further action needed |

**Validation Result**: All 132 contract checks PASS ✅

---

## Key Files Reference

| File | Purpose |
|------|---------|
| [CITY_CONTRACT_STANDARD.md](../CITY_CONTRACT_STANDARD.md) | Contract definition + schemas |
| [scripts/init_city.py](../scripts/init_city.py) | Initialize new city |
| [scripts/validate_city_contract.py](../scripts/validate_city_contract.py) | Validate compliance |
| [scripts/remediate_city_contract.py](../scripts/remediate_city_contract.py) | Auto-fix violations |
| [core/city_onboarding_contract.py](../core/city_onboarding_contract.py) | Python validation logic |
| [server/cityData.ts](../server/cityData.ts) | TypeScript city loader |

---

## Questions?

Refer to:
1. **[CITY_CONTRACT_STANDARD.md](../CITY_CONTRACT_STANDARD.md)** - Full contract definition
2. **[BENGALURU_ONBOARDING_PROGRESS.md](../docs/BENGALURU_ONBOARDING_PROGRESS.md)** - Real example of Stage 4
3. **Script help**: `python3 scripts/init_city.py --help`

---

**Last Updated**: 2026-12-08  
**Version**: 1.0  
**Status**: ACTIVE - ALL NEW CITIES FOLLOW THIS WORKFLOW
