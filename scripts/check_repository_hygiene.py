"""Reject generated files, likely secrets, and oversized blobs in Git."""

from __future__ import annotations

import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MAX_TRACKED_BYTES = 30 * 1024 * 1024
SECRET_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
}
SECRET_SUFFIXES = (".pem", ".p12", ".pfx", ".key")


def is_generated(path: str) -> bool:
    parts = path.split("/")
    name = Path(path).name
    return (
        any(part in {"venv", ".venv", "node_modules", "__pycache__", "dist", "build"} for part in parts)
        or any(part.endswith(".egg-info") for part in parts)
        or path.endswith((".pyc", ".pyo"))
        or name.startswith("~$")
    )


def is_likely_secret(path: str) -> bool:
    name = Path(path).name.lower()
    return name in SECRET_FILENAMES or name.endswith(SECRET_SUFFIXES)


def is_mislabeled_zip(path: str) -> bool:
    file_path = ROOT / path
    if not file_path.is_file() or file_path.suffix.lower() not in {".txt", ".md", ".csv", ".json"}:
        return False
    with file_path.open("rb") as stream:
        return stream.read(4) == b"PK\x03\x04"


def main() -> int:
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    tracked = [path for path in tracked if path]
    generated = [path for path in tracked if is_generated(path)]
    likely_secrets = [path for path in tracked if is_likely_secret(path)]
    mislabeled_archives = [path for path in tracked if is_mislabeled_zip(path)]
    oversized = [
        (path, (ROOT / path).stat().st_size)
        for path in tracked
        if (ROOT / path).is_file() and (ROOT / path).stat().st_size > MAX_TRACKED_BYTES
    ]
    failed = False
    if generated:
        print(f"Generated files tracked in Git ({len(generated)}):")
        for path in generated[:20]:
            print(f"  {path}")
        failed = True
    if likely_secrets:
        print(f"Likely secret files tracked in Git ({len(likely_secrets)}):")
        for path in likely_secrets[:20]:
            print(f"  {path}")
        failed = True
    if mislabeled_archives:
        print(f"ZIP archives carrying text/data extensions ({len(mislabeled_archives)}):")
        for path in mislabeled_archives[:20]:
            print(f"  {path}")
        failed = True
    if oversized:
        print(f"Tracked files over {MAX_TRACKED_BYTES // (1024 * 1024)} MiB ({len(oversized)}):")
        for path, size in oversized[:20]:
            print(f"  {path} ({size / (1024 * 1024):.1f} MiB)")
        failed = True
    if failed:
        return 1
    print(
        "Repository hygiene check passed: generated outputs, likely secrets, "
        "and oversized current-tree blobs are absent."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
