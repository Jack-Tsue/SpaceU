"""Rebuild the desktop-only harbor and canopy fields from local lidar files.

Run python geo/returns.py INPUT OUTPUT. See docs/FLIGHT16.md for tile IDs,
coordinates and survey limitations. No network access or game assets required.
"""

import argparse
import struct
import zlib
from pathlib import Path
import laspy
import numpy as np
import rasterio as rio
import scipy.ndimage as nd
import shapely as shp

# Harbor grid, 2 m cells. Local coordinates use +z south relative to the mount.
E, N = 676500, 2889500
W, H = 4200, 3300
E0, N0 = 684341, 2876643
TILES = (
    676883,
    676884,
    676886,
    678883,
    678884,
    678886,
    679883,
    679884,
    679886,
    681884,
    681886,
    682883,
    682884,
    682886,
    682887,
    682889,
    684883,
    684884,
    684886,
    684887,
    684889,
)


def harbor_surface(src):
    surface = np.zeros((H, W), np.float32)
    for tile in TILES:
        f = src / f"20180307_TX_South_B8_2018_14RPP{tile}.copc.laz"
        with laspy.open(f) as pc:
            for pts in pc.chunk_iterator(1500000):
                ok = (
                    (np.isin(pts.classification, [1, 17]))
                    & (pts.z > 1.6)
                    & (pts.z < 147)
                )
                if not ok.any():
                    continue
                x = np.floor((pts.x[ok] - E) * 0.5).astype("i4")
                z = np.floor((N - np.asarray(pts.y[ok])) * 0.5).astype("i4")
                y = np.asarray(pts.z[ok]).astype("f4")
                use = (x >= 0) & (x < W) & (z >= 0) & (z < H)
                np.maximum.at(surface, (z[use], x[use]), y[use])
    return surface


def bridge(surface):
    # Guide points are eastings and row indices. Strip bridge returns
    # from the working grid before classifying shore buildings.
    knots = np.array(
        [
            [679372, 1979],
            [679550, 1915],
            [679675, 1875],
            [679800, 1829],
            [679925, 1795],
            [680050, 1762],
            [680800, 1566],
            [681050, 1514],
            [681300, 1484],
            [681550, 1472],
            [681800, 1478],
            [682300, 1502],
            [683050, 1537],
        ]
    )
    walk = []
    for x in np.arange(679400, 683043, 35):
        i = int((x - E) // 2)
        mid = round(np.interp(x, knots[:, 0], knots[:, 1]))
        data = surface[mid - 22 : mid + 23, i - 4 : i + 5]
        pixels = data > 2
        if not pixels.any():
            continue
        idx = np.where(pixels)[0]
        j = round(np.median(idx)) + mid - 22
        level = np.percentile(data[pixels], 26)
        walk.append((x - E0, j * 2 + N0 - N + 1, level))
        surface[j - 15 : j + 16, i - 10 : i + 11] = 0
    walk = np.array(walk)
    walk[:, 1] = nd.gaussian_filter1d(walk[:, 1], 1.12, mode="nearest")
    # At the crossing the lower 26th percentile tracks piers and boats.
    # Close narrow downward gaps with the adjacent deck heights.
    deck = nd.median_filter(walk[:, 2], 3)
    for _ in range(2):
        for k in range(1, len(deck)):
            deck[k] = max(deck[k], deck[k - 1] - 1.87)
        for k in range(len(deck) - 2, -1, -1):
            deck[k] = max(deck[k], deck[k + 1] - 1.87)
    walk[:, 2] = nd.gaussian_filter1d(nd.grey_closing(deck, 7), 1.1, mode="nearest")
    return walk


def buildings(surface, folder):
    # Remove ground and connected low vegetation. Reconstruct major roof
    # tiers from clusters of returns rather than extruding individual points.
    dem = np.empty((H, W), np.float32)
    for zone, i, j in [(67, 0, 1750), (68, 1750, W)]:
        with rio.open(folder / f"south{zone}.tif") as d:
            win = rio.windows.Window(
                int(round(E + i * 2 - d.bounds.left)),
                int(round(d.bounds.top - N)),
                2 * (j - i),
                2 * H,
            )
            dem[:, i:j] = d.read(1, window=win, out_shape=(H, j - i))
    np.clip(dem, 0.0, 15.0, out=dem)
    dz = surface - dem
    # Principal tower / podium split: retain setbacks that alter the skyline.
    solid = nd.median_filter(dz, size=3)
    items = []
    for threshold in [3.35, 11.5, 25.0, 47.0, 76.0]:
        mask = solid >= threshold
        mask = nd.binary_opening(mask, np.ones((2, 2), bool))
        labels, _ = nd.label(mask)
        for k, box in enumerate(nd.find_objects(labels), 1):
            jj, ii = box
            if (jj.stop - jj.start) * (ii.stop - ii.start) < 20:
                continue
            iy, ix = np.nonzero(labels[box] == k)
            if len(iy) < 20:
                continue
            east = E + 2 * ii.start
            north = N - 2 * jj.start
            z0 = N0 - north
            x0 = east - E0
            top = surface[box][iy, ix]
            base = dem[box][iy, ix]
            ht = np.percentile(top, 61)
            if ht > threshold + 12.5 and threshold != 76.0:
                if np.mean(top < ht * 0.78) < 0.16:
                    continue
                ht = threshold + 6.6
            if ht < 4.6 or np.percentile(base, 85) < 0.13:
                continue
            if np.percentile(top, 86) - np.percentile(top, 10) > 4.8 and len(ix) < 51:
                continue
            if ht < 9 and ((z0 > -7520 and x0 > -4300) or (z0 > -7060 and x0 < -6700)):
                continue
            points = np.column_stack([2 * ix + 1.0, 2 * iy + 1.0])
            with np.errstate(divide="ignore", invalid="ignore"):
                rect = shp.oriented_envelope(shp.multipoints(points))
            if rect.geom_type != "Polygon":
                continue
            verts = np.asarray(rect.exterior.coords[:4])
            cx, cz = verts.mean(axis=0)
            dx, dz2 = verts[1] - verts[0]
            width = np.hypot(dx, dz2) + 1.35
            length = np.linalg.norm(verts[1] - verts[2]) + 1.35
            if min(width, length) < 4.2 or max(width, length) > 194:
                continue
            density = len(ix) * 4 / (width * length)
            if density < 0.42:
                continue
            yaw = np.arctan2(dz2, dx)
            items.append((x0 + cx, z0 + cz, width, length, yaw, ht))
    return items


def reduce_points(src):
    low = np.zeros((2000, 2000), np.float32)
    count = np.zeros_like(low)
    top = np.zeros_like(low)
    base = np.full_like(low, 100.0)
    files = []
    for x in range(683000, 685000, 500):
        for y in range(2876500, 2878500, 500):
            matches = list(src.glob(f"202211??_{x}e_{y}n_.copc.laz"))
            if len(matches) != 1:
                raise ValueError(f"Expected one 2022 tile at {x} E / {y} N")
            files.append(matches[0])
    files.sort()
    for f in files:
        with laspy.open(f) as reader:
            for p in reader.chunk_iterator(1500000):
                good = np.isin(p.classification, (1, 2)) & (p.z >= -0.6) & (p.z < 9.5)
                x = np.floor(p.x[good] - 683000).astype(np.int32)
                y = np.floor(2878000 - np.asarray(p.y[good])).astype(np.int32)
                z = np.asarray(p.z[good]).astype(np.float32)
                label = p.classification[good]
                inside = (x >= 0) & (x < 2000) & (y >= 0) & (y < 2000)
                ix, iy = x[inside], y[inside]
                np.maximum.at(top, (iy, ix), z[inside])
                np.minimum.at(base, (iy, ix), z[inside])
                soil = inside & (label == 2)
                np.add.at(low, (y[soil], x[soil]), z[soil])
                np.add.at(count, (y[soil], x[soil]), 1.0)
    return top, base, low, count


def canopy(hi, base, low, count):
    # A robust local highest return above the DTM. Remove isolated speckles,
    # denoise slopes, and reject the water column and engineered structures.
    w = nd.gaussian_filter(count, 1.6)
    ground = nd.gaussian_filter(low, 1.6) / np.maximum(0.001, w)
    ground = np.where(count > 1, low / np.maximum(count, 1), ground)
    relief = hi - np.minimum(ground, base + 0.025)
    median = nd.median_filter(relief, 3)
    relief = np.clip(np.minimum(relief, median + 0.24) - 0.09, 0, 3.2)
    relief[(ground < 0.10) | (w < 0.08) | (median > 3.35)] = 0
    return np.rint(relief * 20).astype("uint8")


def encode(items):
    rounded = np.rint(items)
    if not np.all(np.isfinite(rounded) & (rounded >= -32768) & (rounded <= 32767)):
        raise ValueError("Survey values do not fit the signed 16-bit grid")
    return rounded.astype("<i2").tobytes()


def build(folder, output):
    src = folder / "laz"
    surface = harbor_surface(src)
    deck = bridge(surface)
    roofs = buildings(surface, folder)
    # Metres for positions, decimetres for widths, lengths and heights.
    # The roof heading is in milliradians.
    blob = struct.pack("<HH", len(deck), len(roofs))
    blob += encode(deck * [1, 1, 10])
    blob += encode(np.asarray(roofs) * [1, 1, 10, 10, 1000, 10])
    cover = canopy(*reduce_points(src))
    output.mkdir(parents=True, exist_ok=True)
    (output / "harbor.deflate").write_bytes(zlib.compress(blob, 9))
    (output / "brush.deflate").write_bytes(zlib.compress(cover.tobytes(), 9))
    print(
        f"{len(deck)} bridge stations, {len(roofs)} roof tiers, {cover.size} canopy cells"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
