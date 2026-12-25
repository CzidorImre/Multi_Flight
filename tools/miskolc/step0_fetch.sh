#!/bin/bash
# Step 0: downloads the raw material for the Miskolc map, about 300 MB, into $MISKOLC_RAW. Files that are already there are kept.
set -e; here="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "${MISKOLC_RAW:?set MISKOLC_RAW to an empty folder}"; cd "$MISKOLC_RAW"
B="47.900,20.452,48.284,21.022"        # south, west, north, east
UTM="460020 5306120 500980 5347080"    # the same square in UTM zone 34N
# ---- OpenStreetMap, one polite request at a time
q() { [ -s "$1.json" ] && return; for s in https://overpass-api.de/api/interpreter https://overpass.kumi.systems/api/interpreter https://overpass-api.de/api/interpreter; do
  curl -sS --compressed -m 900 -A 'multi-flight map builder (github.com/CzidorImre/Multi_Flight)' --data-urlencode "data=[out:json][timeout:800][maxsize:1073741824];$2" "$s" -o "$1.part" && head -c 200 "$1.part" | grep -q '"version"' && tail -c 300 "$1.part" | grep -q '}' && { mv "$1.part" "$1.json"; echo "$1 $(stat -c %s "$1.json")"; return; }; echo "$1: trying again in 20 s"; sleep 20; done; echo "$1 failed"; exit 1; }
q lines "(way[\"highway\"]($B);way[\"railway\"]($B);way[\"aeroway\"]($B);way[\"power\"=\"line\"]($B);way[\"waterway\"]($B);way[\"barrier\"=\"city_wall\"]($B););out body geom qt;"
q points "(node[\"place\"]($B);node[\"natural\"~\"peak|tree|cave_entrance|spring\"]($B);nwr[\"man_made\"~\"tower|chimney|water_tower|mast|silo|storage_tank|observatory|communications_tower|cooling_tower\"]($B);node[\"power\"~\"tower|generator\"]($B);nwr[\"historic\"]($B);nwr[\"tourism\"~\"viewpoint|attraction|museum|hotel\"]($B);nwr[\"aeroway\"]($B);nwr[\"building\"~\"church|cathedral|stadium|castle|tower\"]($B);nwr[\"railway\"=\"station\"]($B););out body center qt;"
q areas "(way[\"landuse\"]($B);relation[\"landuse\"]($B);way[\"natural\"~\"wood|water|scrub|grassland|heath|bare_rock|scree|wetland|sand|cliff|meadow\"]($B);relation[\"natural\"~\"wood|water|scrub|grassland|heath|wetland\"]($B);way[\"leisure\"~\"pitch|park|stadium|track|garden|golf_course|swimming_pool|sports_centre\"]($B);relation[\"leisure\"~\"park|stadium\"]($B);way[\"amenity\"~\"parking|school|university|hospital|grave_yard\"]($B);way[\"water\"]($B);way[\"area:highway\"]($B););out body geom qt;"
q buildings "(way[\"building\"]($B);relation[\"building\"]($B);way[\"building:part\"]($B););out body geom qt;"
# ---- Copernicus: four elevation tiles, the photo of May, its infrared band, and the August photo that patches the clouds
cut() { [ -s "$1.bin" ] || python3 "$here/cogcut.py" "$2" "$1.bin" $3 "${4:-0}"; }
dem() { echo "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_$1_DEM/Copernicus_DSM_COG_10_$1_DEM.tif"; }; LL="20.44 47.89 21.03 48.30"
cut dem48 "$(dem N48_00_E020_00)" "$LL"; cut dem48e "$(dem N48_00_E021_00)" "$LL"; cut dem47 "$(dem N47_00_E020_00)" "$LL"; cut dem47e "$(dem N47_00_E021_00)" "$LL"
S2=https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/34/U/DU/2026
cut tci "$S2/5/S2B_34UDU_20260523_0_L2A/TCI.tif" "$UTM"; cut nir "$S2/5/S2B_34UDU_20260523_0_L2A/B08.tif" "$UTM" 1; cut aug "$S2/8/S2C_34UDU_20260816_0_L2A/TCI.tif" "465500 5327900 480000 5341000"
# ---- the two May images cut to the exact square of the map
MISKOLC_RAW="$PWD" PYTHONPATH="$here" python3 - <<'PY'
import numpy as np; from common import *; from cogread import load
for f, px in (('tci', 10), ('nir', 20)): a, (ox, oy), _ = load(raw(f + '.bin')); i, j, n = round((E0 - H - ox) / px), round((oy - N0 - H) / px), 40960 // px; a = a[j:j + n, i:i + n]; assert a.shape[:2] == (n, n), a.shape; np.save(raw(f + '.npy'), a if px == 10 else a[..., 0].astype(np.float32))
PY
echo "Now run step1_ground.py, step2_vectors.py and step3_pack.py"
