# ECOSTRESS thermal evidence

These tract-level aggregates are derived from downloaded NASA LP DAAC ECOSTRESS Collection 2 Version 2 tiled L2 LSTE files (`ECO_L2T_LSTE.002`). The raw files are intentionally kept outside `public/` and ignored by Git.

Processing:

- read 70 m `LST` and companion `LST_err`, `QC`, `cloud`, and `water` GeoTIFFs;
- convert LST from Kelvin using the official 0.02 scale factor;
- retain only finite land pixels with `cloud=0`, `water=0`, mandatory QC bits `00`, data-quality bits `00`, and LST error ≤ 2.5 K;
- assign pixel centers to official Census tract geometries;
- aggregate temperature and error across all downloaded observations per tract;
- leave tracts without valid pixels blank.

Source: [NASA LP DAAC ECOSTRESS Collection 2 User Guide](https://lpdaac.usgs.gov/documents/1574/ECOL2_User_Guide_V2.pdf) and DOI [10.5067/ECOSTRESS/ECO_L2T_LSTE.002](https://doi.org/10.5067/ECOSTRESS/ECO_L2T_LSTE.002).
