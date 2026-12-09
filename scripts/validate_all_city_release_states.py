#!/usr/bin/env python3
import json
from pathlib import Path

from core.city_release_contract import validate_all_city_release_states


if __name__ == "__main__":
    result = validate_all_city_release_states(Path.cwd())
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["valid"] else 1)
