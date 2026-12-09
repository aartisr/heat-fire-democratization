"""Executable, city-neutral onboarding readiness contract."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from hashlib import sha256
import json
from pathlib import Path

from .cities import get_city_profile, normalize_city_key, resolve_boundary_path
from .city_activation_sla import build_city_activation_sla
from .city_experience import artifact_path, artifact_specs_for_city, bundled_package_specs, resolve_city_experience
from .city_package_contract import validate_bundled_package
from .city_jurisdiction import jurisdiction_contract
from .boundary_promotion import validate_boundary_promotion
from .thermal_acquisition_plan import validate_thermal_acquisition_plan
from .ecostress_acquisition import validate_ecostress_selection
from .independent_sensor_comparison import validate_independent_sensor_comparison
from .independent_sensor_review import validate_independent_sensor_review
from .independent_sensor_review_packet import validate_review_packet
from .scoped_spectral_preflight import validate_scoped_spectral_preflight
from .thermal_promotion import validate_thermal_promotion


@dataclass(frozen=True)
class OnboardingCheck:
    id: str
    status: str
    detail: str

    def to_dict(self) -> dict[str, str]:
        return asdict(self)


def _candidate_evidence(repo_root: Path, city_key: str) -> list[dict[str, object]]:
    """Describe source-backed candidate artifacts without promoting them."""
    if validate_thermal_promotion(repo_root, city_key).get("promotionEligible") is True:
        return []
    candidates: list[dict[str, object]] = []
    city_root = repo_root / "data" / "cities" / city_key
    thermal_plan_path = city_root / "metadata" / "thermal_acquisition_plan.json"
    try:
        thermal_plan = json.loads(thermal_plan_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        thermal_plan = {}
    processing_review = thermal_plan.get("processingReview", {}) if isinstance(thermal_plan, dict) else {}
    selected_scene_id = processing_review.get("selectedSceneId") if thermal_plan.get("status") == "processing_approved" else None
    candidate_root = (city_root / "thermal" / "candidates").resolve()
    plan_sha256 = sha256(thermal_plan_path.read_bytes()).hexdigest() if thermal_plan_path.is_file() else None
    for metadata_path in sorted((city_root / "thermal" / "candidates").glob("*/*_metadata.json")):
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        approval = metadata.get("processingApproval", {}) if isinstance(metadata, dict) else {}
        artifact_paths = [metadata.get("arrayPath"), metadata.get("validMaskPath")]
        artifacts_valid = all(
            isinstance(value, str)
            and (repo_root / value).resolve().is_file()
            and (repo_root / value).resolve().is_relative_to(candidate_root)
            for value in artifact_paths
        )
        if (
            not isinstance(metadata, dict)
            or metadata.get("cityId") != city_key
            or metadata.get("outputsPromoted") is not False
            or metadata.get("promotionStatus") != "candidate_not_promoted"
            or metadata.get("sceneId") != selected_scene_id
            or approval.get("sceneQaSha256") != processing_review.get("sceneQaSha256")
            or approval.get("plan") != str(thermal_plan_path.relative_to(repo_root))
            or approval.get("planSha256") != plan_sha256
            or not artifacts_valid
        ):
            continue
        candidates.append({
            "id": f"{city_key}-{metadata.get('sceneId')}",
            "label": "Thermal surface candidate",
            "status": "review_required",
            "detail": "A processed, QA-selected land-surface-temperature candidate is available for evidence review. It is explicitly non-promoted and is not a released city heat layer.",
            "path": str(metadata_path.relative_to(repo_root)),
            "artifacts": [str(value) for value in artifact_paths if isinstance(value, str)],
        })
    # Only a review-only release should surface candidate folders as an active
    # onboarding state. Historical/alternate candidate folders remain useful
    # provenance, but must not re-open onboarding after the canonical package
    # has been promoted.
    manifest_path = city_root / "metadata" / "map_layers.json"
    try:
        release_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        release_manifest = {}
    if isinstance(release_manifest, dict) and release_manifest.get("reviewOnly") is not True:
        return candidates
    thermal_metadata_path = city_root / "metadata" / "thermal_sources.json"
    try:
        thermal_metadata = json.loads(thermal_metadata_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        thermal_metadata = {}
    if isinstance(thermal_metadata, dict):
        for source_id, source in thermal_metadata.items():
            if not isinstance(source, dict) or source.get("outputsPromoted") is not False:
                continue
            source_file = source.get("file")
            candidates.append({
                "id": str(source_id),
                "label": "Observed-derived thermal candidate",
                "status": "review_required",
                "detail": "Automated provenance and coverage checks passed. This observed-derived surface is ready for scoped review, but it is not a complete citywide exposure estimate.",
                "path": source_file,
            })
    overlay_root = city_root / "overlays"
    for metadata_path in sorted(overlay_root.glob("*candidate/overlay_candidate_metadata.json")):
        try:
            payload = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(payload, dict) or payload.get("outputsPromoted") is not False:
            continue
        overlay_files = payload.get("overlayFiles") if isinstance(payload.get("overlayFiles"), dict) else {}
        candidates.append({
            "id": f"{city_key}-componentwise-candidates",
            "label": "Component-wise spectral and action candidates",
            "status": "review_required",
            "detail": "Geometry, required fields, alignment, and declared component scope passed automated checks. Local/domain review and sensitivity testing remain before any citywide promotion.",
            "path": str(metadata_path.relative_to(repo_root)),
            "artifacts": [str(value) for value in overlay_files.values() if isinstance(value, str)],
        })
    return candidates


def _validate_action_readiness_contract(repo_root: Path, city_key: str) -> tuple[bool, str]:
    """Validate the city-neutral explicit-or-derived planning-layer contract."""
    manifest_path = repo_root / "data" / "cities" / city_key / "metadata" / "map_layers.json"
    if not manifest_path.exists():
        return False, "No city map-layer manifest declares an action-readiness surface."
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        layers = manifest.get("layers", {}) if isinstance(manifest, dict) else {}
        if not isinstance(layers, dict):
            return False, "The city map-layer manifest has no valid layers object."
        explicit = layers.get("actionReadiness")
        if isinstance(explicit, str):
            payload = json.loads((repo_root / explicit).read_text(encoding="utf-8"))
            features = payload.get("features", []) if isinstance(payload, dict) else []
            valid = bool(features) and all(isinstance(feature.get("properties", {}).get("street_intervention_signal"), (int, float)) for feature in features)
            return (True, "Explicit action-readiness GeoJSON is registered and carries street intervention signals.") if valid else (False, "The registered action-readiness layer is missing features or street intervention signals.")
        graph_rel, cooling_rel = layers.get("graphCoolingAccess"), layers.get("coolingAccess")
        if not isinstance(cooling_rel, str):
            return False, "Declare an explicit action-readiness layer or a cooling-access source with temperature and access fields."
        graph = json.loads((repo_root / graph_rel).read_text(encoding="utf-8")) if isinstance(graph_rel, str) and (repo_root / graph_rel).exists() else {}
        cooling = json.loads((repo_root / cooling_rel).read_text(encoding="utf-8"))
        graph_features = graph.get("features", []) if isinstance(graph, dict) else []
        cooling_features = cooling.get("features", []) if isinstance(cooling, dict) else []
        aligned_valid = bool(graph_features) and len(graph_features) == len(cooling_features)
        aligned_valid = aligned_valid and all(isinstance(feature.get("properties", {}).get("temperatureC"), (int, float)) for feature in graph_features)
        aligned_valid = aligned_valid and all(isinstance(feature.get("properties", {}).get("coolingAccessScore", feature.get("properties", {}).get("cooling_access_score")), (int, float)) for feature in cooling_features)
        cooling_surface_valid = bool(cooling_features) and all(
            isinstance(feature.get("properties", {}).get("temperatureC"), (int, float))
            and isinstance(feature.get("properties", {}).get("coolingAccessScore", feature.get("properties", {}).get("cooling_access_score")), (int, float))
            for feature in cooling_features
        )
        return (True, "Action readiness is declared as a deterministic derivation from aligned graph-cell temperature and cooling-access layers.") if aligned_valid else (True, "Action readiness is derived from the registered cooling surface because it carries the required temperature and access fields.") if cooling_surface_valid else (False, "Action-readiness sources must be non-empty GeoJSON layers with required numeric temperature and cooling-access fields.")
    except (OSError, ValueError, TypeError, AttributeError):
        return False, "The city map-layer manifest or action-readiness source is not valid JSON."


def validate_city_onboarding(repo_root: Path, city_id: str | None, runtime_city: dict[str, object] | None = None) -> dict[str, object]:
    """Return a deterministic readiness report for one configured city.

    ``ready`` means the full registered study workflow is available.
    ``upload_first`` is the safe supported state for a catalog city with no
    local evidence yet. ``blocked`` means a registered package violates the
    evidence contract and must not be treated as scientifically ready.
    """
    key = normalize_city_key(city_id)
    profile = get_city_profile(key)
    experience = resolve_city_experience(key)
    checks: list[OnboardingCheck] = []
    errors: list[str] = []
    warnings: list[str] = []
    next_steps: list[str] = []

    profile_valid = bool(profile.key and profile.name and profile.default_crs)
    checks.append(OnboardingCheck("city-profile", "ready" if profile_valid else "blocked", f"Canonical profile loaded for {profile.name} ({profile.key})."))
    if not profile_valid:
        errors.append("City profile must define a canonical id, display name, and CRS.")

    bounds = profile.expected_bounds
    bounds_valid = bounds is None or (len(bounds) == 4 and bounds[0] < bounds[2] and bounds[1] < bounds[3])
    checks.append(OnboardingCheck("geographic-envelope", "ready" if bounds_valid else "blocked", "Expected geographic envelope is valid." if bounds_valid else "Expected geographic envelope is invalid."))
    if not bounds_valid:
        errors.append("City expected bounds must be [min longitude, min latitude, max longitude, max latitude].")

    jurisdiction = jurisdiction_contract(repo_root, key, runtime_city)
    if jurisdiction is not None:
        checks.append(OnboardingCheck(
            "jurisdiction-scope",
            str(jurisdiction["status"]),
            str(jurisdiction["detail"]),
        ))
        errors.extend(str(item) for item in jurisdiction.get("errors", []))
        next_steps.extend(str(item) for item in jurisdiction.get("nextSteps", []))

    boundary_spec = next((spec for spec in artifact_specs_for_city(key) if "boundary" in f"{spec.id} {spec.name} {spec.relative_path}".lower()), None)
    runtime_boundary = runtime_city or {}
    runtime_boundary_path = runtime_boundary.get("boundaryPath")
    runtime_boundary_ready = bool(runtime_boundary.get("boundaryAvailable") and isinstance(runtime_boundary_path, str) and runtime_boundary_path)
    # Boundary candidates are the catalog-level source of truth for every city,
    # including upload-first cities. Do not require an artifact-catalog entry
    # before recognizing a validated/registered boundary; doing so made an
    # upload-first city appear empty even when its canonical boundary existed.
    catalog_boundary_path = resolve_boundary_path(key, repo_root=repo_root)
    selected_scope = jurisdiction.get("selected") if isinstance(jurisdiction, dict) else None
    if catalog_boundary_path is not None and isinstance(selected_scope, dict):
        promotion = validate_boundary_promotion(repo_root, key)
        promotion_path = repo_root / "data" / "cities" / key / "metadata" / "boundary_promotion.json"
        try:
            promotion_payload = json.loads(promotion_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            promotion_payload = {}
        registered_scope = (
            promotion_payload.get("jurisdiction")
            if isinstance(promotion_payload, dict) else None
        )
        if (
            promotion.get("promotionEligible") is not True
            or not isinstance(registered_scope, dict)
            or registered_scope.get("id") != selected_scope.get("id")
            or registered_scope.get("type") != selected_scope.get("type")
        ):
            catalog_boundary_path = None
    bundled_boundary_ready = bool(boundary_spec and artifact_path(repo_root, boundary_spec.id))
    boundary_ready = bundled_boundary_ready or catalog_boundary_path is not None or runtime_boundary_ready
    if bundled_boundary_ready and boundary_spec:
        boundary_detail = f"Boundary artifact is available at {boundary_spec.relative_path}."
    elif catalog_boundary_path is not None:
        boundary_detail = f"Boundary artifact is available at {catalog_boundary_path.relative_to(repo_root)}."
    elif runtime_boundary_ready:
        boundary_detail = "Boundary uploaded through the onboarding workspace and recorded for this city."
    else:
        boundary_detail = "No city-specific boundary artifact is registered."
    checks.append(OnboardingCheck("boundary", "ready" if boundary_ready else "missing", boundary_detail))
    if not boundary_ready:
        next_steps.append("Provide and validate the city boundary GeoJSON.")

    boundary_promotion = validate_boundary_promotion(repo_root, key)
    promotion_status = str(boundary_promotion.get("status"))
    promotion_eligible = boundary_promotion.get("promotionEligible") is True
    checks.append(OnboardingCheck(
        "boundary-promotion",
        "ready" if promotion_eligible else
        "review_required" if promotion_status in {"review_required", "approved"} else
        "waiting" if promotion_status == "blocked" else
        "missing",
        "Boundary provenance, jurisdiction, geometry, hashes, and reviews make the candidate promotion-eligible."
        if promotion_eligible
        else "Boundary promotion remains fail-closed until provenance, jurisdiction, geometry, hashes, and reviews pass.",
    ))
    if not boundary_promotion.get("contractValid", False):
        errors.extend(str(item) for item in boundary_promotion.get("errors", []))
    elif not promotion_eligible and promotion_status != "not_started":
        next_steps.extend(str(item) for item in boundary_promotion.get("nextSteps", []))

    packages = bundled_package_specs(key)
    if not packages:
        checks.append(OnboardingCheck("evidence-package", "missing", "No registered evidence package exists; the city remains safely upload-first."))
        warnings.append("No local evidence package is registered for this city.")
        next_steps.extend([
            "Generate the documented spectral boundary, bottleneck, and cooling-access artifacts.",
            "Register a package only after provenance and schema checks pass.",
        ])
    else:
        package_results = [validate_bundled_package(repo_root, package_id) for package_id in packages]
        package_errors = [str(error) for result in package_results for error in result.get("errors", [])]
        warnings.extend(str(warning) for result in package_results for warning in result.get("warnings", []))
        errors.extend(package_errors)
        checks.append(OnboardingCheck("evidence-package", "ready" if not package_errors else "blocked", f"Validated {len(package_results)} registered evidence package(s)." if not package_errors else "One or more registered evidence packages failed validation."))

    bundle = experience.spectral_bundle
    spectral_ready = False
    if bundle is None:
        checks.append(OnboardingCheck("spectral-triad", "missing", "No spectral bundle is registered for this city."))
    else:
        spectral_ids = (bundle.boundary_artifact_id, bundle.bottleneck_artifact_id, bundle.cooling_artifact_id)
        spectral_ready = all(artifact_path(repo_root, artifact_id) is not None for artifact_id in spectral_ids)
        checks.append(OnboardingCheck("spectral-triad", "ready" if spectral_ready else "partial", "Boundary, bottleneck, and cooling-access artifacts are all available." if spectral_ready else "Spectral bundle is registered but one or more artifacts are unavailable."))
        if not spectral_ready and packages:
            errors.append("Registered spectral bundle is incomplete on disk.")

    action_readiness_ready, action_readiness_detail = _validate_action_readiness_contract(repo_root, key)
    manifest_path = repo_root / "data" / "cities" / key / "metadata" / "map_layers.json"
    try:
        manifest_payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        manifest_payload = {}
    # Review-only layers are visible and testable, but are not promoted
    # capabilities. This keeps the map useful without allowing a candidate
    # artifact to silently become a citywide production conclusion.
    if isinstance(manifest_payload, dict) and manifest_payload.get("reviewOnly") is True:
        action_readiness_ready = False
        action_readiness_detail = "Action-readiness candidate is available for scoped review but is not promoted to a release capability."
    action_readiness_review_only = isinstance(manifest_payload, dict) and manifest_payload.get("reviewOnly") is True
    checks.append(OnboardingCheck(
        "action-readiness",
        "ready" if action_readiness_ready else "review_required" if action_readiness_review_only else "blocked" if packages else "missing",
        action_readiness_detail,
    ))
    if packages and not action_readiness_ready and not action_readiness_review_only:
        errors.append("Registered city package does not declare a valid action-readiness surface.")

    thermal_promotion = validate_thermal_promotion(repo_root, key)
    canonical_thermal_metadata = repo_root / "data" / "cities" / key / "metadata" / "thermal_sources.json"
    thermal_ready = bool(
        (experience.thermal_metadata_artifact_id and artifact_path(repo_root, experience.thermal_metadata_artifact_id))
        or (boundary_ready and thermal_promotion.get("promotionEligible") is True and canonical_thermal_metadata.is_file())
    )
    checks.append(OnboardingCheck("thermal-metadata", "ready" if thermal_ready else "missing", "Thermal metadata artifact is available." if thermal_ready else "No city-specific thermal metadata artifact is available."))
    if packages and not thermal_ready:
        warnings.append("No registered thermal metadata artifact is available for this city package.")

    thermal_plan = validate_thermal_acquisition_plan(repo_root, key)
    thermal_plan_status = str(thermal_plan.get("status"))
    thermal_acquisition_eligible = thermal_plan.get("acquisitionEligible") is True
    checks.append(OnboardingCheck(
        "thermal-acquisition-plan",
        "ready" if thermal_acquisition_eligible else
        "prepared" if thermal_plan_status == "blocked_by_boundary" else
        "review_required" if thermal_plan_status in {"inventory_ready", "processing_approved"} else
        "missing",
        "Thermal discovery is prepared but waits for a promotion-eligible boundary."
        if thermal_plan_status == "blocked_by_boundary"
        else "Thermal acquisition planning is validated."
        if thermal_plan.get("contractValid")
        else "Thermal acquisition planning violates the shared contract.",
    ))
    if not thermal_plan.get("contractValid", False):
        errors.extend(str(item) for item in thermal_plan.get("errors", []))

    ecostress_selection_path = (
        repo_root / "data" / "cities" / key / "metadata" /
        "ecostress_acquisition_selection.json"
    )
    ecostress_selection_valid = False
    if ecostress_selection_path.is_file():
        ecostress_selection = validate_ecostress_selection(
            repo_root, key, ecostress_selection_path,
        )
        ecostress_selection_valid = ecostress_selection.get("contractValid") is True
        checks.append(OnboardingCheck(
            "independent-sensor-selection",
            "prepared" if ecostress_selection_valid else "blocked",
            "Independent-sensor overpasses are checksum-bound to the registered inventory and separated by observation time."
            if ecostress_selection_valid
            else "Independent-sensor selection violates the shared execution contract.",
        ))
        if not ecostress_selection_valid:
            errors.extend(str(item) for item in ecostress_selection.get("errors", []))
    else:
        checks.append(OnboardingCheck(
            "independent-sensor-selection",
            "missing",
            "No independent-sensor acquisition selection has been prepared.",
        ))

    independent_comparison = validate_independent_sensor_comparison(repo_root, key)
    independent_comparison_valid = independent_comparison.get("valid") is True
    independent_review_eligible = independent_comparison.get("reviewEligible") is True
    checks.append(OnboardingCheck(
        "independent-sensor-comparison",
        "review_required" if independent_review_eligible else
        "blocked" if not independent_comparison_valid else
        "missing",
        "Checksum-bound independent-sensor comparison is data-sufficient and awaits accountable review."
        if independent_review_eligible
        else "Independent-sensor comparison violates the shared contract."
        if not independent_comparison_valid
        else "No independent-sensor comparison has been generated.",
    ))
    if not independent_comparison_valid:
        errors.extend(str(item) for item in independent_comparison.get("errors", []))

    independent_review = validate_independent_sensor_review(repo_root, key)
    independent_review_valid = independent_review.get("valid") is True
    independent_review_complete = independent_review.get("reviewComplete") is True
    independent_review_status = str(independent_review.get("status"))
    checks.append(OnboardingCheck(
        "independent-sensor-review",
        "ready" if independent_review_complete else
        "review_required" if independent_review_status == "review_required" and independent_review_valid else
        "blocked" if not independent_review_valid or independent_review_status == "rejected" else
        "missing",
        "Every accountable independent-sensor review gate is approved; this does not itself promote a layer."
        if independent_review_complete
        else "Technical sensor/QA, local climate interpretation, and release-scope decisions remain pending."
        if independent_review_status == "review_required" and independent_review_valid
        else "Independent-sensor review is invalid or rejected."
        if not independent_review_valid or independent_review_status == "rejected"
        else "No accountable independent-sensor review dossier has been prepared.",
    ))
    if not independent_review_valid:
        errors.extend(str(item) for item in independent_review.get("errors", []))

    review_packet = validate_review_packet(repo_root, key)
    review_packet_valid = review_packet.get("valid") is True
    checks.append(OnboardingCheck(
        "independent-sensor-review-packet",
        "ready" if review_packet_valid else "missing" if "No such file" in " ".join(review_packet.get("errors", [])) else "blocked",
        "A checksum-current, non-decisional reviewer packet is available."
        if review_packet_valid
        else "No checksum-current independent-sensor reviewer packet is available.",
    ))

    scoped_preflight_path = repo_root / "data" / "cities" / key / "metadata" / "scoped_spectral_preflight.json"
    if scoped_preflight_path.is_file():
        scoped_preflight = validate_scoped_spectral_preflight(repo_root, key, scoped_preflight_path)
        scoped_preflight_valid = scoped_preflight.get("valid") is True
        scoped_preflight_status = str(scoped_preflight.get("status"))
        checks.append(OnboardingCheck(
            "scoped-spectral-preflight",
            "prepared" if scoped_preflight_valid and scoped_preflight_status == "blocked_preconditions" else
            "ready" if scoped_preflight_valid and scoped_preflight_status == "ready_for_scoped_release_review" else
            "blocked",
            "Candidate overlays and geometry persistence pass machine checks; accountable review blockers remain explicit."
            if scoped_preflight_valid and scoped_preflight_status == "blocked_preconditions"
            else "Scoped spectral preflight is ready for a separate release review."
            if scoped_preflight_valid
            else "Scoped spectral preflight has drifted or violates the shared contract.",
        ))
        if not scoped_preflight_valid:
            errors.extend(str(item) for item in scoped_preflight.get("errors", []))
        elif scoped_preflight_status == "blocked_preconditions":
            stale_steps = {
                "Generate the documented spectral boundary, bottleneck, and cooling-access artifacts.",
                "Register a package only after provenance and schema checks pass.",
            }
            next_steps = [step for step in next_steps if step not in stale_steps]
            next_steps.extend(
                str(item.get("detail"))
                for item in scoped_preflight.get("blockers", [])
                if isinstance(item, dict) and item.get("detail")
            )
    else:
        scoped_preflight_valid = False
        scoped_preflight_status = "not_started"
        checks.append(OnboardingCheck(
            "scoped-spectral-preflight", "missing",
            "No scoped spectral handoff preflight has been prepared.",
        ))

    status = "blocked" if errors else "ready" if packages and spectral_ready and thermal_ready else "upload_first"
    candidate_evidence = _candidate_evidence(repo_root, key)
    # Release invariant: catalog promotion, canonical manifest state, and
    # evidence discovery must agree. A future city cannot become "bundled"
    # merely by changing one flag or leaving an old candidate folder behind.
    manifest_review_only = isinstance(manifest_payload, dict) and manifest_payload.get("reviewOnly") is True
    if profile.bundled:
        if status != "ready":
            errors.append("Catalog marks this city as bundled, but its onboarding package is not ready.")
        if manifest_review_only:
            errors.append("Catalog marks this city as bundled, but the canonical map manifest is review-only.")
        if candidate_evidence:
            errors.append("Catalog marks this city as bundled, but active candidate evidence remains unpromoted.")
    elif status == "ready" and not manifest_review_only:
        errors.append("A ready package must be catalog-promoted or explicitly marked review-only in its canonical manifest.")
    if errors:
        status = "blocked"
    promotion_exception = (
        manifest_payload.get("contract", {}).get("promotionException")
        if isinstance(manifest_payload, dict) and isinstance(manifest_payload.get("contract"), dict)
        else None
    )
    if status == "ready" and not candidate_evidence and isinstance(promotion_exception, dict):
        readiness_label = (
            "Ready with modeled-cell exception"
            if promotion_exception.get("type") == "modeled_gap_cells"
            else "Ready with documented limitations"
        )
    else:
        readiness_label = "Validated for scoped review" if status == "ready" and candidate_evidence else "Ready for full study" if status == "ready" else "Thermal evidence available" if status == "upload_first" and thermal_ready and not spectral_ready else "Candidate evidence under review" if status == "upload_first" and candidate_evidence else "Upload-first city" if status == "upload_first" else "Blocked by contract errors"
    release_stage = "bundled" if status == "ready" and profile.bundled else "validated_review" if status == "ready" and manifest_review_only else "blocked" if status == "blocked" else "thermal_only" if thermal_ready and not spectral_ready else "upload_first"
    activation_sla = build_city_activation_sla(
        profile_ready=profile_valid,
        jurisdiction_ready=not isinstance(jurisdiction, dict) or jurisdiction.get("status") == "ready",
        boundary_ready=boundary_ready,
        thermal_ready=thermal_ready,
        full_study_ready=status == "ready",
    )
    return {
        "cityId": profile.key,
        "cityName": profile.name,
        "status": status,
        "ready": status == "ready",
        "bundled": bool(packages),
        "contractVersion": 1,
        "releaseStage": release_stage,
        "readinessLabel": readiness_label,
        "evidenceScope": "coverage_constrained_review" if status == "ready" and candidate_evidence else "candidate_review" if candidate_evidence else "full_study" if status == "ready" else "thermal_only" if thermal_ready and not spectral_ready else "upload_first",
        "activationSla": activation_sla,
        "capabilities": {"catalog": profile_valid, "boundary": boundary_ready, "spectral": spectral_ready, "actionReadiness": action_readiness_ready, "thermal": thermal_ready},
        "onboardingGates": {
            "boundaryPromotion": promotion_eligible,
            "boundaryPromotionStatus": promotion_status,
            "thermalAcquisition": thermal_acquisition_eligible,
            "thermalAcquisitionStatus": thermal_plan_status,
            "independentSensorSelection": ecostress_selection_valid,
            "independentSensorComparison": independent_review_eligible,
            "independentSensorReview": independent_review_complete,
            "independentSensorReviewStatus": independent_review_status,
            "independentSensorReviewPacket": review_packet_valid,
            "scopedSpectralPreflight": scoped_preflight_valid,
            "scopedSpectralPreflightStatus": scoped_preflight_status,
        },
        "candidateEvidence": candidate_evidence,
        "checks": [check.to_dict() for check in checks],
        "errors": errors,
        "warnings": warnings,
        "nextSteps": next_steps,
    }
