"""Optional audit of the original MRLC response, fail on any source change."""
import hashlib
import json
import struct
import subprocess
import sys
import urllib.request
from pathlib import Path

url = ("https://www.mrlc.gov/geoserver/wcs?service=WCS&version=1.0.0&request=GetCoverage"
       "&coverage=mrlc_download:NLCD_2021_Impervious_L48&CRS=EPSG:5070"
       "&BBOX=1618695,1924455,1619055,1924755&WIDTH=12&HEIGHT=10&FORMAT=GeoTIFF")
raw = (Path(sys.argv[1]).read_bytes() if len(sys.argv) == 2
       else urllib.request.urlopen(url, timeout=45).read(100000))
sha = hashlib.sha256(raw).hexdigest()
if sha != 'b4afd28841fb436b822defc135fa7e81ce2ac97a95b81b6d9322b89c8f7a75ee':
    sys.exit("Source changed. Review GeoTIFF tags before decoding.")
# Specific to this digest. Big-endian model transformation, 16×16 raw byte tile.
matrix = struct.unpack_from(">16d", raw, 1772)
grid = [list(raw[i:i+12]) for i in range(1932, 1932+160, 16)]
example = json.loads(subprocess.check_output(['node', 'cli.mjs', '--example']))
if matrix[:8] != (30, 0, 0, 1618695, 0, -30, 0, 1924755) or example['grid'] != grid:
    sys.exit("Source mismatch")
print(json.dumps(dict(url=url, sha256=sha, transform=matrix, matched=120), indent=2))
