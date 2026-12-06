#!/usr/bin/env python3
"""Validate a city package draft without treating it as a released package."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.city_experience import artifact_spec_by_id
from core.cities import normalize_city_key


def validate_package_draft(repo_root: Path, city_id: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    path = repo_root / "data" / "cities" / key / "metadata" / "package_manifest.draft.json"
    errors: list[str] = []
    if not path.exists():
        return {"cityId": key, "valid": False, "errors": [f"Missing package draft: {path}"]}
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("cityId") != key:
        errors.append("Draft cityId does not match the requested city.")
    if payload.get("status") != "not_registered":
        errors.append("A draft package must remain not_registered until release review passes.")
    for artifact_id in payload.get("artifactIds", []):
        spec = artifact_spec_by_id(str(artifact_id))
        if spec is None:
            errors.append(f"Unknown artifact id: {artifact_id}")
        elif not (repo_root / spec.relative_path).exists():
            errors.append(f"Missing draft artifact file: {spec.relative_path}")
    if payload.get("bottleneckArtifactId") is not None or payload.get("coolingArtifactId") is not None:
        errors.append("Draft must not declare spectral overlays before they are validated.")
    return {"cityId": key, "valid": not errors, "status": payload.get("status"), "artifactCount": len(payload.get("artifactIds", [])), "errors": errors}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_package_draft(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
