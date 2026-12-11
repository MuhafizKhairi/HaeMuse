#!/usr/bin/env python3
"""Generate build/icon.png (1024x1024) — gradient rounded square + 'H'.
Requires Pillow: pip install pillow
"""
from PIL import Image, ImageDraw, ImageFont
import os

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
top, bottom = (124, 92, 255), (59, 130, 246)
grad = Image.new('RGB', (S, S))
gd = ImageDraw.Draw(grad)
for y in range(S):
    t = y / S
    gd.line([(0, y), (S, y)],
            fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
mask = Image.new('L', (S, S), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([40, 40, S - 40, S - 40], radius=220, fill=255)
img.paste(grad, (0, 0), mask)
d = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype(
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 560)
except Exception:
    font = ImageFont.load_default()
d.text((S / 2, S / 2 - 18), 'H', font=font,
       fill=(255, 255, 255, 255), anchor='mm')
out = os.path.join(os.path.dirname(__file__), '..', 'build', 'icon.png')
os.makedirs(os.path.dirname(out), exist_ok=True)
img.save(out)
print('icon ok ->', out)
