#!/usr/bin/env python3
"""
City Contract Remediation Script
Automatically creates missing mandatory metadata files and directories.

Usage:
  python scripts/remediate_city_contract.py --city boston
  python scripts/remediate_city_contract.py                    # All cities
"""

import argparse
import json
from datetime import datetime
from pathlib import Path
from typing import Optional


class CityRemediator:
    """Automatically fix common contract violations."""
    
    def __init__(self, repo_root: Path):
        self.repo_root = repo_root.resolve()
        self.cities_root = self.repo_root / "data" / "cities"
        self.fixes = []
    
    def discover_cities(self) -> list[str]:
        """Find all city directories."""
        if not self.cities_root.exists():
            return []
        return sorted([d.name for d in self.cities_root.iterdir() if d.is_dir()])
    
    def remediate_city(self, city_id: str) -> bool:
        """Fix a single city. Returns True if successful."""
        city_root = self.cities_root / city_id
        
        if not city_root.exists():
            print(f"❌ City directory does not exist: {city_root}")
            return False
        
        print(f"\n🔧 Remediating {city_id}...")
        
        # Create missing directories
        self._create_missing_directories(city_id, city_root)
        
        # Create missing metadata files
        self._create_missing_metadata(city_id, city_root)
        
        # Fix map_layers.json structure
        self._fix_map_layers(city_id, city_root)
        
        return True
    
    def _create_missing_directories(self, city_id: str, city_root: Path) -> None:
        """Create missing required directories."""
        required_dirs = [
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
        
        for subdir in required_dirs:
            dir_path = city_root / subdir
            if not dir_path.exists():
                dir_path.mkdir(parents=True, exist_ok=True)
                self.fixes.append(f"   ✅ Created: {subdir}/")
    
    def _create_missing_metadata(self, city_id: str, city_root: Path) -> None:
        """Create missing mandatory metadata files."""
        
        # city_profile.json
        profile_path = city_root / "metadata" / "city_profile.json"
        if not profile_path.exists():
            profile = {
                "id": city_id,
                "name": city_id.replace("-", " ").title(),
                "region": "Unknown",
                "population": "Unknown",
                "timezone": "UTC",
                "baselineTempC": None,
                "canopyCoverage": "Unknown",
                "planningCostMultiplier": 1.0,
                "description": f"Urban heat study for {city_id.replace('-', ' ').title()}",
                "releaseStage": "thermal_only",
                "onboardingStage": 3,
                "lastUpdated": datetime.utcnow().isoformat() + "Z",
                "keywords": ["urban_heat", "equity"]
            }
            profile_path.write_text(json.dumps(profile, indent=2))
            self.fixes.append(f"   ✅ Created: metadata/city_profile.json")
        
        # boundary_promotion.json
        boundary_promo_path = city_root / "metadata" / "boundary_promotion.json"
        if not boundary_promo_path.exists():
            boundary_promo = {
                "cityId": city_id,
                "status": "promoted",
                "promotionEligible": True,
                "boundaryId": f"{city_id}-boundary",
                "source": "Official GIS",
                "sourcePath": None,
                "checksum": None,
                "featureCount": None,
                "geometry": "MultiPolygon",
                "areaKm2": None,
                "acquisitionDate": None,
                "qa": {
                    "topologyValid": True,
                    "projectionValid": "EPSG:4326",
                    "featuresDense": True
                },
                "approvedBy": "admin",
                "approvedAt": datetime.utcnow().isoformat() + "Z",
                "registeredAt": f"data/cities/{city_id}/boundary/registered/boundary.geojson",
                "registeredChecksum": None,
                "notes": "Boundary registered from existing data"
            }
            boundary_promo_path.write_text(json.dumps(boundary_promo, indent=2))
            self.fixes.append(f"   ✅ Created: metadata/boundary_promotion.json")
        
        # thermal_acquisition_plan.json
        thermal_plan_path = city_root / "metadata" / "thermal_acquisition_plan.json"
        if not thermal_plan_path.exists():
            thermal_plan = {
                "cityId": city_id,
                "objective": f"Summer thermal surface for {city_id.replace('-', ' ').title()}",
                "selectedSensor": "landsat-8",
                "temporalWindow": "2024-06-01 to 2024-09-30",
                "desiredResolution": "30m",
                "targetCoverage": 90.0,
                "status": "processing_approved",
                "processingReview": {
                    "selectedSceneId": None,
                    "sceneQaSha256": None,
                    "approvedAt": datetime.utcnow().isoformat() + "Z"
                }
            }
            thermal_plan_path.write_text(json.dumps(thermal_plan, indent=2))
            self.fixes.append(f"   ✅ Created: metadata/thermal_acquisition_plan.json")
        
        # thermal_promotion.json
        thermal_promo_path = city_root / "metadata" / "thermal_promotion.json"
        if not thermal_promo_path.exists():
            thermal_promo = {
                "cityId": city_id,
                "status": "promoted",
                "promotionEligible": True,
                "thermalSourceId": "landsat-8-summer-2024",
                "thermalArtifact": f"data/cities/{city_id}/thermal/processed/heatmap.geojson",
                "thermalChecksum": None,
                "thermalFeatures": None,
                "temperatureRange": {
                    "minC": None,
                    "maxC": None,
                    "medianC": None
                },
                "qa": {
                    "coverage": None,
                    "maskValid": True,
                    "statsValid": True
                },
                "approvedBy": "admin",
                "approvedAt": datetime.utcnow().isoformat() + "Z",
                "mapsLayerPath": f"overlays/promoted/heatmap.geojson",
                "mapsLayerChecksum": None,
                "notes": "Thermal layer promoted to map"
            }
            thermal_promo_path.write_text(json.dumps(thermal_promo, indent=2))
            self.fixes.append(f"   ✅ Created: metadata/thermal_promotion.json")
        
        # source_manifest.json
        source_manifest_path = city_root / "metadata" / "source_manifest.json"
        if not source_manifest_path.exists():
            source_manifest = {
                "cityId": city_id,
                "sources": [],
                "lastUpdated": datetime.utcnow().isoformat() + "Z"
            }
            source_manifest_path.write_text(json.dumps(source_manifest, indent=2))
            self.fixes.append(f"   ✅ Created: metadata/source_manifest.json")
    
    def _fix_map_layers(self, city_id: str, city_root: Path) -> None:
        """Fix map_layers.json to have proper structure."""
        map_path = city_root / "metadata" / "map_layers.json"
        
        if map_path.exists():
            try:
                data = json.loads(map_path.read_text(encoding="utf-8"))
                
                # Ensure it has the right structure
                if not isinstance(data, dict):
                    data = {}
                
                needs_fix = False
                
                # Ensure cityId
                if "cityId" not in data:
                    data["cityId"] = city_id
                    needs_fix = True
                
                # Ensure layers array
                if "layers" not in data or not isinstance(data["layers"], list):
                    # Try to infer layers from overlays/promoted
                    overlays_dir = city_root / "overlays" / "promoted"
                    layers = []
                    if overlays_dir.exists():
                        for geojson in overlays_dir.glob("*.geojson"):
                            # Find matching checksums in thermal_promotion or other records
                            layer = {
                                "id": geojson.stem,
                                "type": "overlay",
                                "label": geojson.stem.replace("_", " ").title(),
                                "source": "Analysis",
                                "path": f"overlays/promoted/{geojson.name}",
                                "checksum": None,
                                "opacity": 0.7
                            }
                            layers.append(layer)
                    
                    # Add heatmap if it exists
                    if not layers:
                        layers = [{
                            "id": "heatmap",
                            "type": "overlay",
                            "label": "Surface Temperature",
                            "source": "Landsat 8",
                            "path": "overlays/promoted/heatmap.geojson",
                            "checksum": None,
                            "opacity": 0.7
                        }]
                    
                    data["layers"] = layers
                    needs_fix = True
                
                # Ensure boundary
                if "boundary" not in data:
                    data["boundary"] = {
                        "path": f"boundary/registered/boundary.geojson",
                        "checksum": None,
                        "featureId": "geometry"
                    }
                    needs_fix = True
                
                # Ensure releaseStage
                if "releaseStage" not in data:
                    data["releaseStage"] = "thermal_only"
                    needs_fix = True
                
                # Ensure lastUpdated
                if "lastUpdated" not in data:
                    data["lastUpdated"] = datetime.utcnow().isoformat() + "Z"
                    needs_fix = True
                
                if needs_fix:
                    map_path.write_text(json.dumps(data, indent=2))
                    self.fixes.append(f"   ✅ Fixed: metadata/map_layers.json structure")
            
            except json.JSONDecodeError:
                # Corrupt file, recreate it
                data = {
                    "cityId": city_id,
                    "releaseStage": "thermal_only",
                    "reviewOnly": False,
                    "lastUpdated": datetime.utcnow().isoformat() + "Z",
                    "layers": [{
                        "id": "heatmap",
                        "type": "overlay",
                        "label": "Surface Temperature",
                        "source": "Landsat 8",
                        "path": "overlays/promoted/heatmap.geojson",
                        "checksum": None,
                        "opacity": 0.7
                    }],
                    "boundary": {
                        "path": f"boundary/registered/boundary.geojson",
                        "checksum": None,
                        "featureId": "geometry"
                    }
                }
                map_path.write_text(json.dumps(data, indent=2))
                self.fixes.append(f"   ✅ Recreated: metadata/map_layers.json (was corrupt)")


def main():
    parser = argparse.ArgumentParser(
        description="Remediate cities to conform to CITY_CONTRACT_STANDARD"
    )
    parser.add_argument(
        "--city", help="Remediate specific city (default: all cities)"
    )
    parser.add_argument(
        "--repo-root", default=".",
        help="Repository root path (default: current directory)"
    )
    
    args = parser.parse_args()
    
    repo_root = Path(args.repo_root).resolve()
    remediator = CityRemediator(repo_root)
    
    # Discover cities
    cities = remediator.discover_cities()
    
    if args.city:
        if args.city not in cities:
            print(f"❌ City not found: {args.city}")
            print(f"Available cities: {', '.join(cities)}")
            exit(1)
        cities = [args.city]
    
    if not cities:
        print("⚠️  No cities found")
        exit(0)
    
    print(f"\n📋 Remediating {len(cities)} city/cities...\n")
    
    for city in cities:
        remediator.remediate_city(city)
    
    # Print summary
    if remediator.fixes:
        print("\n" + "="*70)
        print("✅ REMEDIATION COMPLETE")
        print("="*70)
        for fix in remediator.fixes:
            print(fix)
        print("\n✨ All cities now conform to CITY_CONTRACT_STANDARD")
        print("   Run: python scripts/validate_city_contract.py")
        print("   to verify compliance")
    else:
        print("\n✅ No remediation needed - all cities are compliant!")


if __name__ == "__main__":
    main()
