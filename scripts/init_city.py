#!/usr/bin/env python3
"""
Generic City Initialization Script
Initializes a new city with standard directory structure and mandatory metadata.

Usage:
  python scripts/init_city.py --city <city-id> --name "<City Name>" --region "<Region>"
  
Example:
  python scripts/init_city.py --city santa-fe --name "Santa Fe" --region "New Mexico, USA"
"""

import argparse
import json
from datetime import datetime
from pathlib import Path
from typing import Optional


def init_city(repo_root: Path, city_id: str, city_name: str, region: str) -> dict[str, str]:
    """
    Initialize a new city with standard directory structure.
    
    Returns: dict with paths created
    """
    
    # Validate city_id
    if not city_id:
        raise ValueError("city_id cannot be empty")
    if not city_id.islower():
        raise ValueError("city_id must be lowercase (use - for spaces)")
    
    city_root = repo_root / "data" / "cities" / city_id
    
    # Check if already exists
    if city_root.exists():
        raise ValueError(f"City {city_id} already exists at {city_root}")
    
    # Create directory structure
    dirs_to_create = [
        "boundary/candidates",
        "boundary/registered",
        "thermal/candidates",
        "thermal/processed",
        "overlays/candidates",
        "overlays/promoted",
        "overlays/archive",
        "metadata",
        "guides",
        "sources",
    ]
    
    created_paths = {}
    
    for subdir in dirs_to_create:
        dir_path = city_root / subdir
        dir_path.mkdir(parents=True, exist_ok=True)
        created_paths[subdir] = str(dir_path.relative_to(repo_root))
    
    # Create city_profile.json (MANDATORY)
    city_profile = {
        "id": city_id,
        "name": city_name,
        "region": region,
        "population": "Unknown (to be populated)",
        "timezone": "UTC",
        "baselineTempC": None,
        "canopyCoverage": "Unknown",
        "planningCostMultiplier": 1.0,
        "description": f"Urban heat study for {city_name}",
        "releaseStage": "research",
        "onboardingStage": 1,
        "lastUpdated": datetime.utcnow().isoformat() + "Z",
        "keywords": ["urban_heat", "equity"]
    }
    
    profile_path = city_root / "metadata" / "city_profile.json"
    profile_path.write_text(json.dumps(city_profile, indent=2))
    created_paths["city_profile.json"] = str(profile_path.relative_to(repo_root))
    
    # Create boundary_promotion.json (MANDATORY - EMPTY INITIALLY)
    boundary_promotion = {
        "cityId": city_id,
        "status": "candidate",
        "promotionEligible": False,
        "boundaryId": None,
        "source": None,
        "sourcePath": None,
        "checksum": None,
        "featureCount": None,
        "geometry": None,
        "areaKm2": None,
        "acquisitionDate": None,
        "qa": {
            "topologyValid": None,
            "projectionValid": None,
            "featuresDense": None
        },
        "approvedBy": None,
        "approvedAt": None,
        "registeredAt": None,
        "registeredChecksum": None,
        "notes": "Boundary promotion pending"
    }
    
    boundary_promotion_path = city_root / "metadata" / "boundary_promotion.json"
    boundary_promotion_path.write_text(json.dumps(boundary_promotion, indent=2))
    created_paths["boundary_promotion.json"] = str(boundary_promotion_path.relative_to(repo_root))
    
    # Create thermal_sources.json (MANDATORY - EMPTY INITIALLY)
    thermal_sources = {
        "registry": []
    }
    
    thermal_sources_path = city_root / "metadata" / "thermal_sources.json"
    thermal_sources_path.write_text(json.dumps(thermal_sources, indent=2))
    created_paths["thermal_sources.json"] = str(thermal_sources_path.relative_to(repo_root))
    
    # Create thermal_acquisition_plan.json (MANDATORY - EMPTY INITIALLY)
    thermal_acquisition_plan = {
        "cityId": city_id,
        "objective": None,
        "selectedSensor": None,
        "temporalWindow": None,
        "desiredResolution": None,
        "targetCoverage": 90.0,
        "status": "candidate_selection",
        "processingReview": None
    }
    
    thermal_plan_path = city_root / "metadata" / "thermal_acquisition_plan.json"
    thermal_plan_path.write_text(json.dumps(thermal_acquisition_plan, indent=2))
    created_paths["thermal_acquisition_plan.json"] = str(thermal_plan_path.relative_to(repo_root))
    
    # Create thermal_promotion.json (MANDATORY - EMPTY INITIALLY)
    thermal_promotion = {
        "cityId": city_id,
        "status": "candidate",
        "promotionEligible": False,
        "thermalSourceId": None,
        "thermalArtifact": None,
        "thermalChecksum": None,
        "thermalFeatures": None,
        "temperatureRange": None,
        "qa": {
            "coverage": None,
            "maskValid": None,
            "statsValid": None
        },
        "approvedBy": None,
        "approvedAt": None,
        "mapsLayerPath": None,
        "mapsLayerChecksum": None,
        "notes": "Thermal promotion pending"
    }
    
    thermal_promotion_path = city_root / "metadata" / "thermal_promotion.json"
    thermal_promotion_path.write_text(json.dumps(thermal_promotion, indent=2))
    created_paths["thermal_promotion.json"] = str(thermal_promotion_path.relative_to(repo_root))
    
    # Create map_layers.json (MANDATORY - EMPTY INITIALLY)
    map_layers = {
        "cityId": city_id,
        "releaseStage": "research",
        "reviewOnly": False,
        "lastUpdated": datetime.utcnow().isoformat() + "Z",
        "layers": [],
        "boundary": {
            "path": None,
            "checksum": None,
            "featureId": "geometry"
        }
    }
    
    map_layers_path = city_root / "metadata" / "map_layers.json"
    map_layers_path.write_text(json.dumps(map_layers, indent=2))
    created_paths["map_layers.json"] = str(map_layers_path.relative_to(repo_root))
    
    # Create source_manifest.json (REQUIRED)
    source_manifest = {
        "cityId": city_id,
        "sources": [],
        "lastUpdated": datetime.utcnow().isoformat() + "Z"
    }
    
    source_manifest_path = city_root / "metadata" / "source_manifest.json"
    source_manifest_path.write_text(json.dumps(source_manifest, indent=2))
    created_paths["source_manifest.json"] = str(source_manifest_path.relative_to(repo_root))
    
    # Create README.md for city
    readme = f"""# {city_name}

**Region**: {region}  
**Status**: Research phase  
**Last Updated**: {datetime.utcnow().isoformat()}Z

## Overview

Urban heat study for {city_name}.

## Data Structure

- `boundary/` - Study boundary (administrative or custom)
- `thermal/` - Surface temperature data (satellite sensors)
- `overlays/` - Supporting analysis layers (cooling access, etc.)
- `metadata/` - Onboarding records and decision logs
- `guides/` - Public documentation

## Study Guide

See [guides/study_guide.md](guides/study_guide.md) for methodology and interpretation guidance.

## Data Sources

For data attribution and licensing, see [guides/data_sources.md](guides/data_sources.md).
"""
    
    readme_path = city_root / "README.md"
    readme_path.write_text(readme)
    created_paths["README.md"] = str(readme_path.relative_to(repo_root))
    
    # Create guides/study_guide.md (TEMPLATE)
    study_guide = f"""# {city_name} Study Guide

## Methodology

This study analyzes urban heat in {city_name} using satellite thermal imagery and supplementary data layers.

## Data Sources

### Thermal Surface Temperature
- **Primary**: [To be populated]
- **Resolution**: [To be populated]
- **Date Range**: [To be populated]

### Boundary
- **Source**: [To be populated]
- **Date**: [To be populated]

## Interpretation

[To be populated with guidance on data usage and limitations]

## Limitations

[To be populated with known limitations, biases, and gaps]
"""
    
    guide_path = city_root / "guides" / "study_guide.md"
    guide_path.write_text(study_guide)
    created_paths["guides/study_guide.md"] = str(guide_path.relative_to(repo_root))
    
    # Create guides/data_sources.md (TEMPLATE)
    data_sources = f"""# Data Sources and Attribution

## {city_name}

### Boundary
[Attribution and licensing information]

### Thermal Data
[Attribution and licensing information]

### Supporting Data
[Attribution and licensing information]
"""
    
    sources_path = city_root / "guides" / "data_sources.md"
    sources_path.write_text(data_sources)
    created_paths["guides/data_sources.md"] = str(sources_path.relative_to(repo_root))
    
    # Create sources/README.md
    sources_readme = """# Data Acquisition Records

This directory contains the acquisition logs and provider responses for all data sources used in this city study.

## Directory Structure

Each provider has a subdirectory containing:
- Acquisition query parameters
- Download manifests
- Provider receipts
- Metadata responses

## Naming Convention

- `{provider-name}/` - Provider-specific directory
- `acquisition_logs.json` - Query parameters and results
- `download_manifest.json` - Files acquired
- `provider_response.json` - Provider metadata
"""
    
    sources_readme_path = city_root / "sources" / "README.md"
    sources_readme_path.write_text(sources_readme)
    created_paths["sources/README.md"] = str(sources_readme_path.relative_to(repo_root))
    
    return created_paths


def main():
    parser = argparse.ArgumentParser(
        description="Initialize a new city with standard directory structure and metadata."
    )
    parser.add_argument(
        "--city", required=True,
        help="City ID (lowercase, use - for spaces, e.g., 'santa-fe')"
    )
    parser.add_argument(
        "--name", required=True,
        help="City name (e.g., 'Santa Fe')"
    )
    parser.add_argument(
        "--region", required=True,
        help="Region/location (e.g., 'New Mexico, USA')"
    )
    parser.add_argument(
        "--repo-root", default=".",
        help="Repository root path (default: current directory)"
    )
    
    args = parser.parse_args()
    
    repo_root = Path(args.repo_root).resolve()
    
    try:
        created = init_city(repo_root, args.city, args.name, args.region)
        
        print(f"\n✅ City '{args.city}' initialized successfully!\n")
        print(f"📍 Location: {repo_root / 'data' / 'cities' / args.city}\n")
        print("📋 Created files and directories:")
        for key, path in sorted(created.items()):
            print(f"   {path}")
        
        print(f"\n📝 Next steps:")
        print(f"   1. Update metadata/city_profile.json with region details")
        print(f"   2. Add boundary: cp <boundary.geojson> data/cities/{args.city}/boundary/candidates/")
        print(f"   3. Promote boundary: python scripts/promote_boundary.py --city {args.city}")
        print(f"   4. Plan thermal acquisition: python scripts/plan_thermal_acquisition.py --city {args.city}")
        print(f"   5. Download and process thermal data")
        print(f"   6. Promote thermal: python scripts/promote_thermal.py --city {args.city}")
        print(f"\n✨ City is ready for onboarding!")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        exit(1)


if __name__ == "__main__":
    main()
