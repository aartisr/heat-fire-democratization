from pathlib import Path

from scripts.process_landsat_surface_temperature import QA_BITS_TO_MASK, ST_OFFSET_K, ST_SCALE, load_scene, load_scene_inventory, sign_planetary_computer_href
import scripts.check_landsat_scene_access as access


ROOT = Path(__file__).parents[1]


def test_landsat_processing_uses_explicit_scale_and_qa_contract():
    assert ST_SCALE == 0.00341802
    assert ST_OFFSET_K == 149.0
    assert QA_BITS_TO_MASK == 63
    scene = load_scene(ROOT / "data/cities/new-york-city/thermal/landsat_summer_2024_scene_inventory.json", "LC08_L2SP_013032_20240827_20240831_02_T1_ST")
    assert scene["properties"]["eo:cloud_cover"] < 5
    assert scene["assets"]["lwir11"]["roles"] == ["data", "temperature"]
    assert "qa_pixel" in scene["assets"]


def test_checksum_bound_city_inventory_resolves_registered_landsat_response():
    inventory = ROOT / "data/cities/bengaluru/thermal/scene_inventory.json"
    payload = load_scene_inventory(inventory)
    assert payload["type"] == "FeatureCollection"
    assert len(payload["features"]) == 11
    scene = load_scene(inventory, "LC08_L2SP_144051_20260401_20260407_02_T1_ST")
    assert scene["properties"]["eo:cloud_cover"] == 0.23


def test_landsat_access_contract_rejects_html_redirects(monkeypatch):
    class FakeHeaders:
        def get(self, key, default=""):
            return "text/html" if key == "Content-Type" else default

    class FakeResponse:
        status = 200
        headers = FakeHeaders()

        def geturl(self):
            return "https://ers.cr.usgs.gov/?redirect_url=asset"

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

    monkeypatch.setattr(access, "urlopen", lambda *_args, **_kwargs: FakeResponse())
    result = access.inspect_asset("https://example.test/asset.tif")
    assert result["status"] == 200
    assert result["readable"] is False
    assert result["finalUrl"].startswith("https://ers.cr.usgs.gov/")


def test_planetary_computer_signer_preserves_already_signed_urls(monkeypatch):
    signed = "https://example.blob.core.windows.net/a.tif?sig=existing"
    monkeypatch.setattr(access, "urlopen", lambda *_args, **_kwargs: (_ for _ in ()).throw(AssertionError("must not fetch token")))
    assert sign_planetary_computer_href(signed) == signed
