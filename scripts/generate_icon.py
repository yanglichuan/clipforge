from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import subprocess


ROOT = Path(__file__).resolve().parents[1]
BUILD_DIR = ROOT / "build"
ICONSET_DIR = BUILD_DIR / "icon.iconset"


def rounded_rect(draw: ImageDraw.ImageDraw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def make_icon(size: int) -> Image.Image:
    scale = size / 1024
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    rounded_rect(
        shadow_draw,
        [int(94 * scale), int(108 * scale), int(930 * scale), int(928 * scale)],
        int(214 * scale),
        (0, 0, 0, 120),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(34 * scale)))
    img.alpha_composite(shadow)

    draw = ImageDraw.Draw(img)

    # Base tile.
    rounded_rect(
        draw,
        [int(92 * scale), int(82 * scale), int(932 * scale), int(922 * scale)],
        int(212 * scale),
        (24, 30, 28, 255),
    )

    # Subtle diagonal surface.
    for y in range(size):
        ratio = y / max(1, size - 1)
        color = (
            int(31 + 13 * ratio),
            int(44 + 18 * ratio),
            int(38 + 11 * ratio),
            255,
        )
        draw.line([(0, y), (size, y)], fill=color)

    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    rounded_rect(
        mask_draw,
        [int(92 * scale), int(82 * scale), int(932 * scale), int(922 * scale)],
        int(212 * scale),
        255,
    )
    img.putalpha(mask)
    draw = ImageDraw.Draw(img)

    # Accent frame.
    rounded_rect(
        draw,
        [int(114 * scale), int(104 * scale), int(910 * scale), int(900 * scale)],
        int(188 * scale),
        None,
        (139, 211, 94, 255),
        int(18 * scale),
    )

    # Clipboard board.
    board = [int(286 * scale), int(224 * scale), int(738 * scale), int(774 * scale)]
    rounded_rect(draw, board, int(68 * scale), (237, 247, 231, 255))

    # Back history sheets.
    rounded_rect(
        draw,
        [int(350 * scale), int(282 * scale), int(800 * scale), int(780 * scale)],
        int(62 * scale),
        None,
        (231, 189, 93, 220),
        int(18 * scale),
    )
    rounded_rect(
        draw,
        [int(318 * scale), int(252 * scale), int(768 * scale), int(750 * scale)],
        int(62 * scale),
        None,
        (139, 211, 94, 230),
        int(18 * scale),
    )

    # Clipboard clip.
    rounded_rect(
        draw,
        [int(402 * scale), int(158 * scale), int(622 * scale), int(292 * scale)],
        int(48 * scale),
        (139, 211, 94, 255),
    )
    rounded_rect(
        draw,
        [int(455 * scale), int(198 * scale), int(569 * scale), int(246 * scale)],
        int(24 * scale),
        (24, 30, 28, 255),
    )

    # Document lines.
    line_color = (31, 40, 36, 255)
    for idx, y in enumerate([390, 472, 554]):
        x2 = 640 if idx < 2 else 590
        draw.rounded_rectangle(
            [int(374 * scale), int(y * scale), int(x2 * scale), int((y + 34) * scale)],
            radius=int(17 * scale),
            fill=line_color,
        )

    # Copy action corner.
    rounded_rect(
        draw,
        [int(608 * scale), int(610 * scale), int(808 * scale), int(810 * scale)],
        int(52 * scale),
        (139, 211, 94, 255),
    )
    draw.line(
        [
            (int(674 * scale), int(700 * scale)),
            (int(720 * scale), int(746 * scale)),
            (int(760 * scale), int(660 * scale)),
        ],
        fill=(24, 30, 28, 255),
        width=max(6, int(26 * scale)),
        joint="curve",
    )

    return img


def main() -> None:
    BUILD_DIR.mkdir(exist_ok=True)
    ICONSET_DIR.mkdir(exist_ok=True)

    sizes = [
        (16, "icon_16x16.png"),
        (32, "icon_16x16@2x.png"),
        (32, "icon_32x32.png"),
        (64, "icon_32x32@2x.png"),
        (128, "icon_128x128.png"),
        (256, "icon_128x128@2x.png"),
        (256, "icon_256x256.png"),
        (512, "icon_256x256@2x.png"),
        (512, "icon_512x512.png"),
        (1024, "icon_512x512@2x.png"),
    ]

    full = make_icon(1024)
    full.save(BUILD_DIR / "icon.png")

    for pixel_size, filename in sizes:
        resized = full.resize((pixel_size, pixel_size), Image.Resampling.LANCZOS)
        resized.save(ICONSET_DIR / filename)

    subprocess.run(
        ["iconutil", "-c", "icns", str(ICONSET_DIR), "-o", str(BUILD_DIR / "icon.icns")],
        check=True,
    )


if __name__ == "__main__":
    main()
