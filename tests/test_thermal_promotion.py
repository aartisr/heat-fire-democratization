import json
from pathlib import Path

import core.thermal_promotion as promotion


ROOT = Path(__file__).parents[1]


def test_bengaluru_thermal_promotion_is_hash_bound_and_reuses_candidate_arrays():
    result = promotion.validate_thermal_promotion(ROOT, "bangalore")
    assert result["promotionEligible"] is True
    record = json.loads((ROOT / "data/cities/bengaluru/metadata/thermal_promotion.json").read_text())
    sources = json.loads((ROOT / record["thermalSources"]).read_text())
    source = next(iter(sources.values()))
    assert "/thermal/candidates/" in source["file"]
    assert source["outputsPromoted"] is True
    assert source["citywide"] is False


def test_thermal_promotion_fails_closed_on_manifest_drift(tmp_path, monkeypatch):
    paths = promotion._paths(ROOT, "bengaluru")
    copied = {}
    for name, source in paths.items():
        target = tmp_path / source.name
        target.write_bytes(source.read_bytes())
        copied[name] = target
    monkeypatch.setattr(promotion, "_paths", lambda _root, _key: copied)
    manifest = json.loads(copied["manifest"].read_text())
    manifest["reviewOnly"] = True
    copied["manifest"].write_text(json.dumps(manifest))
    result = promotion.validate_thermal_promotion(ROOT, "bengaluru")
    assert result["promotionEligible"] is False
    assert any("manifest" in error for error in result["errors"])
