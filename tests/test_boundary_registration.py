import json
from pathlib import Path

import pytest

from core.boundary_registration import register_approved_boundary
from core.cities import resolve_boundary_path


def test_approved_boundary_registration_is_discoverable_and_removes_candidate_marker(approved_boundary_repo):
    repo = approved_boundary_repo

    result = register_approved_boundary(
        repo, "bangalore", registered_at="2026-12-08", registered_by="release-reviewer",
    )

    canonical = repo / result["canonicalArtifact"]
    assert canonical.is_file()
    assert "candidateOnly" not in canonical.read_text(encoding="utf-8")
    assert (repo / "data/cities/bengaluru/metadata/boundary_provenance.json").is_file()
    assert (repo / "data/cities/bengaluru/metadata/boundary_validation.json").is_file()
    assert resolve_boundary_path("bengaluru", repo_root=repo) == canonical.resolve()


def test_registration_refuses_overwrite(approved_boundary_repo):
    repo = approved_boundary_repo
    register_approved_boundary(
        repo, "bengaluru", registered_at="2026-12-08", registered_by="release-reviewer",
    )

    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        register_approved_boundary(
            repo, "bengaluru", registered_at="2026-12-08", registered_by="release-reviewer",
        )


def test_runtime_rejects_tampered_registered_boundary(approved_boundary_repo):
    repo = approved_boundary_repo
    result = register_approved_boundary(
        repo, "bengaluru", registered_at="2026-12-08", registered_by="release-reviewer",
    )
    canonical = repo / result["canonicalArtifact"]
    payload = json.loads(canonical.read_text(encoding="utf-8"))
    payload["features"][0]["properties"]["tampered"] = True
    canonical.write_text(json.dumps(payload), encoding="utf-8")

    assert resolve_boundary_path("bengaluru", repo_root=repo) is None


def test_runtime_rejects_promotion_record_drift_after_registration(approved_boundary_repo):
    repo = approved_boundary_repo
    register_approved_boundary(
        repo, "bengaluru", registered_at="2026-12-08", registered_by="reviewer",
    )
    promotion = repo / "data/cities/bengaluru/metadata/boundary_promotion.json"
    payload = json.loads(promotion.read_text(encoding="utf-8"))
    payload["reviews"][0]["evidence"] = "Changed after registration"
    promotion.write_text(json.dumps(payload), encoding="utf-8")

    assert resolve_boundary_path("bengaluru", repo_root=repo) is None


def test_blocked_city_cannot_be_registered(tmp_path):
    with pytest.raises(ValueError, match="not eligible"):
        register_approved_boundary(
            tmp_path, "bengaluru", registered_at="2026-12-08", registered_by="reviewer",
        )
