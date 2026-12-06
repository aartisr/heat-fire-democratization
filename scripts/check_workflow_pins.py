"""Require immutable commit pins for third-party GitHub Actions."""

from __future__ import annotations

import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
USES_PATTERN = re.compile(r"^\s*-?\s*uses:\s*([^\s#]+)", re.MULTILINE)
COMMIT_PATTERN = re.compile(r"^[0-9a-f]{40}$")


def main() -> int:
    failures: list[str] = []
    checked = 0
    for path in sorted(WORKFLOWS.glob("*.y*ml")):
        text = path.read_text(encoding="utf-8")
        for reference in USES_PATTERN.findall(text):
            if reference.startswith("./"):
                continue
            checked += 1
            if reference.startswith("docker://"):
                if "@sha256:" not in reference:
                    failures.append(f"{path.relative_to(ROOT)}: container action is not digest-pinned: {reference}")
                continue
            if "@" not in reference:
                failures.append(f"{path.relative_to(ROOT)}: action has no ref: {reference}")
                continue
            revision = reference.rsplit("@", 1)[1]
            if not COMMIT_PATTERN.fullmatch(revision):
                failures.append(f"{path.relative_to(ROOT)}: action is not commit-pinned: {reference}")

    if failures:
        print("Workflow dependency policy failed:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print(f"Workflow dependency policy passed: {checked} external action reference(s) are immutable.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
