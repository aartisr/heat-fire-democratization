# Landsat thermal evidence

These files contain tract-level zonal means derived from authentic Landsat Collection 2 Level-2 surface-temperature band `ST_B10` scenes. Values are stored as `landsatSurfaceTempC` in degrees Celsius and are joined to the official Census tract geometries already in `public/data/tracts/`.

Processing method:

- select low-cloud scenes intersecting the complete city extent;
- access the public Microsoft Planetary Computer STAC catalog and signed cloud-optimized GeoTIFF assets;
- convert `ST_B10` using the scene metadata scale `0.00341802`, offset `149`, and Kelvin-to-Celsius conversion;
- average valid pixels whose centers fall inside each tract;
- mosaic adjacent path/row scenes where one scene does not cover the complete boundary;
- leave tracts with no valid QA-cleared pixel unpopulated rather than imputing a temperature;
- retain scene IDs, acquisition times, cloud cover, projection, and coverage in each city JSON sidecar.

Sources:

- Microsoft Planetary Computer Landsat Collection 2 Level-2 catalog: <https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2>
- USGS Landsat Collection 2 Level-2 Science Product Guide: <https://www.usgs.gov/media/files/landsat-8-9-collection-2-level-2-science-product-guide>
- USGS/NASA Landsat Collection 2 STAC DOI metadata is preserved in the upstream item records.

ECOSTRESS is intentionally not represented as downloaded evidence. The official LP DAAC access path requires NASA Earthdata authentication, so the application labels it as unavailable until credentials and a reproducible scene selection are supplied.
