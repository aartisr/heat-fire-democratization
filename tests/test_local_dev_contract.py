"""Keep the one-command standalone web development setup API-capable."""

import json
from pathlib import Path

from core.city_release_contract import validate_city_release_state


def test_web_dev_starts_api_capable_runner_and_vite_proxies_api():
    root = Path(__file__).parents[1]
    package = json.loads((root / "web/package.json").read_text())
    vite = (root / "web/vite.config.ts").read_text()
    runner = (root / "scripts/dev-python.mjs").read_text()

    assert package["scripts"]["dev"] == "node ../scripts/dev-python.mjs"
    assert '"/api"' in vite
    assert 'VITE_API_PROXY_TARGET || "http://127.0.0.1:8000"' in vite
    assert '"--port", String(apiPort)' in runner
    assert '"--host", "0.0.0.0"' in runner
    assert "prepare-pwa.mjs" in runner


def test_app_shell_exposes_hierarchical_current_location_not_only_a_highlight():
    root = Path(__file__).parents[1]
    router = (root / "web/src/router.tsx").read_text()
    styles = (root / "web/src/styles.css").read_text()

    assert 'aria-label="Breadcrumb"' in router
    assert '<nav className="app-main-breadcrumbs"' in router
    assert "<ol>" in router
    assert 'aria-current={index === currentView.trail.length - 1 ? "page" : undefined}' in router
    assert 'trail: ["Cities", formatRouteSegment(cityId), "City Atlas"]' in router
    assert ".app-main-breadcrumbs" in styles


def test_heat_sink_map_explains_boundary_cells_and_selection_marker():
    root = Path(__file__).parents[1]
    component = (root / "web/src/components/HeatSinkAnalysis.tsx").read_text()
    assert "large outline is the study boundary" in component
    assert "Each clearly outlined colored square is one modeled spectral cell" in component
    assert "white circle marks the selected top-ranked cell" in component


def test_heat_sink_frontend_derives_positions_from_cell_geometry():
    component = (Path(__file__).parents[1] / "web/src/components/HeatSinkAnalysis.tsx").read_text()
    assert "function geometryCentroid" in component
    assert "const centroid = geometryCentroid(feature.geometry)" in component


def test_observed_heat_lens_initializes_derived_layers_from_visibility_state():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert 'id: "heat-fill"' in component
    assert 'layout: { visibility: effectiveShowHeat ? "visible" : "none" }' in component
    assert 'layout: { visibility: effectiveShowCooling ? "visible" : "none" }' in component
    assert 'setShowHeat(false)' in component
    assert 'setShowThermalSurface(true)' in component
    assert "data.thermalSources.length === 0" in component
    assert "Observed heat candidate" in component
    assert "verified components, not a promoted citywide thermal field" in component


def test_cheeger_layer_is_explicitly_stacked_above_dense_cooling_grid():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    stack = component.split("for (const layerId of [", 1)[1].split("]);", 1)[0]
    assert '"cooling-line"' in stack
    assert '"heat-fill"' in stack
    assert '"heat-line"' in stack
    assert stack.index('"heat-fill"') > stack.index('"cooling-line"')
    assert "Cheeger boundary seam" in component


def test_city_onboarding_visibility_uses_shared_bundled_readiness_resolver():
    cities = (Path(__file__).parents[1] / "web/src/routes/cities.tsx").read_text()
    detail = (Path(__file__).parents[1] / "web/src/routes/city-detail.tsx").read_text()
    card = cities.split("visibleCities.map((city) => {", 1)[1].split("return (", 1)[0]
    assert "const isReady = isCityBundled(city);" in card
    assert "!isReady ?" in cities
    assert "!cityIsBundled ? (" in detail


def test_client_icon_rendering_does_not_assign_untrusted_html_directly():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert "appendScenarioIcon" in component
    assert "icon.innerHTML" not in component
    assert "dangerouslySetInnerHTML" not in component


def test_server_has_production_write_auth_and_constant_time_token_comparison():
    server = (Path(__file__).parents[1] / "server.ts").read_text()
    assert 'app.use("/api"' in server
    assert "timingSafeEqual" in server
    assert "UHD_ACCESS_TOKENS" in server
    assert 'res.status(503).json({ detail: "State-changing API access is disabled' in server


def test_python_city_responses_expose_canonical_bundled_readiness():
    api = (Path(__file__).parents[1] / "api/main.py").read_text()
    assert "bundled: bool = False" in api
    assert 'canonical["bundled"] = is_bundled_city(city_id)' in api
    assert "Runtime onboarding metadata is enrichment only" in api


def test_python_city_catalog_fails_loudly_instead_of_returning_empty_success():
    api = (Path(__file__).parents[1] / "api/main.py").read_text()
    assert 'if not result:' in api
    assert 'status_code=503, detail="City catalog unavailable"' in api


def test_city_catalog_is_the_only_browser_readiness_authority():
    root = Path(__file__).parents[1]
    readiness = (root / "web/src/lib/city-readiness.ts").read_text()
    assert "experience.bundled" not in readiness
    assert "buildBundledCityIds(cities: CityProfile[])" in readiness
    assert "return city?.bundled === true" in readiness


def test_city_uploads_restrict_extensions_to_non_executable_data_formats():
    source = (Path(__file__).parents[1] / "server/cityData.ts").read_text()
    assert "allowedExtensions" in source
    assert 'artifactBundle: new Set([".json"])' in source
    assert 'bottleneckOverlay: new Set([".json", ".geojson"])' in source
    assert ".html" not in source.split("const allowedExtensions", 1)[1].split("};", 1)[0]


def test_vercel_keeps_large_city_overlays_out_of_the_lambda_bundle():
    root = Path(__file__).parents[1]
    vercel = (root / "vercel.json").read_text()
    assert "data/cities/**/boundary/*.geojson" in vercel
    assert "data/cities/**/metadata/*.json" in vercel
    assert 'data/cities/**/{boundary,context,guides,metadata,overlays,thermal}/**/*' not in vercel
    assert '"public", "city-data"' in (root / "web/scripts/prepare-pwa.mjs").read_text()


def test_vercel_includes_canonical_city_catalog_explicitly():
    root = Path(__file__).parents[1]
    vercel = __import__("json").loads((root / "vercel.json").read_text())
    include_files = vercel["functions"]["api/main.py"]["includeFiles"]
    assert isinstance(include_files, str)
    assert "data/city_catalog.json" in include_files
    headers = vercel["headers"]
    assert any("city-catalog\\.json" in item["source"] for item in headers)


def test_vercel_enables_large_function_support_and_keeps_python_runtime_lean():
    root = Path(__file__).parents[1]
    vercel = __import__("json").loads((root / "vercel.json").read_text())
    assert vercel["env"]["VERCEL_SUPPORT_LARGE_FUNCTIONS"] == "1"
    requirements = (root / "requirements.txt").read_text()
    assert "uvicorn[standard]" not in requirements
    assert "setuptools" not in requirements


def test_city_directory_has_generated_catalog_fallback_and_truthful_api_states():
    root = Path(__file__).parents[1]
    api = (root / "web/src/lib/api.ts").read_text()
    page = (root / "web/src/routes/cities.tsx").read_text()
    pwa = (root / "web/scripts/prepare-pwa.mjs").read_text()
    assert 'fetch("/city-catalog.json"' in api
    assert 'join(dataRoot, "city_catalog.json")' in pwa
    assert "citiesQuery.isPending" in page
    assert "citiesQuery.isError" in page
    assert "City catalog unavailable." in page
    assert "citiesQuery.refetch()" in page


def test_catalog_cities_use_the_release_contract_without_faking_capabilities():
    root = Path(__file__).parents[1]
    catalog = __import__("json").loads((root / "data/city_catalog.json").read_text())
    for city in catalog["cities"]:
        if city["id"] == "custom":
            continue
        release = validate_city_release_state(root, city["id"])
        assert release["valid"] is True, release["errors"]
        manifest_path = root / f"data/cities/{city['id']}/metadata/map_layers.json"
        if not manifest_path.exists():
            assert release["mode"] in {"identity_only", "boundary_only"}
            continue
        manifest = __import__("json").loads(manifest_path.read_text())
        assert manifest["cityId"] == city["id"]
        assert manifest["schemaVersion"] == 1
        if release["mode"] in {"full_study", "scoped_review"}:
            assert set(("cheeger", "coolingAccess")).issubset(manifest["layers"])
        elif release["mode"] == "thermal_only":
            assert manifest["layers"] == {}
            assert manifest.get("reviewOnly") is False
            assert release["capabilities"] == {
                "boundary": True,
                "thermal": True,
                "spectral": False,
                "actionReadiness": False,
            }
        for relative_path in [manifest["boundary"], *manifest["layers"].values()]:
            if not isinstance(relative_path, str) or not relative_path.startswith(f"data/cities/{city['id']}/"):
                continue
            assert (root / relative_path).is_file(), f"Missing registered layer for {city['id']}: {relative_path}"


def test_map_tooltips_expose_observed_temperature_for_all_temperature_bearing_layers():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert "function observedTemperatureMarkup" in component
    assert "properties.temperatureC ?? properties.temp_c ?? properties.lst" in component
    assert "Satellite land-surface temperature" in component
    assert "Not near-surface air temperature or personal exposure" in component
    assert 'thermal-corridor-fill-${handler.source.id}' in component


def test_map_explains_observed_and_derived_grid_units_by_lens():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    styles = (Path(__file__).parents[1] / "web/src/styles.css").read_text()
    assert "Observed heat grid" in component
    assert "Priority analysis grid" in component
    assert "aggregated graph cell" in component
    assert "Different grid sizes are expected" in component
    assert ".map-unit-guide" in styles


def test_observed_heat_lens_hides_thresholded_corridors():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    evidence_block = component.split('if (lens === "evidence")', 1)[1].split('return;', 1)[0]
    assert "setShowThermalSurface(true)" in evidence_block
    assert "setShowThermalCorridors(false)" in evidence_block
    assert "Observed surface heat only" in component
    assert "derived threshold" in component


def test_action_readiness_uses_stable_priority_geography_before_fine_access_cells():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert "const actionReadinessData = renderActionReadinessGeojson" in component
    assert "Action readiness is its own registered planning surface" in component
    assert "data.overlayAssets?.actionReadinessUrl" in component


def test_action_view_is_exclusive_and_has_distinct_amber_encoding():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    action_block = component.split("// Action view is intentionally exclusive", 1)[1].split("};", 1)[0]
    assert "setShowHeat(false)" in action_block
    assert "setShowCooling(false)" in action_block
    assert '80, "#ea580c"' in component
    assert 'line-color": "rgba(124, 45, 18, 0.98)"' in component


def test_city_switch_resets_city_scoped_map_layers_and_source_selection():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    city_reset = component.split("// Layer visibility is city-scoped.", 1)[1].split("}, [data.cityId]);", 1)[0]
    assert "deriveCityMapDefaultExperience(data)" in city_reset
    assert "setMapLens(nextExperience.lens)" in city_reset
    assert "setShowActionReadiness(nextExperience.showActionReadiness)" in city_reset
    assert "setShowThermalSurface(nextExperience.showThermalSurface)" in city_reset
    assert 'setSelectedThermalSourceId(data.thermalSources[0]?.id ?? "none")' in city_reset


def test_city_atlas_remounts_map_document_per_city():
    shell = (Path(__file__).parents[1] / "web/src/components/city-atlas-shell.tsx").read_text()
    assert '<CityHeatMap key={data.cityId}' in shell


def test_non_custom_map_lenses_enforce_exclusive_layer_invariants():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    invariant = component.split("// Keep the displayed lens and layer state as one invariant.", 1)[1].split("}, [mapLens]);", 1)[0]
    assert 'if (mapLens === "priority")' in invariant
    assert 'else if (mapLens === "evidence")' in invariant
    assert 'else if (mapLens === "action")' in invariant
    assert "setShowActionReadiness(false)" in invariant
    assert "setShowThermalSurface(true)" in invariant
    assert "setShowHeat(false)" in invariant


def test_maplibre_visibility_is_derived_from_lens_not_raw_toggle_state():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert "const effectiveShowActionReadiness = mapLens === \"action\"" in component
    assert 'updateLayerVisibility("action-readiness-fill", effectiveShowActionReadiness);' in component
    assert 'updateLayerVisibility("heat-fill", effectiveShowHeat);' in component
    assert 'updateLayerVisibility("cooling-fill", effectiveShowCooling);' in component
    assert "renderActionReadinessGeojson" in component.split("effectiveShowThermalSurface,", 1)[1].split("showBoundary", 1)[0]


def test_action_readiness_map_field_is_declared_in_api_response_contract():
    api = (Path(__file__).parents[1] / "api/main.py").read_text()
    assert "actionReadinessGeojson: dict[str, object] | None = None" in api


def test_map_never_presents_polygon_centroids_as_intervention_sites():
    component = (Path(__file__).parents[1] / "web/src/components/city-heat-map.tsx").read_text()
    assert "const scenarioMapMarkers = useMemo<ScenarioMapMarker[]>(() => [], []);" in component
    assert 'updateLayerVisibility("scenario-interventions-circle", false);' in component
    assert "Ranked planning actions are shown in the analysis panel; the map contains no verified intervention sites." in component
    assert "Markers show recommended action types" not in component
    assert 'setActiveControlTab("actions")' in component
    assert "Select a ranked heat or cooling-access polygon to generate a ranked planning list." in component
    assert "Ranked recommendation for this evidence area" in component
    assert "Required before site recommendation" in component


def test_node_dev_map_payload_registers_action_readiness_independently():
    server_maps = (Path(__file__).parents[1] / "server/cityMaps.ts").read_text()
    assert "const actionReadinessRel" in server_maps
    assert "actionReadinessGeojson: actionReadinessFc" in server_maps


def test_city_map_manifest_is_the_shared_layer_path_contract():
    root = Path(__file__).parents[1]
    json = __import__("json")
    for city in ("boston", "new-york-city"):
        manifest = json.loads((root / f"data/cities/{city}/metadata/map_layers.json").read_text())
        assert manifest["schemaVersion"] == 1
        layers = manifest["layers"]
        assert "cheeger" in layers and "coolingAccess" in layers
        assert "actionReadiness" in layers or {"graphCoolingAccess", "coolingAccess"} <= set(layers)
    assert "map_layers.json" in (root / "server/cityMaps.ts").read_text()
    assert "map_layers.json" in (root / "core/city_maps.py").read_text()
    assert "deriveActionReadinessLayer" in (root / "server/cityMaps.ts").read_text()
    assert "_derive_action_readiness" in (root / "core/city_maps.py").read_text()

