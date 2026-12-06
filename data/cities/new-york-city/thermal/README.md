# NYC thermal stage

`landsat_summer_2024_scene_inventory.json` is a USGS LandsatLook STAC
candidate inventory for the declared NYC envelope and summer 2024 window. It
contains metadata only; no scene is promoted as an observed NYC heat surface
until the following are complete:

1. scene selection and full-scope coverage review;
2. download of the Level-2 surface-temperature asset;
3. fill/cloud/shadow/saturation QA masking;
4. scale-factor and unit conversion;
5. explicit CRS and footprint validation;
6. clipping to the approved NYC study geometry;
7. reproducible summary statistics and missing-coverage report.

The USGS product documentation defines the Level-2 surface-temperature scaling
and its known limitations. The inventory must not be treated as a temperature
map by itself.
