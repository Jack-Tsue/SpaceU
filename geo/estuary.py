"""Build desktop survey fields from open USGS 3DEP and USDA NAIP GIS rasters.

The six DEMs are the 10012 x 10012 USGS metre tiles in UTM 14N. The
fields are in site coordinates, ordered north to south. See FLIGHT16.md.
Only this optional offline regeneration needs numpy, scipy and rasterio.
"""

import sys
import zlib
from pathlib import Path
import numpy as np
import rasterio as rio
from scipy import ndimage as nd

# Pixel edges for a 16,384 m square. Site is at (684341, 2876643).
SIDE = 4096
LEFT = 672053
NORTH = 2888931


def elevation(folder):
    field = np.full((SIDE, SIDE), -100.0, np.float32)
    for zone, x, y in [
        ("south", 67, 289),
        ("south", 68, 289),
        ("x", 67, 289),
        ("x", 68, 289),
        ("x", 67, 288),
        ("x", 68, 288),
    ]:
        name = f"south{x}" if zone == "south" else f"x{x}y{y}"
        with rio.open(folder / (name + ".tif")) as dem:
            assert dem.crs.to_epsg() == 26914 and dem.shape == (10012, 10012)
            assert abs(dem.bounds.left - x * 10000 + 6) < 0.01
            assert abs(dem.bounds.top - y * 10000 - 6) < 0.01
            # The six metre buffers overlap. Use the exact same 4x4 centres
            # across seams and average only valid cells.
            u = (x * 10000 - LEFT) // 4
            v = (NORTH - y * 10000) // 4
            i, j = max(0, u), max(0, v)
            w, h = min(SIDE, u + 2500) - i, min(SIDE, v + 2500) - j
            win = rio.windows.Window(
                LEFT + i * 4 - x * 10000 + 6,
                y * 10000 + 6 - NORTH + j * 4,
                4 * w,
                4 * h,
            )
            tile = dem.read(
                1, window=win, out_shape=(h, w), resampling=rio.enums.Resampling.average
            )
            np.copyto(field[j : j + h, i : i + w], tile, where=tile > -100)
    return field


def material(folder, height):
    with rio.open(folder / "delta.tif") as naip:
        assert naip.crs.to_epsg() == 32614 and naip.shape == height.shape
        assert naip.bounds.left == LEFT and naip.bounds.top == NORTH
        bounds = naip.bounds
        red, green, ir = naip.read([1, 2, 4], out_dtype="float32")
    ndvi = (ir - red) / (ir + red + 1)
    ndwi = (green - ir) / (green + ir + 1)
    # The USGS tiles stop at the Gulf and the Rio Grande. Use both
    # independent dates to prevent whitecaps and sun glint in a single
    # orthophoto from forming offshore islands or shifting the swash line.
    missing = height <= -100
    with rio.open(folder / "NIR.tif") as sentinel:
        assert sentinel.crs.to_epsg() == 32614
        window = rio.windows.from_bounds(*bounds, transform=sentinel.transform)
        winter = sentinel.read(
            1,
            window=window,
            out_shape=height.shape,
            resampling=rio.enums.Resampling.bilinear,
        )
    dry = (ndwi < 0.21) & (ir > 64) & (winter > 900)
    height[missing] = np.where(dry[missing], 0.54, -1.6)
    water = height < 0.035
    # Hydroflattened cells have constant height. Derive distance to a dry
    # bank, not a claim of bathymetric soundings or vegetation height.
    bank = nd.distance_transform_edt(water).astype(np.float32) * 4
    growth = np.clip((ndvi + 0.09) * 2.88, 0, 1) * np.clip((height - 0.045) * 3.7, 0, 1)
    vegetation = np.rint(15 * growth) * 8 + 128
    edge = 120 - np.minimum(120, np.rint(5.2 * np.sqrt(bank)))
    # Heights and inundation are independent. Keep ridges, compress
    # quantised survey noise on water and preserve the measured shoreline.
    h = np.clip(np.rint(height * 20) + 32, 0, 255)
    h[water] = np.minimum(h[water], 31)
    h[~water] = np.maximum(h[~water], 33)
    return np.stack((h, np.where(water, edge, vegetation)), axis=2).astype(np.uint8)


def write_fields(folder, dest):
    data = material(folder, elevation(folder))
    # Byte deltas along easting. A horizontal predictor preserves sharp
    # hydrographic boundaries. The engine undoes it before GPU upload.
    data[:, 1:] -= data[:, :-1]
    dest.write_bytes(zlib.compress(data.tobytes(), 9))


# The horizon uses the 10 m Sentinel-2 NIR band and 30 m Copernicus
# GLO-30 surface model. See docs/FLIGHT16.md for attribution and inputs.
def region(folder, dest):
    from rasterio.warp import reproject, Resampling

    ground = np.full((4096, 4096), -100, dtype=np.float32)
    transform = rio.transform.from_origin(664000, 2897040, 10, 10)
    for lat in (25, 26):
        with rio.open(folder / f"DSM{lat}.tif") as dem:
            reproject(
                source=rio.band(dem, 1),
                destination=ground,
                dst_transform=transform,
                dst_crs="EPSG:32614",
                resampling=Resampling.bilinear,
                init_dest_nodata=False,
            )
    with rio.open(folder / "NIR.tif") as src:
        window = rio.windows.Window(6400, 300, 4096, 4096)
        assert src.crs.to_epsg() == 32614 and src.window_transform(window) == transform
        nir = src.read(1, window=window)
    wet = (
        (nir < 650)
        | ((ground < 0.16) & (nir < 890))
        | ((ground < -0.21) & (nir < 1120))
    )
    wet |= ground < -90
    # Preserve narrow estuaries and tidal pans. Filter glints offshore.
    wet = nd.binary_closing(wet, iterations=1, border_value=1)
    dist = nd.distance_transform_edt(wet).astype(np.float32)
    code = np.clip(np.rint(9 * ground) + 64, 66, 255)
    code[wet] = np.clip(np.rint(60 - 5.5 * np.sqrt(dist[wet])), 0, 55)
    data = code.astype(np.uint8)
    data[:, 1:] -= data[:, :-1]
    dest.write_bytes(zlib.compress(data.tobytes(), 9))


if __name__ == "__main__":
    src, out = map(Path, sys.argv[1:3])
    out.mkdir(parents=True, exist_ok=True)
    write_fields(src, out / "banks.deflate")
    region(src, out / "region.deflate")
