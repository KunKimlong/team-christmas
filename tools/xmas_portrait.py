"""Christmas-style portrait: replace a plain white studio background with a festive one.
Usage: python xmas_portrait.py <input> <output.jpg> [preview.png]
"""
import sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1], sys.argv[2]
preview = sys.argv[3] if len(sys.argv) > 3 else None
random.seed(7)

im = Image.open(src).convert('RGB')
W, H = im.size
a = np.asarray(im).astype(np.float32)

# 1) background = near-white pixels connected to the image border (flood fill),
#    so the white shirt inside the suit is kept
mn = a.min(axis=2)
white = ((mn > 228) & (a.max(axis=2) - mn < 22)).astype(np.uint8) * 255
m = Image.fromarray(white, 'L').copy()   # writable copy (fromarray can share read-only memory)
for seed in [(0, 0), (W - 1, 0), (0, H // 3), (W - 1, H // 3), (W // 2, 0), (W // 4, 0), (3 * W // 4, 0)]:
    if m.getpixel(seed) == 255:
        ImageDraw.floodfill(m, seed, 128)
bg = (np.asarray(m) == 128)

# 2) soft alpha: solid subject, plus a refined band at the edge (hair, ears, shoulders)
fg = ~bg
fg_img = Image.fromarray((fg * 255).astype(np.uint8), 'L')
inner = np.asarray(fg_img.filter(ImageFilter.MinFilter(5))) > 0     # well inside the subject
outer = np.asarray(fg_img.filter(ImageFilter.MaxFilter(9))) > 0     # just outside it
band = outer & ~inner
d = 255.0 - mn                                                     # distance from white
alpha = np.where(inner, 1.0, 0.0)
alpha = np.where(band, np.clip((d - 8) / 70.0, 0, 1), alpha)
alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1.2))) / 255.0

# remove the white fringe: un-mix the white from edge pixels
A = alpha[..., None]
fgcol = np.where(A > 0.02, (a - (1 - A) * 255.0) / np.maximum(A, 0.02), a)
fgcol = np.clip(fgcol, 0, 255)

# gentle warm grade on the subject (candle-light feel)
fgcol[..., 0] = np.clip(fgcol[..., 0] * 1.04 + 4, 0, 255)
fgcol[..., 2] = np.clip(fgcol[..., 2] * 0.96, 0, 255)

# 3) festive background
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cx, cy = W * 0.5, H * 0.36
r = np.sqrt(((xx - cx) / W) ** 2 + ((yy - cy) / H) ** 2)
t = np.clip(r / 0.75, 0, 1)[..., None]
c_in, c_out = np.array([30, 78, 54], np.float32), np.array([6, 26, 18], np.float32)
back = c_in * (1 - t) + c_out * t

layer = Image.new('RGB', (W, H), (0, 0, 0))
dr = ImageDraw.Draw(layer)
COLS = [(255, 200, 100), (255, 214, 140), (255, 180, 80), (220, 40, 50), (200, 30, 45), (255, 240, 210)]
for _ in range(60):                                   # bokeh lights
    x, y = random.uniform(0, W), random.uniform(0, H * 0.95)
    s = random.uniform(W * 0.015, W * 0.07)
    col = random.choice(COLS)
    k = random.uniform(.35, .9)
    dr.ellipse([x - s, y - s, x + s, y + s], fill=tuple(int(c * k) for c in col))
layer = layer.filter(ImageFilter.GaussianBlur(W * 0.012))
L = np.asarray(layer).astype(np.float32) * 0.9
back = 255 - (255 - back) * (255 - L) / 255          # screen blend keeps gold gold and red red

halo = Image.new('L', (W, H), 0)                      # warm glow behind the head
ImageDraw.Draw(halo).ellipse([W * 0.12, H * 0.02, W * 0.88, H * 0.62], fill=255)
halo = np.asarray(halo.filter(ImageFilter.GaussianBlur(W * 0.09))).astype(np.float32)[..., None] / 255.0
back = back + halo * np.array([110, 75, 30], np.float32) * 0.35

snow = Image.new('L', (W, H), 0)                      # soft snowflakes
sd = ImageDraw.Draw(snow)
for _ in range(260):
    x, y, s = random.uniform(0, W), random.uniform(0, H), random.uniform(1.5, 6)
    sd.ellipse([x - s, y - s, x + s, y + s], fill=int(random.uniform(120, 255)))
snow = np.asarray(snow.filter(ImageFilter.GaussianBlur(1.4))).astype(np.float32)[..., None] / 255.0
back = back * (1 - snow * .8) + 255 * snow * .8
back = np.clip(back, 0, 255)

comp = fgcol * A + back * (1 - A)

# soft rim light where the subject meets the background (ties them together)
edge = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(6))) / 255.0
rim = np.clip((edge - alpha) * 1.4, 0, 1)[..., None]
comp = np.clip(comp + rim * np.array([255, 214, 140], np.float32) * 0.10, 0, 255)

# vignette
v = np.clip(1 - (np.sqrt(((xx - W / 2) / W) ** 2 + ((yy - H * 0.4) / H) ** 2) - 0.35) * 0.9, 0.55, 1)[..., None]
comp = comp * v

result = Image.fromarray(comp.astype(np.uint8), 'RGB')
if preview:
    result.save(preview)

# 4) square crop for the round frame: face high in the circle, tie still visible
size = int(W * 0.94)
left = int(W / 2 - size / 2)
top = int(H * 0.03)
sq = result.crop((left, top, left + size, top + size)).resize((800, 800), Image.LANCZOS)
sq.save(out, quality=90, optimize=True)
print('saved', out, sq.size)
