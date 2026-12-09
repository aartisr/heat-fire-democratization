#!/usr/bin/env python3
"""Capture exact external source bytes once with a validated receipt."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.source_acquisition import capture_source


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--input", required=True)
    parser.add_argument("--source-id", required=True)
    parser.add_argument("--source-role", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--publisher", required=True)
    parser.add_argument("--retrieved-at", required=True)
    parser.add_argument("--reuse-terms", required=True)
    parser.add_argument("--reuse-evidence-url", required=True)
    parser.add_argument("--acquisition-method", required=True)
    parser.add_argument("--expected-sha256")
    parser.add_argument("--archive-replay-url")
    parser.add_argument("--archive-timestamp")
    parser.add_argument("--archive-cdx-digest")
    args = parser.parse_args()
    artifact, receipt, payload = capture_source(
        Path(__file__).resolve().parents[1], args.city_id, Path(args.input).resolve(),
        source_id=args.source_id, source_role=args.source_role,
        source_url=args.source_url, publisher=args.publisher,
        retrieved_at=args.retrieved_at, reuse_terms=args.reuse_terms,
        reuse_evidence_url=args.reuse_evidence_url,
        acquisition_method=args.acquisition_method,
        expected_sha256=args.expected_sha256,
        archive_replay_url=args.archive_replay_url,
        archive_timestamp=args.archive_timestamp,
        archive_cdx_digest=args.archive_cdx_digest,
    )
    print(json.dumps({
        "artifact": str(artifact), "receipt": str(receipt), "sha256": payload["sha256"],
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
