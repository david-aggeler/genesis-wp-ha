"""Draw the genesis_wp brand icons (requirement-39).

Writes custom_components/genesis_wp/brand/icon.png (light themes) and
dark_icon.png (dark themes): a house outline with two warm heat waves on a
rounded tile. Drawn at 4x and downsampled, so the edges are smooth.

Run: .venv/bin/python scripts/make_brand_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 256
SCALE = 4
OUT = Path(__file__).parents[1] / "custom_components" / "genesis_wp" / "brand"

WARM = (232, 131, 58, 255)
INK = (31, 41, 51, 255)
WHITE = (255, 255, 255, 255)
BORDER = (213, 218, 225, 255)


def _s(value):
    return round(value * SCALE)


def _line(draw, points, color, width):
    """A polyline with round caps and joins."""
    pts = [(_s(x), _s(y)) for x, y in points]
    draw.line(pts, fill=color, width=_s(width), joint="curve")
    radius = _s(width) / 2
    for x, y in (pts[0], pts[-1]):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)


def _wave(y):
    """Two S-bends from x 96 to 160 around height y, sampled from cubic Béziers."""
    def cubic(p0, p1, p2, p3, steps=24):
        return [
            (
                (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t ** 2 * p2[0] + t ** 3 * p3[0],
                (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t ** 2 * p2[1] + t ** 3 * p3[1],
            )
            for t in (i / steps for i in range(steps + 1))
        ]
    first = cubic((96, y), (106, y - 10), (118, y + 10), (128, y))
    second = cubic((128, y), (138, y - 10), (150, y + 10), (160, y))
    return first + second[1:]


def draw(tile, border, house):
    image = Image.new("RGBA", (_s(SIZE), _s(SIZE)), (0, 0, 0, 0))
    canvas = ImageDraw.Draw(image)
    canvas.rounded_rectangle(
        (_s(16), _s(16), _s(240), _s(240)), radius=_s(52), fill=tile,
        outline=border, width=_s(4) if border else 0,
    )
    _line(canvas, [(48, 124), (128, 56), (208, 124)], house, 14)
    _line(canvas, [(72, 108), (72, 196), (184, 196), (184, 108)], house, 14)
    _line(canvas, _wave(140), WARM, 12)
    _line(canvas, _wave(168), WARM, 12)
    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    draw(WHITE, BORDER, INK).save(OUT / "icon.png", optimize=True)
    draw(INK, None, WHITE).save(OUT / "dark_icon.png", optimize=True)


if __name__ == "__main__":
    main()
