#!/usr/bin/env python3
"""Report connected components in a QA-masked thermal array.

This is a diagnostic gate, not a spectral fallback. It makes coverage gaps
explicit before a city package is allowed to construct a graph.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np


def _label(mask: np.ndarray, connectivity: int) -> tuple[np.ndarray, int]:
    structure = np.ones((3, 3), dtype=int) if connectivity == 8 else np.array(
        [[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=int
    )
    try:
        from scipy import ndimage

        return ndimage.label(mask, structure=structure)
    except Exception:
        labels = np.zeros(mask.shape, dtype=np.int32)
        count = 0
        neighbors = [(dr, dc) for dr in (-1, 0, 1) for dc in (-1, 0, 1)
                     if (dr or dc) and (connectivity == 8 or abs(dr) + abs(dc) == 1)]
        for row, col in zip(*np.where(mask)):
            if labels[row, col]:
                continue
            count += 1
            labels[row, col] = count
            stack = [(int(row), int(col))]
            while stack:
                r, c = stack.pop()
                for dr, dc in neighbors:
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < mask.shape[0] and 0 <= cc < mask.shape[1] and mask[rr, cc] and not labels[rr, cc]:
                        labels[rr, cc] = count
                        stack.append((rr, cc))
        return labels, count


def analyze_components(array_path: Path, *, connectivity: int = 8) -> dict[str, object]:
    values = np.load(array_path, mmap_mode="r")
    mask = np.isfinite(values)
    labels, count = _label(mask, connectivity)
    total = int(mask.sum())
    components = []
    for label_id in range(1, count + 1):
        rows, cols = np.where(labels == label_id)
        size = int(rows.size)
        components.append({
            "label": label_id,
            "pixelCount": size,
            "fractionOfValidPixels": size / total if total else 0.0,
            "rowBounds": [int(rows.min()), int(rows.max())],
            "columnBounds": [int(cols.min()), int(cols.max())],
        })
    components.sort(key=lambda item: (-item["pixelCount"], item["label"]))
    return {
        "status": "diagnostic",
        "arrayPath": str(array_path),
        "shape": [int(v) for v in values.shape],
        "connectivity": connectivity,
        "validPixelCount": total,
        "componentCount": count,
        "largestComponentFractionOfValidPixels": components[0]["fractionOfValidPixels"] if components else 0.0,
        "components": components,
        "spectralOutputsPromoted": False,
        "interpretation": "Component structure describes QA-valid coverage only; it does not justify bridging gaps or computing cross-component spectral metrics.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--array", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--connectivity", choices=(4, 8), type=int, default=8)
    args = parser.parse_args()
    report = analyze_components(args.array, connectivity=args.connectivity)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
