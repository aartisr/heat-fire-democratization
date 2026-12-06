#!/usr/bin/env python3
"""Validate hashes and repository paths declared by a city source manifest."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from core.cities import normalize_city_key


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_provenance(repo_root: Path, city_id: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    manifest_path = repo_root / "data" / "cities" / key / "metadata" / "source_manifest.json"
    errors: list[str] = []
    checked = 0
    if not manifest_path.exists():
        return {"cityId": key, "valid": False, "checked": 0, "errors": [f"Missing source manifest: {manifest_path}"]}
    payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    for source in payload.get("sources", []):
        relative = source.get("path")
        expected = source.get("sha256")
        if not isinstance(relative, str) or not isinstance(expected, str):
            errors.append(f"Source {source.get('id', '<unknown>')} must declare path and sha256.")
            continue
        path = (repo_root / relative).resolve()
        if not path.is_file():
            errors.append(f"Source {source.get('id', '<unknown>')} path does not exist: {relative}")
            continue
        checked += 1
        actual = sha256(path)
        if actual != expected:
            errors.append(f"Hash mismatch for {relative}: expected {expected}, got {actual}")
    return {"cityId": key, "valid": not errors, "checked": checked, "errors": errors}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_provenance(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
