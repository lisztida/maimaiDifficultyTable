"""生成测试用的 PNG 图片（纯色方块 + 居中的白色数字）。"""

import os

from PIL import Image, ImageDraw, ImageFont

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "images")
os.makedirs(OUT_DIR, exist_ok=True)

SIZE = 96
COUNT = 14

# 一组区分度较高的背景色
COLORS = [
    (239, 68, 68),
    (249, 115, 22),
    (245, 158, 11),
    (132, 204, 22),
    (34, 197, 94),
    (20, 184, 166),
    (14, 165, 233),
    (99, 102, 241),
    (168, 85, 247),
    (236, 72, 153),
    (244, 63, 94),
    (120, 113, 108),
    (87, 83, 78),
    (217, 119, 6),
]


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def main() -> None:
    font = load_font(46)
    for index, rgb in enumerate(COLORS[:COUNT], start=1):
        image = Image.new("RGB", (SIZE, SIZE), rgb)
        draw = ImageDraw.Draw(image)
        label = str(index)
        bbox = draw.textbbox((0, 0), label, font=font)
        width = bbox[2] - bbox[0]
        height = bbox[3] - bbox[1]
        x = (SIZE - width) / 2 - bbox[0]
        y = (SIZE - height) / 2 - bbox[1]
        draw.text(
            (x, y),
            label,
            font=font,
            fill=(255, 255, 255),
            stroke_width=3,
            stroke_fill=(0, 0, 0),
        )
        out_path = os.path.join(OUT_DIR, f"{index:02d}.png")
        image.save(out_path)
        print(f"wrote {out_path}")

    print(f"done: {COUNT} images in {OUT_DIR}")


if __name__ == "__main__":
    main()
