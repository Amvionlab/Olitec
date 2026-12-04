"""
Builds the phone banner (pictures 12 and 12b of the review) from Olitec's own banner artwork.

    python scripts/build-mobile-banner.py "<path to 1-olitec-banner-image-corrected.jpg>"

The lower part is Olitec's artwork itself at full resolution, untouched: the 1440 px wide
section from the sun to the right edge (sun, city, pylons, inverter, battery and the corner
of the solar field), exactly the scene shown in 12b. Above it, the sky is continued upward for
the heading and text: every pixel takes the colour the artwork has at the same distance from
the sun's centre (the artwork's sky is a radial glow with rings around the sun), so the glow
and rings carry on without a seam.

Writes public/images/legacy/hero-banner-mobile-1440.webp (1440 x 2580).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/images/legacy/hero-banner-mobile-1440.webp"

SUN = (1645, 629)      # sun centre in the 2576 x 1030 artwork (on the horizon)
HORIZON = 628
CROP_X = 1136          # 1440 px wide section, sun to right edge
W, H = 1440, 2580      # 0.558, the portrait shape of the phone banner box
BLEND = 180            # rows at the top of the artwork eased into the continued sky (above the pylons)


def radial_profile(art: np.ndarray) -> np.ndarray:
    """Median colour of the clear sky at every whole-pixel distance from the sun's centre."""
    h, w, _ = art.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - SUN[0], yy - SUN[1])
    # Clear sky only: above the horizon, outside the sun disc and its glow edge, left of the
    # wires, pylons and city on the right.
    clear = (yy < HORIZON - 4) & (r > 372) & (xx < 1880)
    radius = r[clear].astype(int)
    colours = art[clear]
    size = radius.max() + 1
    profile = np.zeros((size, 3))
    have = np.zeros(size, bool)
    order = np.argsort(radius)
    radius, colours = radius[order], colours[order]
    edges = np.searchsorted(radius, np.arange(size + 1))
    for i in range(size):
        a, b = edges[i], edges[i + 1]
        if b - a >= 12:
            profile[i] = np.median(colours[a:b], axis=0)
            have[i] = True
    idx = np.arange(size)
    for c in range(3):
        profile[:, c] = np.interp(idx, idx[have], profile[have, c])
    # Past the outermost ring (about 860 px) the sky is a plain soft fade; smooth out the specks
    # and light rays the median picks up there, so no faint arcs appear in the continued sky.
    start = 860
    kernel = np.exp(-0.5 * (np.arange(-120, 121) / 45) ** 2)
    kernel /= kernel.sum()
    padded = np.pad(profile, ((120, 120), (0, 0)), mode="edge")
    smooth = np.stack([np.convolve(padded[:, c], kernel, mode="valid") for c in range(3)], -1)
    ease = np.clip((idx - start) / 80, 0, 1)[:, None]
    profile = profile * (1 - ease) + smooth * ease
    # Beyond about 1560 px only a thin strip in the far top-left corner is that far from the sun,
    # too little sky to measure; the open sky tone measured just inside it is kept from there on.
    profile[1560:] = profile[1560]
    return profile


def main() -> None:
    src = Path(sys.argv[1])
    art = np.asarray(Image.open(src).convert("RGB")).astype(float)
    assert art.shape[:2] == (1030, 2576), art.shape
    profile = radial_profile(art)

    canvas = np.zeros((H, W, 3))
    top = H - 1030
    canvas[top:] = art[:, CROP_X:CROP_X + W]

    # Continued sky, from the same radial colours.
    cx, cy = SUN[0] - CROP_X, SUN[1] + top
    yy, xx = np.mgrid[0:top + BLEND, 0:W]
    r = np.hypot(xx - cx, yy - cy).astype(int).clip(0, len(profile) - 1)
    sky = profile[r]
    canvas[:top] = sky[:top]
    # Ease the top rows of the artwork into the continued sky so there is no line.
    t = (np.arange(BLEND) / (BLEND - 1))[:, None, None]
    t = t * t * (3 - 2 * t)
    canvas[top:top + BLEND] = sky[top:] * (1 - t) + canvas[top:top + BLEND] * t

    img = Image.fromarray(canvas.clip(0, 255).round().astype("uint8"))
    img.save(OUT, "WEBP", quality=90, method=6)
    print(f"{OUT.name}  {W} x {H}  {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
