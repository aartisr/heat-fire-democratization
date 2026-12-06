from pathlib import Path


ROOT = Path(__file__).parents[1]


def test_thermal_source_theme_handles_registered_family_ids():
    source = (ROOT / "web/src/components/city-heat-map.tsx").read_text(encoding="utf-8")
    assert 'normalizedSourceId.startsWith("landsat-")' in source
    assert 'normalizedSourceId.startsWith("ecostress-")' in source
