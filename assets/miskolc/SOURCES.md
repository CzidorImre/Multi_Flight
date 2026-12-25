# Where the Miskolc map comes from

| File | Made from | Terms |
| --- | --- | --- |
| `buildings.bin`, `lines.bin`, `world.json` | OpenStreetMap, © OpenStreetMap contributors | Open Database License (ODbL) 1.0, and these files are available under the same licence |
| `height.bin` | Copernicus DEM GLO-30, with trees and houses taken off and lakes from OpenStreetMap | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved |
| `macro.webp`, `macrolo.webp`, `cover.webp` | Sentinel-2 images of 23 May 2026, with a few clouds patched from 16 August 2026 | Contains modified Copernicus Sentinel data 2026 |

Only Miskolc Airport is a real airfield. The other six runways are invented and lie on real fields that are flat enough.
The scripts that built these files are in `tools/miskolc`. The first one, `step0_fetch.sh`, names the exact satellite scenes and map queries.

https://www.openstreetmap.org/copyright
