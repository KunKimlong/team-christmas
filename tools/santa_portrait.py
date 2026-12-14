"""Santa portrait: Christmas background + Santa coat + Santa hat, drawn onto a white-background studio photo.
Usage: python santa_portrait.py <input> <output.jpg> [preview.png] [recipe.json]
Tuned for a head-and-shoulders passport-style photo (head centred, suit at the bottom).
Photos with a real (non-plain) background or a light coat need a recipe, see tools/recipes/*.json:
  grabcut   hints to cut the person out (source pixel coordinates)
  coat      "light" = recolour a white/light coat instead of a dark suit
  front     polygon that becomes the white fur front (shirt, tie, straps)
  keep      circles [x, y, r] / boxes [x0, y0, x1, y1] kept as in the photo (e.g. a stethoscope)
"""
import sys, math, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1], sys.argv[2]
preview = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != '-' else None
recipe = json.load(open(sys.argv[4], encoding='utf8')) if len(sys.argv) > 4 else {}
rng = np.random.default_rng(11)
random.seed(11)

im0 = Image.open(src).convert('RGB')
SC = 1.0
if im0.width < 900:                                   # small photos: enlarge first so the drawing stays smooth
    k = SC = 1400 / im0.width
    im0 = im0.resize((int(im0.width * k), int(im0.height * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 60, 2))
# studio background colour = what the top corners show (white, blue, grey ...)
a0 = np.asarray(im0).astype(np.float32)
BG = np.median(np.concatenate([a0[:8, :8].reshape(-1, 3), a0[:8, -8:].reshape(-1, 3)]), axis=0)
# give the hat room: extend the studio background above and beside the photo
PAD_T, PAD_S = int(im0.height * recipe.get('pad_top', 0.22)), int(im0.width * 0.18)
def P(x, y):                                          # recipe (source) coordinates -> canvas coordinates
    return (x * SC + PAD_S, y * SC + PAD_T)
im = Image.new('RGB', (im0.width + 2 * PAD_S, im0.height + PAD_T), tuple(int(c) for c in BG))
im.paste(im0, (PAD_S, PAD_T))
W, H = im.size
a = np.asarray(im).astype(np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
lum = a @ np.array([.299, .587, .114], np.float32)
mn, mx = a.min(axis=2), a.max(axis=2)

def blur(arr, r):
    return np.asarray(Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255

# ---------- 1) cut out the person ----------
if 'grabcut' in recipe:
    # real background: GrabCut from hints, then keep the largest piece and fill holes
    import cv2
    g = recipe['grabcut']
    src_bgr = np.ascontiguousarray(a0[..., ::-1]).astype(np.uint8)
    gm = np.full(src_bgr.shape[:2], cv2.GC_PR_BGD, np.uint8)
    sc = lambda pts: np.array([[int(x * SC), int(y * SC)] for x, y in pts])
    for x0, y0, x1, y1 in g.get('bg_rects', []): gm[int(y0 * SC):int(y1 * SC), int(x0 * SC):int(x1 * SC)] = cv2.GC_BGD
    for cx_, cy_, rx_, ry_ in g.get('fg_ellipses', []): cv2.ellipse(gm, (int(cx_ * SC), int(cy_ * SC)), (int(rx_ * SC), int(ry_ * SC)), 0, 0, 360, cv2.GC_PR_FGD, -1)
    if g.get('fg_poly'): cv2.fillPoly(gm, [sc(g['fg_poly'])], cv2.GC_PR_FGD)
    for cx_, cy_, rx_, ry_ in g.get('sure_fg_ellipses', []): cv2.ellipse(gm, (int(cx_ * SC), int(cy_ * SC)), (int(rx_ * SC), int(ry_ * SC)), 0, 0, 360, cv2.GC_FGD, -1)
    for x0, y0, x1, y1 in g.get('sure_fg_rects', []): gm[int(y0 * SC):int(y1 * SC), int(x0 * SC):int(x1 * SC)] = cv2.GC_FGD
    cv2.grabCut(src_bgr, gm, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    fg = np.where((gm == cv2.GC_FGD) | (gm == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    if g.get('clip_poly'):
        clip = np.zeros_like(fg); cv2.fillPoly(clip, [sc(g['clip_poly'])], 255); fg &= clip
    n_, lab, st, _ = cv2.connectedComponentsWithStats(fg)
    fg = np.where(lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
    holes = fg.copy(); ff = np.zeros((holes.shape[0] + 2, holes.shape[1] + 2), np.uint8)
    cv2.floodFill(holes, ff, (0, 0), 255)
    fg |= ~holes                                       # fill enclosed gaps (e.g. between glasses and hair)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    fg = cv2.erode(fg, np.ones((3, 3), np.uint8))
    canvas = np.zeros((H, W), np.uint8); canvas[PAD_T:PAD_T + fg.shape[0], PAD_S:PAD_S + fg.shape[1]] = fg
    alpha = blur(canvas.astype(np.float32) / 255, 1.6)
    A = alpha[..., None]
    person = a.copy()
else:
    dist_bg = np.sqrt(((a - BG) ** 2).sum(axis=2))
    white = (dist_bg < 38).astype(np.uint8) * 255
    m = Image.fromarray(white, 'L').copy()
    for seed in [(0, 0), (W - 1, 0), (0, H // 3), (W - 1, H // 3), (W // 2, 0), (W // 4, 0), (3 * W // 4, 0)]:
        if m.getpixel(seed) == 255:
            ImageDraw.floodfill(m, seed, 128)
    bg = np.asarray(m) == 128
    fg_img = Image.fromarray((~bg * 255).astype(np.uint8), 'L')
    inner = np.asarray(fg_img.filter(ImageFilter.MinFilter(5))) > 0
    outer = np.asarray(fg_img.filter(ImageFilter.MaxFilter(9))) > 0
    band = outer & ~inner
    alpha = np.where(inner, 1.0, 0.0)
    alpha = np.where(band, np.clip((dist_bg - 12) / 70.0, 0, 1), alpha)
    alpha = blur(alpha, 1.2)
    A = alpha[..., None]
    person = np.clip(np.where(A > 0.02, (a - (1 - A) * BG) / np.maximum(A, 0.02), a), 0, 255)

# ---------- 2) Santa coat: recolour the jacket red, shirt + tie become white fur ----------
neck_line = PAD_T + im0.height * 0.585
skin = (a[..., 0] > a[..., 2] + 18) & (lum > 60)
keep = np.zeros((H, W), bool)
km = Image.new('L', (W, H), 0); kd = ImageDraw.Draw(km)
for x, y, r_ in recipe.get('keep', {}).get('circles', []):
    (X, Y), R = P(x, y), r_ * SC; kd.ellipse([X - R, Y - R, X + R, Y + R], fill=255)
for x0, y0, x1, y1 in recipe.get('keep', {}).get('boxes', []):
    X0, Y0 = P(x0, y0); X1, Y1 = P(x1, y1)
    box = np.zeros((H, W), bool); box[int(Y0):int(Y1), int(X0):int(X1)] = True
    detail = np.abs(lum - blur(lum / 255, 6) * 255) > 9            # thin metal parts stand out from the smooth coat
    keep |= box & detail & (lum < 190) & ((mx - mn) < 30)     # grey metal only, not the white coat around it
keep |= np.asarray(km) > 0
if recipe.get('coat') == 'light':
    fp = Image.new('L', (W, H), 0)
    ImageDraw.Draw(fp).polygon([P(x, y) for x, y in recipe['front']], fill=255)
    front = (np.asarray(fp) > 0) & (alpha > 0.5) & ~skin
    body_zone = yy > PAD_T + recipe.get('body_top', im0.height * 0.53) * SC
    # stethoscope tubes stay as they are: long dark pieces, away from the fur front
    import cv2
    near_front = np.asarray(Image.fromarray((front * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(45))) > 0
    dark = ((lum < 95) & body_zone & (alpha > 0.5) & ~near_front).astype(np.uint8)
    n_, lab, st, _ = cv2.connectedComponentsWithStats(dark)
    big = np.zeros(n_, bool); big[1:] = st[1:, cv2.CC_STAT_AREA] > 1500 * SC * SC
    keep |= big[lab]
    keep = np.asarray(Image.fromarray((keep * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(3))) > 0
    suit = body_zone & (alpha > 0.5) & ~front & ~skin & ~keep
    shade = np.clip((lum - 120) / 135.0, 0, 1)
    red_dark, red_light = np.array([105, 8, 20], np.float32), np.array([222, 36, 50], np.float32)
    red = red_dark + (red_light - red_dark) * shade[..., None] ** 1.6
    suit_f = blur(suit.astype(np.float32), 1.2)[..., None]
    person = person * (1 - suit_f) + red * suit_f
    grown = np.asarray(Image.fromarray((front * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(31))) > 0
    front_trim = front | (grown & suit)
else:
    body_zone = yy > PAD_T + im0.height * 0.56                                   # below the chin
    suit = body_zone & (lum < 95) & ((mx - mn) < 45) & (alpha > 0.5)
    suit = blur(suit.astype(np.float32), 2) > 0.5
    shade = np.clip((lum - 8) / 70.0, 0, 1)                     # keep the folds of the jacket
    red_dark, red_light = np.array([110, 8, 20], np.float32), np.array([215, 32, 45], np.float32)
    red = red_dark + (red_light - red_dark) * shade[..., None] ** 0.8
    suit_f = blur(suit.astype(np.float32), 1.5)[..., None]
    person = person * (1 - suit_f) + red * suit_f

    # white fur front: everything in the V of the coat (shirt, collar, tie) plus a trim along the coat edge
    neck_line = PAD_T + im0.height * 0.585
    v_zone = body_zone & (yy > neck_line) & (alpha > 0.5) & ~suit
    v_zone = blur(v_zone.astype(np.float32), 2) > 0.5
    # fur = the shirt/tie V, plus a trim that grows only into the red coat (never over the neck skin)
    grown = np.asarray(Image.fromarray((v_zone * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(41))) > 0
    skin = (a[..., 0] > a[..., 2] + 25) & (lum > 110)
    trim = (v_zone & ~skin) | (grown & suit)
    front_trim = trim.copy()

# ---------- 3) Christmas background ----------
cx, cy = W * 0.5, PAD_T + im0.height * 0.36
r = np.sqrt(((xx - cx) / W) ** 2 + ((yy - cy) / H) ** 2)
t = np.clip(r / 0.75, 0, 1)[..., None]
back = np.array([30, 78, 54], np.float32) * (1 - t) + np.array([6, 26, 18], np.float32) * t
layer = Image.new('RGB', (W, H), (0, 0, 0))
dr = ImageDraw.Draw(layer)
for _ in range(60):
    x, y = random.uniform(0, W), random.uniform(0, H * 0.95)
    s = random.uniform(W * 0.015, W * 0.07)
    col = random.choice([(255, 200, 100), (255, 214, 140), (255, 180, 80), (220, 40, 50), (200, 30, 45), (255, 240, 210)])
    k = random.uniform(.35, .9)
    dr.ellipse([x - s, y - s, x + s, y + s], fill=tuple(int(c * k) for c in col))
L = np.asarray(layer.filter(ImageFilter.GaussianBlur(W * 0.012))).astype(np.float32) * 0.9
back = 255 - (255 - back) * (255 - L) / 255
halo = Image.new('L', (W, H), 0)
ImageDraw.Draw(halo).ellipse([W * 0.12, H * 0.02, W * 0.88, H * 0.62], fill=255)
back = back + blur(np.asarray(halo, np.float32) / 255, W * 0.09)[..., None] * np.array([110, 75, 30], np.float32) * 0.35
snow = Image.new('L', (W, H), 0)
sd = ImageDraw.Draw(snow)
for _ in range(260):
    x, y, s = random.uniform(0, W), random.uniform(0, H), random.uniform(1.5, 6)
    sd.ellipse([x - s, y - s, x + s, y + s], fill=int(random.uniform(120, 255)))
sn = np.asarray(snow.filter(ImageFilter.GaussianBlur(1.4))).astype(np.float32)[..., None] / 255
back = np.clip(back * (1 - sn * .8) + 255 * sn * .8, 0, 255)

comp = person * A + back * (1 - A)

# ---------- 4) Santa hat ----------
def bezier(p0, p1, p2, n=60):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]) for t in np.linspace(0, 1, n)]

# head geometry (from the hair outline)
hair = (alpha > 0.5) & (yy < PAD_T + im0.height * 0.40) & (lum < 110)
rows = np.where(hair.any(axis=1))[0]
top_y = rows.min()
band_y = top_y + (PAD_T + im0.height * 0.40 - top_y) * 0.42                  # where the fur band sits on the head
cols = np.where(hair[int(band_y)])[0]
hl, hr = cols.min(), cols.max()
hw = hr - hl
L_, R_ = hl - hw * 0.07, hr + hw * 0.07                      # band a little wider than the head

# red cone: rises from the band and flops over to the right with a pom-pom
tip = (R_ + hw * 0.06, top_y + hw * 0.20)
cone = bezier((L_ + hw * 0.02, band_y), (L_ + hw * 0.18, top_y - hw * 0.58), (tip[0], tip[1]))
cone += bezier((tip[0], tip[1]), (R_ - hw * 0.05, top_y - hw * 0.12), (R_ - hw * 0.02, band_y))[1:]
cone_m = Image.new('L', (W, H), 0)
ImageDraw.Draw(cone_m).polygon(cone, fill=255)
cone_m = np.asarray(cone_m.filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255
# shading: light from the upper left, darker to the right and inside the fold
u = np.clip((xx - L_) / (R_ - L_ + hw * 0.2), 0, 1)
v = np.clip((band_y - yy) / (band_y - top_y + hw * 0.5), 0, 1)
lightness = 1.05 - 0.45 * u ** 1.3 + 0.12 * np.sin(u * math.pi) - 0.15 * v * u
fold = blur(((np.abs((xx - L_) / hw - 0.45 - (band_y - yy) / hw * 0.35) < 0.03) & (cone_m > 0)).astype(np.float32), 18)
velvet = (blur(rng.random((H, W)).astype(np.float32), 1.2) - .5) * 0.18
hat_red = np.array([205, 22, 38], np.float32)[None, None] * np.clip(lightness - fold * 0.35 + velvet, 0.35, 1.2)[..., None]
comp = comp * (1 - cone_m[..., None]) + np.clip(hat_red, 0, 255) * cone_m[..., None]

def fluffy(mask_img, n, r_lo, r_hi, outline):
    """Add small bumps along an outline so fur looks fluffy."""
    d = ImageDraw.Draw(mask_img)
    for _ in range(n):
        x, y = random.choice(outline)
        s = random.uniform(r_lo, r_hi)
        d.ellipse([x - s, y - s, x + s, y + s], fill=255)
    return mask_img

def paint_fur(comp, mask_img, seed_shift, shadow_side='bottom'):
    fm = np.asarray(mask_img.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32) / 255
    n1 = blur(rng.random((H, W)).astype(np.float32), 1.4)
    n2 = blur(rng.random((H, W)).astype(np.float32), 4)
    n3 = blur(rng.random((H, W)).astype(np.float32), 12)
    bump = (n2 - blur(n2, 3)) * 6                            # small clumps catch the light
    ys = np.where(fm.any(axis=1))[0]
    y0, y1 = (ys.min(), ys.max()) if len(ys) else (0, 1)
    grad = np.clip((yy - y0) / max(1, y1 - y0), 0, 1)
    occl = blur(fm, 14)                                      # darker near the edges, like real fluff
    tone = 246 - grad * 30 + (n1 - .5) * 55 + (n3 - .5) * 35 + bump * 60
    tone = tone * (0.80 + 0.20 * np.clip(occl * 1.6, 0, 1))
    rgb = np.stack([tone, tone - 1, tone - 6], -1)
    return comp * (1 - fm[..., None]) + np.clip(rgb, 0, 255) * fm[..., None]

def outline_of(mask_bool, k=60000):
    er = np.asarray(Image.fromarray((mask_bool * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(3))) > 0
    ys, xs = np.where(mask_bool & ~er)
    if len(xs) > k:
        idx = rng.choice(len(xs), k, replace=False); xs, ys = xs[idx], ys[idx]
    return list(zip(xs.tolist(), ys.tolist()))

# coat front fur (fluffy edges + chin shadow)
fm_img = Image.fromarray((front_trim * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(5))
fm_img = fluffy(fm_img, 1400, 4, 11, outline_of(np.asarray(fm_img) > 0))
fm_img = Image.fromarray((np.asarray(fm_img) * (alpha > 0.5)).astype(np.uint8), 'L')
comp = paint_fur(comp, fm_img, 3)
fy = np.where((np.asarray(fm_img) > 0).any(axis=1))[0]
if len(fy):
    chin = np.clip(1 - (yy - fy.min()) / (H * 0.035), 0, 1) * (np.asarray(fm_img, np.float32) / 255)
    comp = comp * (1 - blur(chin, 6)[..., None] * 0.35)

# parts of the photo that stay on top of the costume (e.g. stethoscope)
if keep.any():
    K = blur((keep & (alpha > 0.5)).astype(np.float32), 1.0)[..., None]
    comp = comp * (1 - K) + a * K

# fur band (follows the curve of the head)
bh = hw * 0.17
band_top = bezier((L_, band_y - bh * 0.15), ((L_ + R_) / 2, band_y - bh * 1.35), (R_, band_y - bh * 0.15))
band_bot = bezier((R_, band_y + bh * 0.85), ((L_ + R_) / 2, band_y - bh * 0.35), (L_, band_y + bh * 0.85))
band_poly = band_top + band_bot
bm = Image.new('L', (W, H), 0)
ImageDraw.Draw(bm).polygon(band_poly, fill=255)
bm = fluffy(bm, 520, bh * 0.10, bh * 0.22, band_poly)
# soft shadow of the band on the forehead
sh = np.asarray(bm.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
sh = np.roll(sh, int(bh * 0.25), axis=0) * (1 - np.asarray(bm, np.float32) / 255)
comp = comp * (1 - sh[..., None] * 0.45)
comp = paint_fur(comp, bm, 1)

# pom-pom at the tip
pr = hw * 0.13
pm = Image.new('L', (W, H), 0)
ImageDraw.Draw(pm).ellipse([tip[0] - pr, tip[1] - pr, tip[0] + pr, tip[1] + pr], fill=255)
circle = [(tip[0] + pr * math.cos(t), tip[1] + pr * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 80)]
pm = fluffy(pm, 260, pr * 0.12, pr * 0.25, circle)
comp = paint_fur(comp, pm, 2)

# ---------- 5) finish ----------
v = np.clip(1 - (np.sqrt(((xx - W / 2) / W) ** 2 + ((yy - H * 0.4) / H) ** 2) - 0.35) * 0.9, 0.55, 1)[..., None]
comp = np.clip(comp * v, 0, 255)
result = Image.fromarray(comp.astype(np.uint8), 'RGB')
if preview:
    result.save(preview)

# square crop for the round frame: centred on the head, big enough to hold hat + pom-pom + collar
cone_top = min(pt[1] for pt in cone)
y_top, y_bot = cone_top - hw * 0.06, neck_line + hw * 0.5
cxc = (hl + hr) / 2 + hw * 0.05
size = y_bot - y_top
cyc = y_top + size / 2
need = math.hypot(tip[0] - cxc, tip[1] - cyc) + pr * 1.25          # pom-pom must sit inside the circle
size = int(max(size, 2 * need))
left, top = int(cxc - size / 2), int(cyc - size / 2)
left, top = max(0, min(left, W - size)), max(0, min(top, H - size))
sq = result.crop((left, top, left + size, top + size)).resize((800, 800), Image.LANCZOS)
sq.save(out, quality=90, optimize=True)
print('saved', out, 'head', int(hl), int(hr), 'top', int(top_y), 'band', int(band_y))
