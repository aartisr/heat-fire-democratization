"""Reviewer-facing, checksum-bound packet for independent thermal evidence."""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path
from typing import Any

from .cities import normalize_city_key
from .independent_sensor_review import REVIEW_GATES, validate_independent_sensor_review


GATE_GUIDANCE = {
    "technical_sensor_and_qa": (
        "Confirm product identity, QA masks, boundary coverage, spatial alignment, "
        "and that reported disagreement remains visible."
    ),
    "local_climate_interpretation": (
        "Assess acquisition time, radiation and weather context, seasonality, sensor "
        "response, and locally meaningful omissions."
    ),
    "release_scope_and_limitations": (
        "Approve or reject the exact public claims, scope, labels, and limitations; "
        "do not infer automatic fusion, correction, or promotion."
    ),
}


def _sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _paths(root: Path, key: str) -> tuple[Path, Path, Path]:
    metadata = root / "data" / "cities" / key / "metadata"
    return (
        metadata / "independent_sensor_review.json",
        metadata / "independent_sensor_review_packet.json",
        metadata / "independent_sensor_review_packet.md",
    )


def _markdown(packet: dict[str, Any]) -> str:
    lines = [
        f"# {packet['cityId']} independent-sensor review packet",
        "",
        "> Review aid only. This packet cannot approve, fuse, correct, or promote evidence.",
        "",
        "## Evidence snapshot",
        "",
        f"- Dossier status: `{packet['dossierStatus']}`",
        f"- Comparison report: `{packet['comparisonReport']}`",
        f"- Boundary: `{packet['boundary']}`",
        f"- Weather context: `{packet['weatherContextReceipt']}`",
        "",
        "## Automated findings to inspect",
        "",
    ]
    for finding in packet["automatedFindings"]:
        lines.extend([
            f"### {finding['independentCapturedAt']}",
            "",
            f"- Nearest reference: `{finding['nearestReferenceCapturedAt']}`",
            f"- Local-solar separation: **{finding['localSolarTimeSeparationHours']} hours**",
            f"- Boundary coverage: **{finding['boundaryCoverageFraction']:.2%}**",
            f"- Spatial correlation: **{finding['spatialCorrelation']:.4f}**",
            f"- Relative-hotspot Jaccard: **{finding['hotspotJaccard']:.4f}**",
            f"- Raw mean offset: **{finding['rawMeanOffsetC']:.2f} °C** (not a correction)",
            f"- Disagreement investigation required: **{str(finding['requiresDisagreementInvestigation']).lower()}**",
            f"- Automated note: {finding['automatedInterpretation']}",
            "",
        ])
    lines.extend(["## Required accountable decisions", ""])
    for gate in packet["reviewGates"]:
        lines.extend([
            f"### `{gate['id']}` — {gate['decision']}",
            "",
            GATE_GUIDANCE[gate["id"]],
            "",
            "Record a final decision only with a named reviewer, ISO date, and evidence reference.",
            "",
        ])
    lines.extend(["## Mandatory limitations", ""])
    lines.extend(f"- {item}" for item in packet["limitations"])
    lines.extend([
        "",
        "## Integrity",
        "",
        f"- Source dossier SHA-256: `{packet['reviewDossierSha256']}`",
        "- Regenerate this packet whenever the dossier or linked evidence changes.",
        "",
    ])
    return "\n".join(lines)


def build_review_packet(repo_root: Path, city_id: str) -> dict[str, Any]:
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    dossier_path, _, _ = _paths(root, key)
    validation = validate_independent_sensor_review(root, key)
    if validation.get("valid") is not True:
        raise ValueError(f"Independent-sensor review dossier is invalid: {validation.get('errors', [])}")
    dossier = json.loads(dossier_path.read_text(encoding="utf-8"))
    packet = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "review_packet_ready",
        "truthStatus": "review_aid_not_released_evidence",
        "reviewDossier": str(dossier_path.relative_to(root)),
        "reviewDossierSha256": _sha(dossier_path),
        "dossierStatus": dossier["status"],
        "comparisonReport": dossier["comparisonReport"],
        "boundary": dossier["boundary"],
        "weatherContextReceipt": dossier["weatherContextReceipt"],
        "automatedFindings": dossier["automatedFindings"],
        "reviewGates": [
            {**gate, "guidance": GATE_GUIDANCE[gate["id"]]}
            for gate in dossier["reviewGates"]
        ],
        "limitations": dossier["limitations"],
        "outputsPromoted": False,
        "nextStep": "Assign accountable reviewers and record each final decision against the checksum-current dossier.",
    }
    return packet


def write_review_packet(repo_root: Path, city_id: str) -> dict[str, Any]:
    root = repo_root.resolve()
    packet = build_review_packet(root, city_id)
    _, json_path, markdown_path = _paths(root, packet["cityId"])
    markdown = _markdown(packet)
    packet["markdown"] = str(markdown_path.relative_to(root))
    packet["markdownSha256"] = sha256(markdown.encode("utf-8")).hexdigest()
    json_path.write_text(json.dumps(packet, indent=2) + "\n", encoding="utf-8")
    markdown_path.write_text(markdown, encoding="utf-8")
    return packet


def validate_review_packet(repo_root: Path, city_id: str) -> dict[str, Any]:
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    _, json_path, markdown_path = _paths(root, key)
    errors: list[str] = []
    try:
        actual = json.loads(json_path.read_text(encoding="utf-8"))
        expected = build_review_packet(root, key)
        markdown = _markdown(expected)
        expected["markdown"] = str(markdown_path.relative_to(root))
        expected["markdownSha256"] = sha256(markdown.encode("utf-8")).hexdigest()
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
        return {"cityId": key, "valid": False, "errors": [str(exc)]}
    if actual != expected:
        errors.append("Review packet JSON does not match the checksum-current dossier.")
    if not markdown_path.is_file() or _sha(markdown_path) != expected["markdownSha256"]:
        errors.append("Review packet Markdown is missing or has drifted.")
    if [gate.get("id") for gate in actual.get("reviewGates", [])] != list(REVIEW_GATES):
        errors.append("Review packet gate order has drifted.")
    return {"cityId": key, "valid": not errors, "status": actual.get("status"), "errors": errors}
