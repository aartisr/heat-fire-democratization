#!/usr/bin/env python3
"""
City Contract Validation Script
Validates that all cities conform to the CITY_CONTRACT_STANDARD.

Usage:
  python scripts/validate_city_contract.py                    # Validate all cities
  python scripts/validate_city_contract.py --city boston      # Validate specific city
  python scripts/validate_city_contract.py --fix              # Auto-fix common issues
"""

import argparse
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Optional


@dataclass(frozen=True)
class ContractCheck:
    """Single validation check result."""
    check_id: str
    category: str
    status: str  # "pass" | "fail" | "warn"
    message: str
    remediation: Optional[str] = None


class CityContractValidator:
    """Validates city structure against CITY_CONTRACT_STANDARD."""
    
    def __init__(self, repo_root: Path):
        self.repo_root = repo_root.resolve()
        self.cities_root = self.repo_root / "data" / "cities"
        self.checks: list[ContractCheck] = []
    
    def discover_cities(self) -> list[str]:
        """Find all city directories."""
        if not self.cities_root.exists():
            return []
        return sorted([d.name for d in self.cities_root.iterdir() if d.is_dir()])
    
    def validate_city(self, city_id: str) -> bool:
        """Validate a single city. Returns True if all checks pass."""
        city_root = self.cities_root / city_id
        
        if not city_root.exists():
            self.checks.append(ContractCheck(
                check_id=f"{city_id}:exists",
                category="structure",
                status="fail",
                message=f"City directory does not exist: {city_root}",
                remediation=f"Create directory: mkdir -p {city_root}"
            ))
            return False
        
        # Check directory structure
        self._check_directories(city_id, city_root)
        
        # Check mandatory metadata files
        self._check_mandatory_metadata(city_id, city_root)
        
        # Check metadata schemas
        self._check_metadata_schemas(city_id, city_root)
        
        # Check file consistency
        self._check_file_consistency(city_id, city_root)
        
        return all(c.status == "pass" or c.status == "warn" for c in self.checks)
    
    def _check_directories(self, city_id: str, city_root: Path) -> None:
        """Validate directory structure."""
        required_dirs = [
            "boundary",
            "boundary/candidates",
            "boundary/registered",
            "thermal",
            "thermal/candidates",
            "thermal/processed",
            "overlays",
            "overlays/candidates",
            "overlays/promoted",
            "metadata",
            "guides",
            "sources",
        ]
        
        for subdir in required_dirs:
            dir_path = city_root / subdir
            if not dir_path.exists():
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:dir:{subdir}",
                    category="structure",
                    status="fail",
                    message=f"Missing directory: {subdir}",
                    remediation=f"mkdir -p {dir_path.relative_to(self.repo_root)}"
                ))
            else:
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:dir:{subdir}",
                    category="structure",
                    status="pass",
                    message=f"Directory exists: {subdir}"
                ))
    
    def _check_mandatory_metadata(self, city_id: str, city_root: Path) -> None:
        """Check that all mandatory metadata files exist."""
        mandatory_files = [
            "metadata/city_profile.json",
            "metadata/boundary_promotion.json",
            "metadata/thermal_sources.json",
            "metadata/thermal_acquisition_plan.json",
            "metadata/thermal_promotion.json",
            "metadata/map_layers.json",
            "metadata/source_manifest.json",
        ]
        
        for file_path in mandatory_files:
            full_path = city_root / file_path
            if not full_path.exists():
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:file:{file_path}",
                    category="metadata",
                    status="fail",
                    message=f"Missing mandatory metadata file: {file_path}",
                    remediation=f"Create {file_path} (see CITY_CONTRACT_STANDARD.md for schema)"
                ))
            else:
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:file:{file_path}",
                    category="metadata",
                    status="pass",
                    message=f"File exists: {file_path}"
                ))
    
    def _check_metadata_schemas(self, city_id: str, city_root: Path) -> None:
        """Validate metadata file schemas."""
        
        # city_profile.json
        profile_path = city_root / "metadata" / "city_profile.json"
        if profile_path.exists():
            try:
                profile = json.loads(profile_path.read_text(encoding="utf-8"))
                required_fields = ["id", "name", "region"]
                missing = [f for f in required_fields if f not in profile]
                if missing:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:city_profile",
                        category="schema",
                        status="fail",
                        message=f"city_profile.json missing fields: {missing}",
                        remediation="Add missing fields to metadata/city_profile.json"
                    ))
                else:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:city_profile",
                        category="schema",
                        status="pass",
                        message="city_profile.json has all required fields"
                    ))
            except json.JSONDecodeError as e:
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:schema:city_profile",
                    category="schema",
                    status="fail",
                    message=f"city_profile.json is not valid JSON: {e}",
                    remediation="Fix JSON syntax in metadata/city_profile.json"
                ))
        
        # boundary_promotion.json
        boundary_path = city_root / "metadata" / "boundary_promotion.json"
        if boundary_path.exists():
            try:
                boundary = json.loads(boundary_path.read_text(encoding="utf-8"))
                if "cityId" not in boundary or boundary["cityId"] != city_id:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:boundary_promotion",
                        category="schema",
                        status="warn",
                        message="boundary_promotion.json cityId does not match city directory",
                        remediation=f"Set cityId to '{city_id}' in metadata/boundary_promotion.json"
                    ))
                else:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:boundary_promotion",
                        category="schema",
                        status="pass",
                        message="boundary_promotion.json has valid cityId"
                    ))
            except json.JSONDecodeError as e:
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:schema:boundary_promotion",
                    category="schema",
                    status="fail",
                    message=f"boundary_promotion.json is not valid JSON: {e}",
                    remediation="Fix JSON syntax in metadata/boundary_promotion.json"
                ))
        
        # map_layers.json
        map_path = city_root / "metadata" / "map_layers.json"
        if map_path.exists():
            try:
                map_layers = json.loads(map_path.read_text(encoding="utf-8"))
                if "cityId" not in map_layers or map_layers["cityId"] != city_id:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:map_layers",
                        category="schema",
                        status="warn",
                        message="map_layers.json cityId does not match city directory",
                        remediation=f"Set cityId to '{city_id}' in metadata/map_layers.json"
                    ))
                elif "layers" not in map_layers or not isinstance(map_layers["layers"], list):
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:map_layers",
                        category="schema",
                        status="fail",
                        message="map_layers.json missing 'layers' array",
                        remediation="Add 'layers': [] to metadata/map_layers.json"
                    ))
                else:
                    self.checks.append(ContractCheck(
                        check_id=f"{city_id}:schema:map_layers",
                        category="schema",
                        status="pass",
                        message="map_layers.json has valid structure"
                    ))
            except json.JSONDecodeError as e:
                self.checks.append(ContractCheck(
                    check_id=f"{city_id}:schema:map_layers",
                    category="schema",
                    status="fail",
                    message=f"map_layers.json is not valid JSON: {e}",
                    remediation="Fix JSON syntax in metadata/map_layers.json"
                ))
    
    def _check_file_consistency(self, city_id: str, city_root: Path) -> None:
        """Check cross-file consistency."""
        
        # Check that cityId is consistent across all metadata files
        metadata_files = [
            "metadata/boundary_promotion.json",
            "metadata/thermal_sources.json",
            "metadata/thermal_acquisition_plan.json",
            "metadata/thermal_promotion.json",
            "metadata/map_layers.json",
            "metadata/source_manifest.json",
        ]
        
        for file_path in metadata_files:
            full_path = city_root / file_path
            if full_path.exists():
                try:
                    data = json.loads(full_path.read_text(encoding="utf-8"))
                    if isinstance(data, dict) and "cityId" in data and data["cityId"] != city_id:
                        self.checks.append(ContractCheck(
                            check_id=f"{city_id}:consistency:{file_path}",
                            category="consistency",
                            status="warn",
                            message=f"{file_path} has mismatched cityId",
                            remediation=f"Update cityId to '{city_id}'"
                        ))
                except json.JSONDecodeError:
                    pass


def print_report(validator: CityContractValidator, city_id: Optional[str] = None) -> bool:
    """Print validation report. Returns True if all checks pass."""
    
    # Group checks by city
    checks_by_city = {}
    for check in validator.checks:
        city = check.check_id.split(":")[0]
        if city not in checks_by_city:
            checks_by_city[city] = []
        checks_by_city[city].append(check)
    
    all_pass = True
    
    for city in sorted(checks_by_city.keys()):
        if city_id and city != city_id:
            continue
        
        city_checks = checks_by_city[city]
        city_pass = all(c.status in ["pass", "warn"] for c in city_checks)
        city_pass = city_pass and not any(c.status == "fail" for c in city_checks)
        
        if not city_pass:
            all_pass = False
        
        # Print city header
        status_icon = "✅" if city_pass else "❌"
        print(f"\n{status_icon} {city.upper()}")
        print("=" * 70)
        
        # Group checks by category
        checks_by_category = {}
        for check in city_checks:
            if check.category not in checks_by_category:
                checks_by_category[check.category] = []
            checks_by_category[check.category].append(check)
        
        for category in sorted(checks_by_category.keys()):
            print(f"\n  📂 {category.upper()}")
            for check in checks_by_category[category]:
                icon = "✅" if check.status == "pass" else ("⚠️" if check.status == "warn" else "❌")
                print(f"     {icon} {check.message}")
                if check.remediation and check.status != "pass":
                    print(f"        → {check.remediation}")
    
    return all_pass


def main():
    parser = argparse.ArgumentParser(
        description="Validate cities against CITY_CONTRACT_STANDARD"
    )
    parser.add_argument(
        "--city", help="Validate specific city (default: all cities)"
    )
    parser.add_argument(
        "--repo-root", default=".",
        help="Repository root path (default: current directory)"
    )
    
    args = parser.parse_args()
    
    repo_root = Path(args.repo_root).resolve()
    validator = CityContractValidator(repo_root)
    
    # Discover and validate cities
    cities = validator.discover_cities()
    
    if args.city:
        if args.city not in cities:
            print(f"❌ City not found: {args.city}")
            print(f"Available cities: {', '.join(cities)}")
            exit(1)
        cities = [args.city]
    
    if not cities:
        print("⚠️  No cities found")
        exit(1)
    
    for city in cities:
        validator.validate_city(city)
    
    # Print report
    all_pass = print_report(validator, args.city)
    
    # Summary
    fails = sum(1 for c in validator.checks if c.status == "fail")
    warns = sum(1 for c in validator.checks if c.status == "warn")
    
    print(f"\n\n{'='*70}")
    print(f"📊 SUMMARY: {len(validator.checks)} checks")
    print(f"   ✅ Passed: {len(validator.checks) - fails - warns}")
    if warns > 0:
        print(f"   ⚠️  Warnings: {warns}")
    if fails > 0:
        print(f"   ❌ Failed: {fails}")
    print(f"{'='*70}\n")
    
    if not all_pass:
        exit(1)


if __name__ == "__main__":
    main()
