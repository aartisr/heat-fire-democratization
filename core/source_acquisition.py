"""Immutable, city-scoped capture contract for externally acquired sources."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import mimetypes
from pathlib import Path
import re
from urllib.parse import urlparse

from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key


SOURCE_ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")
ARCHIVE_TIMESTAMP_PATTERN = re.compile(r"^[0-9]{14}$")
ARCHIVE_DIGEST_PATTERN = re.compile(r"^[A-Z2-7]{16,64}$")
MAX_SOURCE_BYTES = 50 * 1024 * 1024


def _sha256(raw: bytes) -> str:
    return sha256(raw).hexdigest()


def _https(value: str) -> bool:
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc)


def validate_source_receipt(repo_root: Path, receipt_path: Path) -> dict[str, object]:
    """Validate a receipt and its immutable artifact without promoting either."""
    errors: list[str] = []
    try:
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {"valid": False, "errors": [f"Source receipt is unreadable: {exc}"]}
    if not isinstance(receipt, dict):
        return {"valid": False, "errors": ["Source receipt must be a JSON object."]}
    if receipt.get("schemaVersion") != 1:
        errors.append("schemaVersion must be 1.")
    raw_city_id = receipt.get("cityId")
    if not isinstance(raw_city_id, str) or not raw_city_id.strip():
        errors.append("cityId must be a non-empty string.")
    city_id = normalize_city_key(str(raw_city_id or ""))
    source_id = receipt.get("sourceId")
    if not isinstance(source_id, str) or not SOURCE_ID_PATTERN.fullmatch(source_id):
        errors.append("sourceId must be a lowercase kebab-case identifier.")
    for field in ("sourceRole", "publisher", "reuseTerms", "acquisitionMethod"):
        if not isinstance(receipt.get(field), str) or not str(receipt[field]).strip():
            errors.append(f"{field} must be a non-empty string.")
    for field in ("sourceUrl", "reuseEvidenceUrl"):
        value = receipt.get(field)
        if not isinstance(value, str) or not _https(value):
            errors.append(f"{field} must be an HTTPS URL.")
    archive_replay_url = receipt.get("archiveReplayUrl")
    if archive_replay_url is not None and (
        not isinstance(archive_replay_url, str) or not _https(archive_replay_url)
    ):
        errors.append("archiveReplayUrl must be an HTTPS URL when provided.")
    archive_timestamp = receipt.get("archiveTimestamp")
    if archive_timestamp is not None and (
        not isinstance(archive_timestamp, str)
        or not ARCHIVE_TIMESTAMP_PATTERN.fullmatch(archive_timestamp)
    ):
        errors.append("archiveTimestamp must be a 14-digit archive timestamp when provided.")
    archive_digest = receipt.get("archiveCdxDigest")
    if archive_digest is not None and (
        not isinstance(archive_digest, str)
        or not ARCHIVE_DIGEST_PATTERN.fullmatch(archive_digest)
    ):
        errors.append("archiveCdxDigest must be an uppercase base32 digest when provided.")
    archive_fields = (archive_replay_url, archive_timestamp, archive_digest)
    if any(value is not None for value in archive_fields) and not all(
        value is not None for value in archive_fields
    ):
        errors.append(
            "archiveReplayUrl, archiveTimestamp, and archiveCdxDigest must be supplied together."
        )
    try:
        date.fromisoformat(str(receipt.get("retrievedAt")))
    except ValueError:
        errors.append("retrievedAt must be an ISO date.")
    if receipt.get("immutable") is not True:
        errors.append("immutable must be true.")

    artifact_value = receipt.get("artifact")
    artifact = (repo_root / artifact_value).resolve() if isinstance(artifact_value, str) else None
    city_root = (repo_root / "data" / "cities" / city_id).resolve()
    receipt_root = (city_root / "metadata" / "source_receipts").resolve()
    resolved_receipt = receipt_path.resolve()
    if receipt_root not in resolved_receipt.parents:
        errors.append("Receipt must remain inside the city's metadata/source_receipts directory.")
    if isinstance(source_id, str) and resolved_receipt.name != f"{source_id}.json":
        errors.append("Receipt filename must match sourceId.")
    if artifact is None or not artifact.is_file() or city_root not in artifact.parents:
        errors.append("artifact must be an existing file inside the receipt city directory.")
    else:
        if isinstance(source_id, str) and artifact.stem != source_id:
            errors.append("Artifact filename stem must match sourceId.")
        raw = artifact.read_bytes()
        if receipt.get("bytes") != len(raw):
            errors.append("bytes does not match the immutable artifact size.")
        expected = receipt.get("sha256")
        if not isinstance(expected, str) or not SHA256_PATTERN.fullmatch(expected):
            errors.append("sha256 must be a lowercase SHA-256 digest.")
        elif _sha256(raw) != expected:
            errors.append("sha256 does not match the immutable artifact.")
    return {
        "valid": not errors,
        "cityId": city_id,
        "sourceId": source_id,
        "artifact": artifact_value,
        "errors": errors,
    }


def capture_source(
    repo_root: Path,
    city_id: str,
    input_path: Path,
    *,
    source_id: str,
    source_role: str,
    source_url: str,
    publisher: str,
    retrieved_at: str,
    reuse_terms: str,
    reuse_evidence_url: str,
    acquisition_method: str,
    expected_sha256: str | None = None,
    archive_replay_url: str | None = None,
    archive_timestamp: str | None = None,
    archive_cdx_digest: str | None = None,
) -> tuple[Path, Path, dict[str, object]]:
    """Copy exact source bytes once and create a checksum-bound receipt."""
    key = normalize_city_key(city_id)
    if not SOURCE_ID_PATTERN.fullmatch(source_id):
        raise ValueError("source_id must be a lowercase kebab-case identifier.")
    if not input_path.is_file():
        raise FileNotFoundError(input_path)
    raw = input_path.read_bytes()
    if not raw or len(raw) > MAX_SOURCE_BYTES:
        raise ValueError(f"Source must contain 1 to {MAX_SOURCE_BYTES:,} bytes.")
    digest = _sha256(raw)
    if expected_sha256 is not None and expected_sha256 != digest:
        raise ValueError(f"Expected SHA-256 {expected_sha256}, received {digest}.")
    try:
        date.fromisoformat(retrieved_at)
    except ValueError as exc:
        raise ValueError("retrieved_at must be an ISO date.") from exc
    for label, value in {
        "source_url": source_url, "reuse_evidence_url": reuse_evidence_url,
    }.items():
        if not _https(value):
            raise ValueError(f"{label} must be an HTTPS URL.")
    for label, value in {
        "source_role": source_role, "publisher": publisher,
        "reuse_terms": reuse_terms, "acquisition_method": acquisition_method,
    }.items():
        if not value.strip():
            raise ValueError(f"{label} must be non-empty.")
    archive_fields = (archive_replay_url, archive_timestamp, archive_cdx_digest)
    if any(value is not None for value in archive_fields) and not all(
        value is not None for value in archive_fields
    ):
        raise ValueError(
            "archive_replay_url, archive_timestamp, and archive_cdx_digest must be supplied together."
        )
    if archive_replay_url is not None:
        if not _https(archive_replay_url):
            raise ValueError("archive_replay_url must be an HTTPS URL.")
        if not ARCHIVE_TIMESTAMP_PATTERN.fullmatch(str(archive_timestamp)):
            raise ValueError("archive_timestamp must be a 14-digit archive timestamp.")
        if not ARCHIVE_DIGEST_PATTERN.fullmatch(str(archive_cdx_digest)):
            raise ValueError("archive_cdx_digest must be an uppercase base32 digest.")

    suffix = input_path.suffix.lower()
    if not suffix or not re.fullmatch(r"\.[a-z0-9]{1,10}", suffix):
        raise ValueError("Source file must have a simple, lowercase-compatible extension.")
    artifact_relative = f"data/cities/{key}/sources/{source_id}{suffix}"
    receipt_relative = f"data/cities/{key}/metadata/source_receipts/{source_id}.json"
    artifact = repo_root / artifact_relative
    receipt_path = repo_root / receipt_relative
    existing = [path.relative_to(repo_root).as_posix() for path in (artifact, receipt_path) if path.exists()]
    if existing:
        raise FileExistsError(f"Refusing to overwrite immutable source capture: {existing}")
    receipt: dict[str, object] = {
        "schemaVersion": 1,
        "cityId": key,
        "sourceId": source_id,
        "sourceRole": source_role,
        "sourceUrl": source_url,
        "publisher": publisher,
        "retrievedAt": retrieved_at,
        "reuseTerms": reuse_terms,
        "reuseEvidenceUrl": reuse_evidence_url,
        "acquisitionMethod": acquisition_method,
        "artifact": artifact_relative,
        "mediaType": mimetypes.guess_type(artifact.name)[0] or "application/octet-stream",
        "bytes": len(raw),
        "sha256": digest,
        "immutable": True,
        "promotionStatus": "quarantined",
    }
    if archive_replay_url is not None:
        receipt.update({
            "archiveReplayUrl": archive_replay_url,
            "archiveTimestamp": archive_timestamp,
            "archiveCdxDigest": archive_cdx_digest,
        })
    artifact.parent.mkdir(parents=True, exist_ok=True)
    receipt_path.parent.mkdir(parents=True, exist_ok=True)
    with artifact.open("xb") as stream:
        stream.write(raw)
    try:
        with receipt_path.open("xb") as stream:
            stream.write(canonical_json_bytes(receipt))
    except Exception:
        artifact.unlink(missing_ok=True)
        raise
    result = validate_source_receipt(repo_root, receipt_path)
    if result["valid"] is not True:
        receipt_path.unlink(missing_ok=True)
        artifact.unlink(missing_ok=True)
        raise ValueError(f"Captured source receipt failed validation: {result['errors']}")
    return artifact, receipt_path, receipt


def load_valid_source_receipt(repo_root: Path, receipt_path: Path) -> dict[str, object]:
    result = validate_source_receipt(repo_root, receipt_path)
    if result["valid"] is not True:
        raise ValueError(f"Source receipt is invalid: {result['errors']}")
    payload = json.loads(receipt_path.read_text(encoding="utf-8"))
    assert isinstance(payload, dict)
    return payload
