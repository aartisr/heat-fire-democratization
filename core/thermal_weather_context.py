"""Bounded NASA POWER context acquisition for thermal interpretation review."""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse
import urllib.request
from datetime import datetime

from .cities import normalize_city_key, resolve_boundary_path
from shapely.geometry import shape
from shapely.ops import unary_union


POWER_ENDPOINT = "https://power.larc.nasa.gov/api/temporal/hourly/point"
PARAMETERS = ("T2M", "ALLSKY_SFC_SW_DWN", "CLOUD_AMT", "PRECTOTCORR")


def _utc_key(value: str) -> str:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).strftime("%Y%m%d%H")


def _receipt_window(receipt: dict[str, object]) -> tuple[str | None, str | None]:
    start = receipt.get("startDate")
    end = receipt.get("endDate")
    if isinstance(start, str) and isinstance(end, str):
        return start, end
    source_url = receipt.get("sourceUrl")
    if not isinstance(source_url, str):
        return None, None
    query = parse_qs(urlparse(source_url).query)
    return (query.get("start") or [None])[0], (query.get("end") or [None])[0]


def resolve_power_context_receipt(
    repo_root: Path, city_id: str, captured_at: list[str],
) -> Path:
    """Resolve exactly one checksum-valid city receipt covering all observations."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    provider_root = root / "data" / "cities" / key / "thermal" / "provider_responses"
    required_keys = {_utc_key(value) for value in captured_at}
    matches: list[Path] = []
    for receipt_path in sorted(provider_root.glob("*_receipt.json")):
        try:
            receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
            if receipt.get("cityId") != key or receipt.get("provider") != "NASA POWER":
                continue
            if receipt.get("truthStatus") != "modeled_hourly_context_not_surface_temperature_validation":
                continue
            response = (root / str(receipt["response"])).resolve()
            if provider_root.resolve() not in response.parents:
                continue
            raw = response.read_bytes()
            if sha256(raw).hexdigest() != receipt.get("responseSha256"):
                continue
            parameters = json.loads(raw)["properties"]["parameter"]
            if all(required_keys <= set(parameters[name]) for name in PARAMETERS):
                matches.append(receipt_path.resolve())
        except (KeyError, OSError, TypeError, ValueError, json.JSONDecodeError):
            continue
    if not matches:
        raise ValueError("No checksum-valid NASA POWER receipt covers every compared observation.")
    if len(matches) > 1:
        windows = [_receipt_window(json.loads(path.read_text(encoding="utf-8"))) for path in matches]
        raise ValueError(f"Multiple NASA POWER receipts cover the comparison period: {windows}")
    return matches[0]


def capture_power_context(
    repo_root: Path, city_id: str, *, start: str, end: str,
    fetched_at: str, output: Path,
) -> dict[str, object]:
    repo_root = repo_root.resolve()
    key = normalize_city_key(city_id)
    output = (repo_root / output).resolve() if not output.is_absolute() else output.resolve()
    city_root = (repo_root / "data" / "cities" / key).resolve()
    if city_root not in output.parents:
        raise ValueError("Weather context output must remain inside the selected city directory.")
    boundary = resolve_boundary_path(key, repo_root=repo_root)
    if boundary is None:
        raise ValueError("Registered boundary is required.")
    payload = json.loads(boundary.read_text(encoding="utf-8"))
    geometries = [shape(feature["geometry"]) for feature in payload.get("features", [])] if payload.get("type") == "FeatureCollection" else [shape(payload.get("geometry", payload))]
    centroid = unary_union(geometries).centroid
    query = urlencode({
        "parameters": ",".join(PARAMETERS), "community": "RE",
        "longitude": round(centroid.x, 6), "latitude": round(centroid.y, 6),
        "start": start, "end": end, "format": "JSON", "time-standard": "UTC",
    })
    url = f"{POWER_ENDPOINT}?{query}"
    if urlparse(url).hostname != "power.larc.nasa.gov":
        raise ValueError("Unexpected weather-context host.")
    with urllib.request.urlopen(url, timeout=60) as response:
        raw = response.read(8 * 1024 * 1024 + 1)
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("NASA POWER response exceeds the bounded capture limit.")
    parsed = json.loads(raw)
    parameters = parsed.get("properties", {}).get("parameter", {})
    if set(PARAMETERS) - set(parameters):
        raise ValueError("NASA POWER response is missing required parameters.")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(raw)
    receipt = {
        "schemaVersion": 1, "cityId": key, "provider": "NASA POWER",
        "sourceUrl": url, "fetchedAt": fetched_at,
        "startDate": start, "endDate": end,
        "boundary": str(boundary.relative_to(repo_root)),
        "boundarySha256": sha256(boundary.read_bytes()).hexdigest(),
        "response": str(output.relative_to(repo_root)),
        "responseSha256": sha256(raw).hexdigest(),
        "parameters": list(PARAMETERS), "timeStandard": "UTC",
        "truthStatus": "modeled_hourly_context_not_surface_temperature_validation",
        "outputsPromoted": False,
    }
    receipt_path = output.with_name(f"{output.stem}_receipt.json")
    receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    return receipt


def observation_context(repo_root: Path, receipt_path: Path, captured_at: str) -> dict[str, object]:
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    response_path = repo_root / receipt["response"]
    if sha256(response_path.read_bytes()).hexdigest() != receipt.get("responseSha256"):
        raise ValueError("NASA POWER response checksum has drifted.")
    payload = json.loads(response_path.read_text(encoding="utf-8"))
    key = _utc_key(captured_at)
    parameters = payload["properties"]["parameter"]
    return {name: parameters[name].get(key) for name in PARAMETERS}
