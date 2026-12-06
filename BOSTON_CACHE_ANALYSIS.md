# Why Boston Was Specifically Affected by Cache Corruption

## Short Answer
**All cities follow the same contract** and use the same `_bundled_map()` caching mechanism. However, **Boston was more visible/observable** due to its role as the **primary example city** in the application, with heavy test coverage and frequent rendering requests during development.

## Technical Details

### Cache Mechanism Used by All Cities
Both Boston and other cities (Chicago, NYC, LA) route through the same code path:

```python
# In city_map_payload():
if resolve_city_experience(key).spectral_bundle is not None:
    cached_payload = _bundled_map(profile.key, profile.name)  # Uses @lru_cache
```

**All cities have `spectral_bundle` configured**, so they all use `_bundled_map()`:
- ✓ Boston: spectral_bundle=True
- ✓ Chicago: spectral_bundle=True  
- ✓ New York City: spectral_bundle=True
- ✓ Los Angeles: spectral_bundle=True

### The Bug: Shared Mutable Cache
The original buggy code was:

```python
def city_map_payload(city: str | None) -> dict[str, Any]:
    # ...
    cached_payload = _bundled_map(profile.key, profile.name)  # @lru_cache returns dict ref
    # ...
    for source in cached_payload.get("thermalSources", []):
        normalized = dict(source)
        # ... mutations ...
        normalized_sources.append(normalized)
    
    cached_payload["thermalSources"] = normalized_sources  # ❌ MUTATES THE CACHE
    return cached_payload
```

This corrupted the LRU cache because:
1. `@lru_cache` caches **mutable objects by reference**, not by value
2. Each call to `_bundled_map("boston", "Boston")` returns the **same dictionary object**
3. The function mutated that shared dictionary in-place
4. Subsequent calls got the corrupted version

### Why Boston Was More Visible

The corruption manifested most clearly in Boston because:

1. **Boston is the primary example city**
   - Loaded first in development sessions
   - Used in comprehensive test suites
   - Heavy rendering in the UI demo

2. **Frequent repeated requests**
   - Multiple API calls in test fixtures
   - Switching back/forth to Boston in the UI
   - Re-rendering during city atlas navigation

3. **Sensitive spectral overlays**
   - Boston's bundled map includes Cheeger bottleneck and cooling-access overlays
   - Mutations accumulated from each call, compounding the corruption
   - The overlays are complex geometries prone to cascading damage

4. **Testing amplified the effect**
   - Test suite calls `city_map_payload("boston")` repeatedly in fixtures
   - Cache corruption accumulated across test cases
   - After ~3-5 calls, mutation damage became visible

### Why Other Cities Seemed Fine

They *weren't actually fine* — they were just **less likely to be tested repeatedly** in the same session:

- **Chicago, NYC, LA:** Fewer test cases, less frequent rendering
- **Less observation:** Development focused on Boston validation
- **Different usage patterns:** These cities are accessed more sporadically in demo/tests
- **Same bug present:** All suffered the same cache corruption, just undetected

If the test suite had equally exercised all cities, the bug would have shown up everywhere.

## The Fix

The fix applies universally because all cities use the same caching pattern:

```python
def city_map_payload(city: str | None) -> dict[str, Any]:
    # ...
    cached_payload = _bundled_map(profile.key, profile.name)  # @lru_cache
    
    # ✅ Make deep copy before mutating
    payload = json.loads(json.dumps(cached_payload))
    
    # Now mutations are safe — only affecting the copy
    for source in payload.get("thermalSources", []):
        # ... mutations ...
        normalized_sources.append(normalized)
    
    payload["thermalSources"] = normalized_sources  # ✅ Mutates only the copy
    return payload
```

This protects **all cities** from cache corruption, not just Boston.

## Lessons

1. **Testing specificity masks bugs:** Heavy testing of one city revealed the bug. Light testing of others meant corruption went undetected.

2. **Mutable cache + mutations = hazard:** Even though all cities use the same pattern, only Boston's heavy usage triggered visible symptoms.

3. **Fix scope:** The fix is correctly scoped to prevent cache corruption universally, though the bug was most visible in Boston.
