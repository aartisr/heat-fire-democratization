# Boston evidence package

Boston is stored using the same city-scoped package layout used for every
future city:

- `boundary/` — municipal boundary geometry;
- `overlays/` — Cheeger and cooling-access GeoJSON exports;
- `thermal/` — real Landsat-derived thermal output and source inventories. The older synthetic `.npy` fixtures remain only as unregistered compatibility files and must not be presented as observations;
- `metadata/` — thermal source metadata;
- `guides/` — city-specific study guides.

The application registries use these canonical paths. The original top-level
files remain temporarily as compatibility copies for older documents and
reproducibility scripts.
