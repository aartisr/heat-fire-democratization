import os
import requests
from pathlib import Path

url = os.environ.get("BOSTON_BOUNDARY_URL")
if not url:
    raise SystemExit("Set BOSTON_BOUNDARY_URL to a current official Boston boundary URL before running this legacy downloader.")
out_path = Path("data/boston_boundary_precise.geojson")

resp = requests.get(url)
resp.raise_for_status()
out_path.parent.mkdir(exist_ok=True)
out_path.write_bytes(resp.content)
print(f"Downloaded to {out_path}")
