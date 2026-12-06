"""Replace Pandoc math nodes with embedded, Google Docs-friendly PNGs."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", "/tmp/urban-heat-matplotlib")
os.environ.setdefault("XDG_CACHE_HOME", "/tmp/urban-heat-cache")

from matplotlib import mathtext
from matplotlib.font_manager import FontProperties
from PIL import Image


def replace_math_with_images(ast: dict, image_dir: Path) -> int:
    image_dir.mkdir(parents=True, exist_ok=True)
    count = 0

    def visit(node):
        nonlocal count
        if isinstance(node, list):
            return [visit(item) for item in node]
        if not isinstance(node, dict):
            return node
        if node.get("t") == "Math":
            kind, latex = node["c"]
            display = kind["t"] == "DisplayMath"
            latex = " ".join(latex.splitlines()).strip()
            key = hashlib.sha256((str(display) + latex).encode()).hexdigest()[:16]
            path = image_dir / f"formula_{key}.png"
            font_size = 16 if display else 11
            dpi = 240
            if not path.exists():
                mathtext.math_to_image(
                    f"${latex}$", str(path), prop=FontProperties(size=font_size),
                    dpi=dpi, format="png", color="#142C3D",
                )
            with Image.open(path) as image:
                natural_width = image.width / dpi
            width = min(natural_width, 6.3 if display else 2.5)
            count += 1
            return {
                "t": "Image",
                "c": [
                    ["", [], [["width", f"{width:.3f}in"], ["title", latex]]],
                    [{"t": "Str", "c": f"Formula: {latex}"}],
                    [str(path), ""],
                ],
            }
        return {key: visit(value) for key, value in node.items()}

    updated = visit(ast)
    ast.clear()
    ast.update(updated)
    return count
