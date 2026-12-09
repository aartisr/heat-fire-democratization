"""Test that city_map_payload does not corrupt cached data via mutations.

Regression test for the Boston rendering issue where @lru_cache on
_bundled_map caused cache corruption when city_map_payload directly
mutated the returned dictionary.
"""

import pytest
from core.city_maps import _city_map_artifact_version, city_map_payload


def test_city_map_cache_version_tracks_registered_metadata_and_assets() -> None:
    """A promoted source must invalidate a warm city map without a restart."""
    version = _city_map_artifact_version("bengaluru")
    paths = {path for path, _mtime_ns, _size in version}

    assert any(path.endswith("/metadata/thermal_sources.json") for path in paths)
    assert any(path.endswith("_lst_celsius.npy") for path in paths)
    required_inputs = [
        (mtime_ns, size)
        for path, mtime_ns, size in version
        if path.endswith("/metadata/thermal_sources.json") or path.endswith("_lst_celsius.npy")
    ]
    assert required_inputs
    assert all(mtime_ns > 0 and size > 0 for mtime_ns, size in required_inputs)


def test_city_map_payload_does_not_corrupt_cache_on_repeated_calls() -> None:
    """Multiple calls to city_map_payload for the same city should return consistent data.
    
    Previously, city_map_payload directly mutated the cached payload from _bundled_map,
    which caused subsequent calls to return corrupted data with duplicated/modified
    thermalSources.
    """
    # Request Boston's map twice
    payload1 = city_map_payload("boston")
    payload2 = city_map_payload("boston")
    
    # Extract the thermal sources from both payloads
    sources1 = payload1.get("thermalSources", [])
    sources2 = payload2.get("thermalSources", [])
    
    # Both should have the same number of sources
    assert len(sources1) == len(sources2), (
        f"Thermal sources count mismatch: first call returned {len(sources1)}, "
        f"second call returned {len(sources2)}. This indicates cache corruption."
    )
    
    # The sources should be equal (not necessarily identical objects)
    assert sources1 == sources2, (
        "Thermal sources differ between calls. This indicates cache corruption "
        "where the cached payload was mutated."
    )
    
    # Verify that the mutated payloads are independent
    # Modifying one should not affect the other
    if payload1.get("thermalSources"):
        payload1["thermalSources"][0]["testMarker"] = "modified"
        assert "testMarker" not in payload2["thermalSources"][0], (
            "Modifying payload1 affected payload2, indicating they share "
            "the same cached dictionary reference."
        )


def test_city_map_payload_independent_between_different_cities() -> None:
    """Payloads for different cities should be independent and not interfere."""
    boston1 = city_map_payload("boston")
    chicago = city_map_payload("chicago")
    boston2 = city_map_payload("boston")
    
    # Boston's data should remain consistent before and after Chicago's request
    assert boston1["cityId"] == boston2["cityId"]
    assert len(boston1.get("thermalSources", [])) == len(boston2.get("thermalSources", []))
    
    # Chicago should have different data
    assert chicago["cityId"] != boston1["cityId"]


def test_city_map_payload_returns_mutable_independent_copies() -> None:
    """Each call to city_map_payload should return an independent mutable copy."""
    payload1 = city_map_payload("boston")
    payload2 = city_map_payload("boston")
    
    # Payloads should be equal in content
    assert payload1 == payload2
    
    # But mutations to one should not affect the other
    # (they should not be the same object reference)
    if payload1.get("thermalSources"):
        original_count = len(payload1["thermalSources"])
        payload1["thermalSources"].append({"id": "test-marker"})
        
        # payload2's thermal sources should be unaffected
        assert len(payload2.get("thermalSources", [])) == original_count, (
            "Modifying payload1's thermalSources affected payload2's copy, "
            "indicating shared reference."
        )
