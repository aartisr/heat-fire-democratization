#!/usr/bin/env python3
"""Search and download ECOSTRESS Collection 2 tiled LST for the supported cities.

Authentication is handled interactively by earthaccess. No password or token is
written by this script. Raw data is intentionally downloaded outside public/.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import earthaccess


def boundary_bbox(path: Path) -> tuple[float, float, float, float]:
    """Derive the search extent from the authoritative city boundary."""
    payload = json.loads(path.read_text())
    coordinates = []

    def collect(value: object) -> None:
        if not isinstance(value, list):
            return
        if len(value) >= 2 and all(isinstance(item, (int, float)) for item in value[:2]):
            coordinates.append((float(value[0]), float(value[1])))
            return
        for child in value:
            collect(child)

    for feature in payload.get("features", []):
        collect(feature.get("geometry", {}).get("coordinates", []))
    if not coordinates:
        raise ValueError(f"Boundary has no coordinates: {path}")
    longitudes = [point[0] for point in coordinates]
    latitudes = [point[1] for point in coordinates]
    return min(longitudes), min(latitudes), max(longitudes), max(latitudes)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("data/raw/ecostress"),
        help="Directory for raw downloads (default: data/raw/ecostress)",
    )
    parser.add_argument(
        "--boundary-dir",
        type=Path,
        default=Path("public/data/boundaries"),
        help="Directory containing authoritative city GeoJSON (default: public/data/boundaries)",
    )
    parser.add_argument("--start", default="2025-06-01", help="UTC start date")
    parser.add_argument("--end", default="2025-10-31", help="UTC end date")
    parser.add_argument(
        "--city",
        default="all",
        help="City filename stem to search, or all discovered boundaries (default: all)",
    )
    parser.add_argument(
        "--max-results",
        type=int,
        default=25,
        help="Maximum granules per city search (default: 25)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Search and print granules without downloading them",
    )
    return parser.parse_args()


def granule_label(granule: object) -> str:
    # earthaccess exposes a readable representation even when the UMM fields
    # differ slightly between providers and collection revisions.
    return str(granule).splitlines()[0][:240]


def main() -> None:
    args = parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    print("Logging in to NASA Earthdata. Enter credentials only in the prompt.")
    earthaccess.login()

    boundary_files = sorted(args.boundary_dir.glob("*.geojson"))
    available_cities = {path.stem: path for path in boundary_files}
    city_names = sorted(available_cities) if args.city == "all" else [args.city]
    for city in city_names:
        boundary_path = available_cities.get(city)
        if boundary_path is None:
            raise SystemExit(
                f"No boundary found for '{city}' in {args.boundary_dir}. "
                "Add the authoritative GeoJSON first."
            )
        bbox = boundary_bbox(boundary_path)
        print(f"\nSearching {city}: bbox={bbox}, {args.start} to {args.end}")
        granules = earthaccess.search_data(
            short_name="ECO_L2T_LSTE",
            version="002",
            bounding_box=bbox,
            temporal=(f"{args.start}T00:00:00Z", f"{args.end}T23:59:59Z"),
            count=args.max_results,
        )
        print(f"Found {len(granules)} granule(s)")
        for granule in granules:
            print(f"  {granule_label(granule)}")

        if args.dry_run or not granules:
            continue

        city_dir = args.output / city
        city_dir.mkdir(parents=True, exist_ok=True)
        downloaded = earthaccess.download(
            granules,
            str(city_dir),
            access="https",
            threads=4,
        )
        print(f"Downloaded {len(downloaded)} file(s) to {city_dir}")


if __name__ == "__main__":
    main()
