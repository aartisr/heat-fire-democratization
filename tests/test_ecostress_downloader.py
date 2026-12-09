import json
import pytest

from scripts.download_ecostress_assets import _earthdata_opener, download


def test_ecostress_downloader_requires_runtime_session_login(tmp_path, monkeypatch):
    inventory = tmp_path / "inventory.json"
    inventory.write_text(json.dumps({"granules": []}))
    monkeypatch.delenv("EARTHDATA_USERNAME", raising=False)
    monkeypatch.delenv("EARTHDATA_PASSWORD", raising=False)
    try:
        download(inventory, ["missing"], tmp_path / "out")
    except RuntimeError as exc:
        assert "EARTHDATA_USERNAME" in str(exc)
    else:
        raise AssertionError("Downloader must require a runtime token")


def test_ecostress_session_is_in_memory_and_requires_both_fields(monkeypatch):
    monkeypatch.setenv("EARTHDATA_USERNAME", "  earth-user  ")
    monkeypatch.setenv("EARTHDATA_PASSWORD", "secret")
    opener = _earthdata_opener()
    assert opener is not None
    monkeypatch.delenv("EARTHDATA_PASSWORD")
    with pytest.raises(RuntimeError, match="EARTHDATA_PASSWORD"):
        _earthdata_opener()
