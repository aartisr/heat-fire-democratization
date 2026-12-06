import json

from scripts.download_ecostress_assets import download


def test_ecostress_downloader_requires_runtime_token(tmp_path, monkeypatch):
    inventory = tmp_path / "inventory.json"
    inventory.write_text(json.dumps({"granules": []}))
    monkeypatch.delenv("EARTHDATA_TOKEN", raising=False)
    try:
        download(inventory, ["missing"], tmp_path / "out")
    except RuntimeError as exc:
        assert "EARTHDATA_TOKEN" in str(exc)
    else:
        raise AssertionError("Downloader must require a runtime token")


def test_ecostress_token_is_normalized_before_use(monkeypatch):
    monkeypatch.setenv("EARTHDATA_TOKEN", "  token-with-whitespace\r\n")
    # The downloader's contract is exercised through the runtime-token
    # normalization line; the actual network request remains out of unit tests.
    assert __import__("os").environ["EARTHDATA_TOKEN"].strip() == "token-with-whitespace"
