from __future__ import annotations

from dataclasses import asdict, dataclass
from hashlib import sha256
import json
from pathlib import Path


@dataclass(frozen=True)
class CityProfile:
    key: str
    name: str
    region: str = "Unknown"
    population: str = "Unknown"
    baseline_temp_c: float | None = None
    canopy_coverage: str = "Unknown"
    planning_cost_multiplier: float = 1.0
    default_crs: str = "EPSG:4326"
    boundary_candidates: tuple[str, ...] = ()
    expected_bounds: tuple[float, float, float, float] | None = None
    demo_notes: str = ""
    requires_uploaded_boundary: bool = False
    bundled: bool = False
    onboarding: dict[str, object] | None = None

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


_FALLBACK_CITY_REGISTRY: dict[str, CityProfile] = {
    "boston": CityProfile(
        key="boston",
        name="Boston",
        region="Northeast US",
        population="675k",
        baseline_temp_c=33.8,
        canopy_coverage="27%",
        planning_cost_multiplier=1.0,
        default_crs="EPSG:26986",
        boundary_candidates=(
            "data/cities/boston/boundary/municipal_boundary.geojson",
            "data/boston_boundary_precise.geojson",
            "data/boston_boundary.geojson",
        ),
        expected_bounds=(-71.25, 42.15, -70.80, 42.45),
        demo_notes="Boston is the bundled demo city with boundary files already available in the repo.",
    ),
    "new-york-city": CityProfile(
        key="new-york-city",
        name="New York City",
        region="Northeast US",
        population="8.8M",
        planning_cost_multiplier=1.12,
        default_crs="EPSG:2263",
        expected_bounds=(-74.35, 40.45, -73.65, 40.95),
        demo_notes="Upload a boundary GeoJSON to onboard New York City.",
        requires_uploaded_boundary=True,
    ),
    "chicago": CityProfile(
        key="chicago",
        name="Chicago",
        region="Midwest US",
        population="2.7M",
        planning_cost_multiplier=0.98,
        default_crs="EPSG:26916",
        expected_bounds=(-88.00, 41.60, -87.45, 42.10),
        demo_notes="Upload a boundary GeoJSON to onboard Chicago.",
        requires_uploaded_boundary=True,
    ),
    "los-angeles": CityProfile(
        key="los-angeles",
        name="Los Angeles",
        region="West US",
        population="3.8M",
        planning_cost_multiplier=1.08,
        default_crs="EPSG:2229",
        expected_bounds=(-118.75, 33.65, -118.10, 34.40),
        demo_notes="Upload a boundary GeoJSON to onboard Los Angeles.",
        requires_uploaded_boundary=True,
    ),
    "houston": CityProfile(
        key="houston",
        name="Houston",
        region="South US",
        population="2.3M",
        planning_cost_multiplier=0.95,
        default_crs="EPSG:2278",
        expected_bounds=(-95.85, 29.45, -94.95, 30.15),
        demo_notes="Upload a boundary GeoJSON to onboard Houston.",
        requires_uploaded_boundary=True,
    ),
    "custom": CityProfile(
        key="custom",
        name="Custom City",
        region="Custom",
        planning_cost_multiplier=1.0,
        demo_notes="Use this when you want to upload your own city boundary and rasters.",
        requires_uploaded_boundary=True,
    ),
}


def _load_city_catalog() -> dict[str, CityProfile]:
    """Load canonical city identity metadata shared with the TypeScript server."""
    catalog_path = Path(__file__).resolve().parents[1] / "data" / "city_catalog.json"
    try:
        payload = json.loads(catalog_path.read_text(encoding="utf-8"))
        records = payload.get("cities", [])
    except (OSError, json.JSONDecodeError):
        return _FALLBACK_CITY_REGISTRY
    catalog: dict[str, CityProfile] = {}
    for record in records:
        if not isinstance(record, dict) or not isinstance(record.get("id"), str):
            continue
        key = str(record["id"])
        bounds = record.get("expectedBounds")
        expected_bounds = tuple(float(value) for value in bounds) if isinstance(bounds, list) and len(bounds) == 4 else None
        boundary_candidates = tuple(str(item) for item in record.get("boundaryCandidates", []) if isinstance(item, str))
        catalog[key] = CityProfile(
            key=key,
            name=str(record.get("name", key.replace("-", " ").title())),
            region=str(record.get("region", "Unknown")),
            population=str(record.get("population", "Unknown")),
            baseline_temp_c=(
                float(record["baselineTempC"])
                if isinstance(record.get("baselineTempC"), (int, float))
                else None
            ),
            canopy_coverage=str(record.get("canopyCoverage", "Unknown")),
            planning_cost_multiplier=float(record.get("planningCostMultiplier", 1.0)),
            default_crs=str(record.get("defaultCrs", "EPSG:4326")),
            boundary_candidates=boundary_candidates,
            expected_bounds=expected_bounds,
            demo_notes=str(record.get("description", "")),
            requires_uploaded_boundary=bool(record.get("requiresUploadedBoundary", True)),
            bundled=bool(record.get("bundled", False)),
            onboarding=dict(record["onboarding"]) if isinstance(record.get("onboarding"), dict) else None,
        )
    return catalog or _FALLBACK_CITY_REGISTRY


_CITY_REGISTRY = _load_city_catalog()


def city_release_stage(city_id: str | None, repo_root: Path | None = None) -> str:
    """Return the shared release stage without promoting review evidence."""
    key = normalize_city_key(city_id)
    if is_bundled_city(key):
        return "bundled"
    root = repo_root or Path(__file__).resolve().parents[1]
    manifest_path = root / "data" / "cities" / key / "metadata" / "map_layers.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return "upload_first"
    if not isinstance(manifest, dict):
        return "upload_first"
    layers = manifest.get("layers")
    if (
        manifest.get("reviewOnly") is False
        and isinstance(layers, dict)
        and not layers
        and isinstance(manifest.get("thermalMetadata"), str)
    ):
        # Lazy import avoids a module cycle: thermal promotion normalization
        # depends on this catalog module, while release classification needs
        # the complete checksum chain rather than filename inference.
        from .thermal_promotion import validate_thermal_promotion

        if validate_thermal_promotion(root, key).get("promotionEligible") is True:
            return "thermal_only"
    if manifest.get("reviewOnly") is not True:
        return "upload_first"
    if isinstance(layers, dict) and any(
        isinstance(value, str) and (root / value).resolve().is_file()
        for value in layers.values()
    ):
        return "validated_review"
    return "upload_first"


def _load_city_aliases() -> dict[str, str]:
    catalog_path = Path(__file__).resolve().parents[1] / "data" / "city_catalog.json"
    try:
        records = json.loads(catalog_path.read_text(encoding="utf-8")).get("cities", [])
    except (OSError, json.JSONDecodeError):
        records = []
    return {
        str(alias).strip().lower().replace("_", "-"): str(record["id"])
        for record in records
        if isinstance(record, dict) and isinstance(record.get("id"), str)
        for alias in record.get("aliases", [])
        if isinstance(alias, str)
    }


_CITY_ALIASES = _load_city_aliases()


def _extract_geojson_lon_lat(payload: dict[str, object]) -> list[tuple[float, float]]:
    coords: list[tuple[float, float]] = []

    def walk(node: object) -> None:
        if isinstance(node, (list, tuple)):
            if len(node) >= 2 and isinstance(node[0], (int, float)) and isinstance(node[1], (int, float)):
                coords.append((float(node[0]), float(node[1])))
            else:
                for item in node:
                    walk(item)

    if payload.get("type") == "FeatureCollection":
        for feat in payload.get("features", []) or []:
            if isinstance(feat, dict) and isinstance(feat.get("geometry"), dict):
                walk(feat["geometry"].get("coordinates"))
    elif payload.get("type") == "Feature":
        geom = payload.get("geometry")
        if isinstance(geom, dict):
            walk(geom.get("coordinates"))
    elif isinstance(payload.get("coordinates"), (list, tuple)):
        walk(payload.get("coordinates"))
    return coords


def validate_boundary_bounds(city: str | None, payload: dict[str, object]) -> tuple[float, float, float, float]:
    """Validate that a GeoJSON boundary falls inside a city's expected geographic region."""
    profile = get_city_profile(city)
    coords = _extract_geojson_lon_lat(payload)
    if not coords:
        raise ValueError(f"Boundary GeoJSON for '{profile.key}' contains no coordinates.")
    xs = [pt[0] for pt in coords]
    ys = [pt[1] for pt in coords]
    bounds = (min(xs), min(ys), max(xs), max(ys))
    expected = profile.expected_bounds
    if expected is not None:
        ex_min_x, ex_min_y, ex_max_x, ex_max_y = expected
        if bounds[0] < ex_min_x or bounds[1] < ex_min_y or bounds[2] > ex_max_x or bounds[3] > ex_max_y:
            raise ValueError(
                f"Boundary for '{profile.key}' falls outside expected geographic envelope "
                f"{expected}: got {bounds}."
            )
    return bounds


def normalize_city_key(value: str | None) -> str:
    if not value:
        return "custom"
    normalized = value.strip().lower().replace("_", "-")
    normalized = "-".join(part for part in normalized.split() if part)
    return _CITY_ALIASES.get(normalized, normalized) or "custom"


def list_city_profiles() -> list[CityProfile]:
    return [profile for profile in _CITY_REGISTRY.values() if profile.key != "custom"] + [_CITY_REGISTRY["custom"]]


def get_city_profile(city: str | None) -> CityProfile:
    key = normalize_city_key(city)
    return _CITY_REGISTRY.get(
        key,
        CityProfile(key=key, name=key.replace("-", " ").title(), requires_uploaded_boundary=True),
    )


def is_bundled_city(city: str | None) -> bool:
    return get_city_profile(city).bundled


def resolve_boundary_path(
    city: str | None,
    boundary_path: str | None = None,
    *,
    repo_root: Path | None = None,
    validate_bounds: bool = False,
) -> Path | None:
    def _accept(candidate_path: Path) -> Path | None:
        if not candidate_path.exists():
            return None
        if validate_bounds:
            with candidate_path.open() as handle:
                payload = json.load(handle)
            validate_boundary_bounds(city, payload)
        return candidate_path

    if boundary_path:
        candidate = Path(boundary_path).expanduser()
        if not candidate.is_absolute():
            roots = [repo_root] if repo_root is not None else [Path.cwd()]
            for root in roots:
                resolved = (root / candidate).resolve()
                accepted = _accept(resolved)
                if accepted is not None:
                    return accepted
        accepted = _accept(candidate.resolve()) if candidate.exists() else None
        if accepted is not None:
            return accepted

    profile = get_city_profile(city)
    # An explicit repository root is an isolation boundary. Falling back to
    # the process cwd can leak a different checkout's registered artifacts
    # into tests, workers, or multi-tenant validation.
    roots = [repo_root] if repo_root is not None else [Path.cwd()]
    for candidate in profile.boundary_candidates:
        raw = Path(candidate)
        if raw.is_absolute():
            accepted = _accept(raw)
            if accepted is not None:
                return accepted
            continue
        for root in roots:
            resolved = (root / raw).resolve()
            accepted = _accept(resolved)
            if accepted is not None:
                return accepted
    # Upload-first cities become discoverable only through a committed,
    # checksum-bound registration marker. Merely placing a canonical-looking
    # file in the package never activates it.
    for root in roots:
        registration_path = root / "data" / "cities" / profile.key / "metadata" / "boundary_registration.json"
        try:
            registration = json.loads(registration_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        expected_relative = f"data/cities/{profile.key}/boundary/municipal_boundary.geojson"
        if not isinstance(registration, dict) or any((
            registration.get("status") != "registered",
            registration.get("cityId") != profile.key,
            registration.get("canonicalArtifact") != expected_relative,
        )):
            continue
        registered = root / expected_relative
        expected_hash = registration.get("canonicalSha256")
        if not registered.is_file() or not isinstance(expected_hash, str):
            continue
        if sha256(registered.read_bytes()).hexdigest() != expected_hash:
            continue
        promotion_relative = registration.get("promotionRecord")
        promotion_hash = registration.get("promotionSha256")
        if not isinstance(promotion_relative, str) or not isinstance(promotion_hash, str):
            continue
        promotion_path = (root / promotion_relative).resolve()
        city_root = (root / "data" / "cities" / profile.key).resolve()
        if not promotion_path.is_file() or city_root not in promotion_path.parents:
            continue
        if sha256(promotion_path.read_bytes()).hexdigest() != promotion_hash:
            continue
        accepted = _accept(registered.resolve())
        if accepted is not None:
            return accepted
    return None


def city_onboarding_summary(
    city: str | None,
    boundary_path: str | None = None,
    *,
    repo_root: Path | None = None,
) -> dict[str, object]:
    profile = get_city_profile(city)
    resolved_boundary = resolve_boundary_path(city, boundary_path, repo_root=repo_root)
    return {
        "city": profile.to_dict(),
        "boundary_path": str(resolved_boundary) if resolved_boundary else None,
        "boundary_available": resolved_boundary is not None,
    }
