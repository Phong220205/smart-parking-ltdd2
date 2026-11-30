#!/usr/bin/env python3
"""
Render mot 'anh chung minh' dang terminal (chu de toi) tu noi dung text.
Dung PIL + font monospace de tao anh PNG giong cua anh chup man hinh terminal.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\consola.ttf",
    r"C:\Windows\Fonts\Courier New.ttf",
    r"C:\Windows\Fonts\lucon.ttf",
]
BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\consolab.ttf",
    r"C:\Windows\Fonts\Courier New Bold.ttf",
]

BG = (12, 16, 24)
BAR = (26, 33, 48)
FG = (214, 222, 235)
GREEN = (87, 217, 143)
YELLOW = (240, 200, 100)
CYAN = (110, 200, 240)
GREY = (120, 132, 150)
RED = (240, 110, 110)

PALETTE = [GREEN, CYAN, YELLOW, FG, GREEN, CYAN]


def pick_font(paths, size):
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            continue
    return ImageFont.load_default()


def render(text, out_path, title="Windows PowerShell", font_size=17, pad=22):
    lines = text.replace("\t", "    ").split("\n")
    while lines and not lines[-1].strip():
        lines.pop()
    if not lines:
        lines = [""]

    font = pick_font(FONT_CANDIDATES, font_size)
    font_b = pick_font(BOLD_CANDIDATES, font_size)
    font_title = pick_font(BOLD_CANDIDATES, font_size - 1)

    # do rong: do dai visual toi da
    def vlen(s):
        return sum(2 if ord(c) > 0x2500 else 1 for c in s)

    maxlen = max(vlen(l) for l in lines)
    cw = font.getlength("M")
    lh = int(font_size * 1.55)

    bar_h = 34
    w = int(maxlen * cw) + pad * 2
    h = bar_h + len(lines) * lh + pad * 2
    w = max(w, 760)
    h = max(h, 260)

    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)

    # thanh tieu de
    d.rectangle([0, 0, w, bar_h], fill=BAR)
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        cx = 20 + i * 20
        d.ellipse([cx - 6, bar_h // 2 - 6, cx + 6, bar_h // 2 + 6], fill=c)
    d.text((92, bar_h // 2), title, font=font_title, fill=GREY, anchor="lm")

    # noi dung
    y = bar_h + pad
    for i, line in enumerate(lines):
        color = FG
        f = font
        s = line
        if s.startswith("PS "):
            color = CYAN
        elif s.startswith("===") or s.startswith("---"):
            color = YELLOW
        elif s.strip().startswith("[OK]"):
            color = GREEN
        elif s.strip().startswith("[FAIL]") or s.strip().startswith("[ERROR]"):
            color = RED
        elif s.strip().startswith("###"):
            color = GREEN
            f = font_b
        d.text((pad, y), s, font=f, fill=color)
        y += lh

    img.save(out_path)
    print(f"[saved] {out_path}  ({w}x{h})")


if __name__ == "__main__":
    src = sys.argv[1]
    dst = sys.argv[2]
    title = sys.argv[3] if len(sys.argv) > 3 else "Windows PowerShell"
    size = int(sys.argv[4]) if len(sys.argv) > 4 else 17
    with open(src, "r", encoding="utf-8", errors="replace") as f:
        render(f.read(), dst, title, size)
