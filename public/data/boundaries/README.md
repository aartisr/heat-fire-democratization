# City boundary assets

These GeoJSON files are authoritative incorporated-place boundaries from the
U.S. Census Bureau TIGERweb `Incorporated Places` layer (January 1, 2026
vintage). They are stored in WGS 84 longitude/latitude coordinates (EPSG:4326)
and retain the Census place identifiers in feature properties.

Source layer:

`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/28`

Query contract for each asset:

`returnGeometry=true&outSR=4326&f=geojson&outFields=GEOID,NAME,STATE,PLACE,BASENAME`

The assets represent legal Census incorporated places, not metropolitan areas
or informal urban footprints. New cities should add a same-contract GeoJSON
file named for the stable city id and register that id in the application.
