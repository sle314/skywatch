#!/usr/bin/env python3
"""Draws the site's icons from its mark, site/src/app/icon.svg: favicon.ico (16, 32 and 48 px)
for browsers without SVG icons, and apple-icon.png (180 px) for home screens.

The mark is read, not rendered by a browser, so it may use only flat shapes on a square
viewBox: rect (with rx), circle, ellipse and polygon, each with its own #rgb or #rrggbb fill and
an optional opacity or fill-opacity, painted in order; no groups, transforms, strokes or styles,
which stop it. The first shape is the tile: the home-screen icon fills the whole square with it,
as the system rounds its corners itself.

Usage: python3 -I scripts/app-icon.py
"""

import re
import struct
import sys
import zlib
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "site/src/app"
FAVICON_SIZES = (16, 32, 48)
APPLE_SIZE = 180
SAMPLES = 4  # per side of a pixel, for smooth edges


def colour(value: str) -> tuple[int, int, int]:
    hex_ = value.strip().lstrip("#")
    if len(hex_) == 3:
        hex_ = "".join(c * 2 for c in hex_)
    if len(hex_) != 6:
        sys.exit(f"icon.svg: only #rgb or #rrggbb fills can be drawn, not {value!r}")
    return tuple(int(hex_[i : i + 2], 16) for i in (0, 2, 4))


Element = dict[str, str]
COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)
TAG = re.compile(r"<\s*([a-zA-Z][\w:-]*)([^>]*)>")
ATTRIBUTE = re.compile(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")
# Painted differently by a browser than here, so refused rather than drawn wrong.
UNDRAWN = re.compile(r"^(transform|style|class|stroke.*|clip-path|mask|filter|fill-rule)$")


def attributes_of(text: str) -> Element:
    return {name: double or single for name, double, single in ATTRIBUTE.findall(text)}


def to_number(value: str, what: str) -> float:
    try:
        return float(value)
    except ValueError:
        sys.exit(f"icon.svg: {what} must be a plain number, not {value!r}")


def number(element: Element, name: str, default: float = 0.0) -> float:
    return to_number(element[name], name) if name in element else default


def rect_test(e: Element):
    x, y = number(e, "x"), number(e, "y")
    w, h = number(e, "width"), number(e, "height")
    r = min(number(e, "rx", number(e, "ry")), w / 2, h / 2)

    def inside(px: float, py: float) -> bool:
        if not (x <= px <= x + w and y <= py <= y + h):
            return False
        cx = min(max(px, x + r), x + w - r)
        cy = min(max(py, y + r), y + h - r)
        return (px - cx) ** 2 + (py - cy) ** 2 <= r * r

    return inside, (x, y, x + w, y + h)


def ellipse_test(e: Element):
    cx, cy = number(e, "cx"), number(e, "cy")
    rx = number(e, "rx", number(e, "r"))
    ry = number(e, "ry", number(e, "r"))

    def inside(px: float, py: float) -> bool:
        return ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1

    return inside, (cx - rx, cy - ry, cx + rx, cy + ry)


def polygon_test(e: Element):
    values = [to_number(v, "points") for v in e.get("points", "").replace(",", " ").split()]
    points = list(zip(values[::2], values[1::2]))
    if len(points) < 3:
        sys.exit("icon.svg: a polygon needs at least three points")

    # Nonzero winding, SVG's default, so a star drawn as one crossing line is filled in the middle.
    def inside(px: float, py: float) -> bool:
        winding = 0
        for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
            if (y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1):
                winding += 1 if y2 > y1 else -1
        return winding != 0

    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return inside, (min(xs), min(ys), max(xs), max(ys))


TESTS = {"rect": rect_test, "circle": ellipse_test, "ellipse": ellipse_test, "polygon": polygon_test}


def read_mark(path: Path):
    """The mark's viewBox and shapes, read tag by tag: the file is ours and holds flat shapes
    alone, so no XML parser (and none of its entity expansion) is needed."""
    text = COMMENT.sub("", path.read_text())
    tags = [(kind, attributes_of(attributes)) for kind, attributes in TAG.findall(text)]
    svg = next((attributes for kind, attributes in tags if kind == "svg"), {})
    box = [to_number(v, "viewBox") for v in svg.get("viewBox", "").split()]
    if len(box) != 4 or box[2] != box[3]:
        sys.exit("icon.svg: needs a square viewBox, such as 0 0 32 32")
    shapes = []
    for kind, element in tags:
        if kind not in TESTS:
            if kind not in {"svg", "title", "desc"}:
                sys.exit(f"icon.svg: can't draw <{kind}>; use rect, circle, ellipse or polygon")
            continue
        undrawn = sorted(name for name in element if UNDRAWN.match(name))
        if undrawn:
            sys.exit(f"icon.svg: can't draw {', '.join(undrawn)} on <{kind}>")
        if "fill" not in element:
            sys.exit(f"icon.svg: every shape needs its own fill; a <{kind}> has none")
        inside, bounds = TESTS[kind](element)
        alpha = number(element, "opacity", 1) * number(element, "fill-opacity", 1)
        shapes.append((inside, bounds, colour(element["fill"]), alpha))
    if not shapes:
        sys.exit("icon.svg: draws nothing")
    return box[0], box[1], box[2], shapes


def draw(mark, size: int, full_bleed: bool) -> bytes:
    """The mark as RGBA rows, each led by PNG's filter byte."""
    left, top, extent, shapes = mark
    if full_bleed:
        tile = shapes[0]
        shapes = [(lambda px, py: True, (left, top, left + extent, top + extent), *tile[2:])]
        shapes += mark[3][1:]
    scale = extent / size
    rows = []
    for j in range(size):
        row = bytearray(b"\0")
        for i in range(size):
            total = [0.0, 0.0, 0.0, 0.0]
            for a in range(SAMPLES):
                for b in range(SAMPLES):
                    px = left + (i + (a + 0.5) / SAMPLES) * scale
                    py = top + (j + (b + 0.5) / SAMPLES) * scale
                    r = g = bl = cover = 0.0
                    for inside, (x0, y0, x1, y1), (sr, sg, sb), alpha in shapes:
                        if x0 <= px <= x1 and y0 <= py <= y1 and inside(px, py):
                            r = sr * alpha + r * (1 - alpha)
                            g = sg * alpha + g * (1 - alpha)
                            bl = sb * alpha + bl * (1 - alpha)
                            cover = alpha + cover * (1 - alpha)
                    total[0] += r
                    total[1] += g
                    total[2] += bl
                    total[3] += cover
            n = SAMPLES * SAMPLES
            cover = total[3] / n
            if cover == 0:
                row += bytes(4)
            else:
                row += bytes(round(total[k] / n / cover) for k in range(3))
                row.append(round(255 * cover))
        rows.append(bytes(row))
    return b"".join(rows)


def png(mark, size: int, full_bleed: bool = False) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = struct.pack(">I", zlib.crc32(kind + data))
        return struct.pack(">I", len(data)) + kind + data + crc

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    pixels = zlib.compress(draw(mark, size, full_bleed), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", pixels) + chunk(b"IEND", b"")


def ico(images: list[tuple[int, bytes]]) -> bytes:
    out = struct.pack("<HHH", 0, 1, len(images))
    offset = 6 + 16 * len(images)
    for size, data in images:
        out += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    return out + b"".join(data for _, data in images)


def main() -> None:
    if len(sys.argv) != 1:
        sys.exit(__doc__)
    mark = read_mark(APP / "icon.svg")
    (APP / "favicon.ico").write_bytes(ico([(s, png(mark, s)) for s in FAVICON_SIZES]))
    (APP / "apple-icon.png").write_bytes(png(mark, APPLE_SIZE, full_bleed=True))
    print(f"favicon.ico and apple-icon.png written in {APP}")


if __name__ == "__main__":
    main()
