from pathlib import Path

from scripts.check_ecostress_access import check_access
from scripts.validate_city_package_draft import validate_package_draft


ROOT = Path(__file__).parents[1]


def test_new_york_package_draft_is_safe_and_unregistered():
    report = validate_package_draft(ROOT, "new-york-city")
    assert report["valid"] is True
    assert report["status"] == "not_registered"


def test_ecostress_preflight_requires_a_runtime_session_login(monkeypatch):
    monkeypatch.delenv("EARTHDATA_TOKEN", raising=False)
    monkeypatch.delenv("EARTHDATA_USERNAME", raising=False)
    monkeypatch.delenv("EARTHDATA_PASSWORD", raising=False)
    report = check_access(ROOT, "new-york-city")
    assert report["granuleMetadataAvailable"] is True
    assert report["readyToDownload"] is False
    assert report["status"] == "blocked_pending_earthdata_login"
