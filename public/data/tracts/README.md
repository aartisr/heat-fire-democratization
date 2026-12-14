# Citywide Census tract assets

These GeoJSON files contain Census tracts selected from the U.S. Census Bureau
TIGERweb `Census Tracts` layer (January 1, 2026 vintage). Each file was
spatially filtered against the corresponding incorporated-place boundary in
`../boundaries/` and is stored in WGS 84 longitude/latitude coordinates
(EPSG:4326).

Source layer:

`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/8`

Each asset is enriched with selected fields from the Census Bureau's 2024
Planning Database, based on 2018–2022 ACS 5-year estimates. The map's equity
screening layer uses those socioeconomic fields; it is not a substitute for
land-surface temperature, canopy, or clinical health measurements. Those remain
separate evidence layers with their own provenance and confidence.

Planning Database source:

`https://www2.census.gov/adrm/PDB/2024/pdb2024tr.csv`
