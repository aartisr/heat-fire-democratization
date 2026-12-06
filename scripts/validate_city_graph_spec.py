#!/usr/bin/env python3
"""Validate a draft or release graph specification for a city package."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.cities import normalize_city_key


REQUIRED_FIELDS = ("cityId", "specVersion", "status", "scopeArtifact", "thermalInputArtifact", "graphUnit", "processingCrs", "adjacency", "edgeWeight", "laplacian", "fiedlerMethod")


def validate_graph_spec(repo_root: Path, city_id: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    path = repo_root / "data" / "cities" / key / "metadata" / "graph_spec.json"
    errors: list[str] = []
    if not path.exists():
        return {"cityId": key, "valid": False, "errors": [f"Missing graph specification: {path}"]}
    payload = json.loads(path.read_text(encoding="utf-8"))
    for field in REQUIRED_FIELDS:
        if not payload.get(field):
            errors.append(f"Missing required graph specification field: {field}")
    for field in ("scopeArtifact", "thermalInputArtifact"):
        artifact = payload.get(field)
        if isinstance(artifact, str) and not (repo_root / artifact).exists():
            errors.append(f"Referenced graph input does not exist: {artifact}")
    if payload.get("status") not in {"draft_for_technical_and_local_review", "approved", "released"}:
        errors.append("Graph specification status is not recognized.")
    if payload.get("status") == "released" and payload.get("missingInputs"):
        errors.append("A released graph specification cannot retain missingInputs.")
    return {"cityId": key, "valid": not errors, "status": payload.get("status"), "errors": errors, "notYetComputed": payload.get("notYetComputed", [])}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_graph_spec(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
