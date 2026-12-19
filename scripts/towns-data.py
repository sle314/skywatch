#!/usr/bin/env python3
"""Builds site/src/routing/data/towns.tsv, the route forecast's bundled list of towns, from
GeoNames' cities5000.txt (https://download.geonames.org/export/dump/cities5000.zip, CC BY 4.0).

Usage: python3 -I scripts/towns-data.py path/to/cities5000.txt
"""

import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "site/src/routing/data/towns.tsv"

# Districts of a city (PPLX) would win over the city itself; the rest are historical, abandoned
# or destroyed places.
SKIPPED_CODES = {"PPLX", "PPLH", "PPLQ", "PPLW"}


def rows(source: Path):
    with source.open(encoding="utf-8") as lines:
        for line in lines:
            cols = line.rstrip("\n").split("\t")
            if len(cols) < 15 or cols[6] != "P" or cols[7] in SKIPPED_CODES:
                continue
            name = " ".join(cols[1].split())
            country = cols[8].strip().upper()
            try:
                geoname_id = int(cols[0])
                lat = float(cols[4])
                lon = float(cols[5])
                population = int(cols[14] or 0)
            except ValueError:
                continue
            if not name or len(country) != 2 or abs(lat) > 90 or abs(lon) > 180:
                continue
            yield geoname_id, name, country, lat, lon, population


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    towns = sorted(rows(Path(sys.argv[1])))
    with OUT.open("w", encoding="utf-8", newline="\n") as out:
        out.write("# GeoNames cities5000 (geonames.org, CC BY 4.0), by scripts/towns-data.py\n")
        out.write("# id\tname\tcountry\tlatitude\tlongitude\tpopulation\n")
        for geoname_id, name, country, lat, lon, population in towns:
            out.write(f"{geoname_id}\t{name}\t{country}\t{lat:.3f}\t{lon:.3f}\t{population}\n")
    print(f"{len(towns)} towns, {OUT.stat().st_size} bytes -> {OUT}")


if __name__ == "__main__":
    main()
