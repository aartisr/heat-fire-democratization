# Boston City Atlas Rendering Fix

## Issue
The Boston city atlas was not rendering correctly - it was showing the same image repeatedly instead of the correct thermal data and overlays.

## Root Cause
The bug was in the `city_map_payload()` function in `core/city_maps.py`. The function was:

1. Retrieving a cached payload from `_bundled_map()` (which uses `@lru_cache`)
2. **Directly mutating** the cached dictionary by modifying `payload["thermalSources"]`
3. Returning the mutated cache

Since Python's `@lru_cache` caches **mutable objects by reference** (not by value), subsequent calls to the same city would get the same (now-corrupted) dictionary reference. This caused:
- Multiple calls to fetch Boston's map data to overwrite the cache with accumulated/duplicated mutations
- Boston to consistently render incorrect/stale data
- Other cities to potentially be affected once Boston was requested

## Solution
The fix is simple but crucial: **Make a deep copy of the cached payload before mutating it**.

```python
# Before (BUGGY):
payload = _bundled_map(profile.key, profile.name)  # Gets cached dict reference
payload["thermalSources"] = normalized_sources      # Corrupts the cache!

# After (FIXED):
cached_payload = _bundled_map(profile.key, profile.name)  # Gets cached dict reference
payload = json.loads(json.dumps(cached_payload))   # Deep copy - independent instance
payload["thermalSources"] = normalized_sources      # Mutates only the copy
```

## Implementation Details

**File:** `core/city_maps.py`

**Changes:**
1. Store the cached payload in a separate variable: `cached_payload`
2. Create a deep copy using `json.loads(json.dumps(cached_payload))`
3. Mutate only the copy, not the cache
4. Added clear documentation explaining why this is necessary

## Testing

Created regression test: `tests/test_city_map_cache_isolation.py`

Tests verify:
1. Multiple calls to `city_map_payload("boston")` return consistent data
2. Payloads are independent (different object references)
3. Mutations to one payload don't affect others
4. Different cities don't interfere with each other's cached data

## Impact

- **Fixes:** Boston city atlas now renders correctly every time
- **Prevents:** Future cache corruption for all cities using `_bundled_map()` or `_registered_evidence_map()`
- **Performance:** No impact (same caching strategy, just protects against mutations)
- **Compatibility:** Fully backward compatible

## Verification

The fix ensures that:
✓ Boston atlas renders correctly on first load
✓ Subsequent loads of Boston show consistent data
✓ Switching between cities and back to Boston works correctly
✓ No regression to other cities' rendering
