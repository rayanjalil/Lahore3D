"""Texture layers for people: skins (head, hands, feet, eyes), hair, ready-made garments, woven fabrics and trims.
usage: textures.py <raw> <public/assets/people>"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, zoom
from mh import *

R, OUT = Path(sys.argv[1]), Path(sys.argv[2]); X = R / "mhpack/x"; N = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, None) ** (1 / 2.4) - .055)
# source rectangle in the 2048 skin sheet -> place in the 1024 layer
RECT = dict(face=((1308, 366, 2042, 1752), (0, 0), .70), neck=((470, 45, 1090, 362), (520, 0), .42), handR=((735, 1640, 1140, 2030), (520, 140), .5), handL=((1163, 1640, 1570, 2030), (728, 140), .5),
            footR=((42, 1698, 396, 2032), (520, 342), .45), footL=((401, 1698, 755, 2032), (684, 342), .45), mouth=((1548, 1762, 1897, 2028), (846, 342), .3), socket=((20, 745, 314, 932), (846, 426), .35),
            armR=((14, 204, 540, 567), (520, 500), .4), armL=((1020, 204, 1544, 567), (736, 500), .4), shinR=((256, 1431, 556, 1689), (520, 650), .3), shinL=((1001, 1431, 1302, 1689), (616, 650), .3))
EXTRA = dict(eye=(720, 660, 120, 120), brow=(520, 800, 256, 96), lash=(520, 904, 256, 100), teeth=(850, 660, 120, 120))

def uvmap(uv, face_uv=None):
    """sheet uv (v up) -> layer uv (v down), by the rectangle that holds the whole face"""
    f = face_uv if face_uv is not None else uv; px = np.stack([f[:, 0] * 2048, (1 - f[:, 1]) * 2048], 1); m = np.stack([uv[:, 0] * 2048, (1 - uv[:, 1]) * 2048], 1)
    for k, ((x0, y0, x1, y1), (dx, dy), s) in RECT.items():
        if (px[:, 0] >= x0 - 1).all() and (px[:, 0] <= x1 + 1).all() and (px[:, 1] >= y0 - 1).all() and (px[:, 1] <= y1 + 1).all(): return k, np.stack([(m[:, 0] - x0) * s + dx, (m[:, 1] - y0) * s + dy], 1) / N
    return None, None

def posmap(H, V):
    """3D rest position for every texel of the face part of a skin layer"""
    P = np.full((N, N, 3), np.nan, np.float32)
    for f, t, g in zip(H.obj.f, H.obj.ft, H.obj.g):
        if g != "body": continue
        k, uv = uvmap(H.obj.vt[t])
        if k not in ("face", "neck"): continue
        for a in range(1, len(f) - 1):
            q = uv[[0, a, a + 1]] * N; p = V[[f[0], f[a], f[a + 1]]]; x0, y0 = np.floor(q.min(0) - 1).astype(int); x1, y1 = np.ceil(q.max(0) + 1).astype(int); X_, Y_ = np.meshgrid(np.arange(max(0, x0), min(N, x1 + 1)), np.arange(max(0, y0), min(N, y1 + 1)))
            d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
            if abs(d) < 1e-6: continue
            X2, Y2 = X_ + .5, Y_ + .5; b = ((X2 - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y2 - q[0, 1])) / d; c = ((q[1, 0] - q[0, 0]) * (Y2 - q[0, 1]) - (X2 - q[0, 0]) * (q[1, 1] - q[0, 1])) / d; e = .7 / max(1, np.sqrt(abs(d))); ok = (b >= -e) & (c >= -e) & (b + c <= 1 + e)
            P[Y_[ok], X_[ok]] = (p[0] + (p[1] - p[0]) * b[ok][:, None] + (p[2] - p[0]) * c[ok][:, None])
    return P
ss = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

def noise(seed, sx, sy, n=N):
    r = np.random.default_rng(seed).standard_normal((n, n)); f = np.fft.fft2(r); u = np.fft.fftfreq(n)[:, None] * n; v = np.fft.fftfreq(n)[None] * n; f *= np.exp(-.5 * ((u * sy / n * 2 * np.pi) ** 2 + (v * sx / n * 2 * np.pi) ** 2)); a = np.real(np.fft.ifft2(f)); return a / a.std()  # periodic
def strands(seed, along):
    """short hair strokes, along = 0 horizontal / 1 vertical in texture space"""
    a = noise(seed, 7 if along == 0 else .8, .8 if along == 0 else 7); b = noise(seed + 1, 5, .9) if along == 0 else noise(seed + 1, .9, 5); return np.clip(.5 + .33 * a + .2 * b, 0, 1)

def skin(H, P, src, tone, sat, beard, stache, hair, scalp, recede, out, seed, brow="eyebrow001", kohl=0., blush=0.):
    im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255; L = lin(im); face = L[700:1350, 1700:1900].reshape(-1, 3); ref = np.median(face, 0); t = lin(np.array(tone) / 255.)
    # carry the painted light and dark detail over to the wanted skin tone
    y = L / ref; lum = (y * [.3, .59, .11]).sum(2, keepdims=True); K = t * np.clip(lum, 0, 1.6) ** 1.06 * np.clip(y / np.maximum(lum, .02), .55, 1.7) ** sat; K = np.clip(K, 0, 1); sh = Image.fromarray((srgb(K) * 255).astype(np.uint8)); A = Image.new("RGBA", (N, N), tuple(int(v) for v in tone) + (255,))
    for k, ((x0, y0, x1, y1), (dx, dy), s) in RECT.items(): c = sh.crop((x0, y0, x1, y1)).resize((round((x1 - x0) * s), round((y1 - y0) * s)), Image.LANCZOS); A.paste(c, (dx, dy))
    a = np.asarray(A).astype(np.float32) / 255; a = a.copy(); ok = np.isfinite(P[..., 0]); p = np.nan_to_num(P); x, yy, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; hc = np.array(hair) / 255.
    n1 = noise(seed, 14, 14); sv, sh_ = strands(seed + 3, 1), strands(seed + 7, 0)
    # hairline: above the ears, round the temples, over the forehead
    hl = np.interp(z, [-1.2, -.35, .05, .32, .62, .78, 1.0, 1.2, 1.7], [6.35, 6.62, 6.85, 7.38, 7.34, 7.62, 7.86, 8.02 + recede, 8.08 + recede]) + n1 * .025; m = ss(-.07, .08, yy - hl) * ok * scalp; k = np.clip(m * (.62 + .5 * sv), 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + hc * (.75 + .5 * sh_[..., None]) * k
    if beard or stache:
        top = np.interp(z, [.3, .55, .8, 1.1, 1.35, 1.6], [7.1, 7.15, 6.98, 6.78, 6.72, 6.70]); jaw = ss(-.02, .13, top - yy + n1 * .02) * ss(6.0, 6.24, yy + .12 * (z > .9)) * ss(.34, .56, z); lips = ss(.75, 1.15, np.hypot(x / .27, (yy - 6.60) / .105)); chin = jaw * lips
        mo = ss(.44, .33, x) * ss(6.64, 6.69, yy + .10 * x) * ss(6.96, 6.86, yy + .30 * x) * ss(1.15, 1.3, z); m = np.maximum(chin * beard, mo * stache) * ok; m *= np.clip(.55 + .75 * sh_, 0, 1.1); k = np.clip(m, 0, .97)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + hc * (.7 + .6 * sv[..., None]) * k
    if kohl: e = np.exp(-(((x - .315) / .16) ** 2 + ((yy - 7.27) / .055) ** 2)) * (z > .9) * ok * kohl; a[..., :3] *= (1 - .75 * e)[..., None]
    if blush: e = np.exp(-(((x - .45) / .2) ** 2 + ((yy - 6.93) / .16) ** 2)) * (z > .7) * ok * blush; a[..., :3] = a[..., :3] * (1 - .3 * e[..., None]) + np.array([.72, .30, .26]) * .3 * e[..., None]
    A = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); w = lambda k: EXTRA[k]
    def put(path, k, tint=None, gain=1.):
        i = Image.open(path).convert("RGBA").resize((w(k)[2], w(k)[3]), Image.LANCZOS); q = np.asarray(i).astype(np.float32)
        if tint is not None: q[..., :3] = np.array(tint)
        q[..., 3] = np.clip(q[..., 3] * gain, 0, 255); A.paste(Image.fromarray(q.astype(np.uint8)), (w(k)[0], w(k)[1]))
    put(X / "eyes/materials/brown_eye.png", "eye"); put(X / f"eyebrows/{brow}/{brow}.png", "brow", hair, 1.25); put(X / "eyelashes/eyelashes01/eyelashes01.png", "lash", (18, 13, 11), 1.2); put(X / "teeth/teeth_base/teeth.png", "teeth"); A.save(OUT / f"{out}.webp", quality=88, method=6, exact=True); print(out, (OUT / f"{out}.webp").stat().st_size >> 10, "KB", flush=True); return A

def sheet(items, out, q=86):
    """several garment textures on one layer; grey ones are normalised so the game can dye them"""
    A = Image.new("RGBA", (N, N), (128, 128, 128, 0))
    for path, (x, y, w, h), dye in items:
        i = Image.open(path).convert("RGBA").resize((w, h), Image.LANCZOS); a = np.asarray(i).astype(np.float32) / 255
        if dye:
            l = lin(a[..., :3]) @ np.array([.3, .59, .11]); o = a[..., 3] > .5; m = np.percentile(l[o], 60); l = np.clip(l / m * .78, 0, 1.0) ** dye; a = np.dstack([srgb(l)] * 3 + [a[..., 3]])
        A.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), (x, y))
    A.save(OUT / f"{out}.webp", quality=q, method=6, exact=True); print(out, (OUT / f"{out}.webp").stat().st_size >> 10, "KB", flush=True)

def fabrics():
    """one square metre of cloth per layer: red = shade (weave, soft hanging folds), green = print mask, blue = second print colour"""
    n = N; y, x = np.mgrid[0:n, 0:n]; weave = .5 + .5 * np.sin(x * np.pi) * np.sin(y * np.pi); th = .5 * noise(1, .7, 26) + .5 * noise(2, 26, .7); fold = noise(3, 34, 190); f2 = noise(4, 16, 120); f3 = noise(5, 60, 40)
    ridge = lambda a: 1 - 2 * np.abs(np.tanh(a * .8)); shade = .80 + .010 * th + .040 * ridge(fold) + .020 * ridge(f2) + .022 * f3; base = np.clip(shade, 0, 1)
    def motif(d, cx, cy, r, k, rot=0, fill=(255, 0)):
        for a in range(k): t = rot + a * 2 * np.pi / k; px, py = cx + np.cos(t) * r * .62, cy + np.sin(t) * r * .62; e = Image.new("L", (int(r * 1.3), int(r * .62)), 0); ImageDraw.Draw(e).ellipse((0, 0, e.width - 1, e.height - 1), fill=255); e = e.rotate(-np.degrees(t), expand=True); d.paste(255, (int(px - e.width / 2), int(py - e.height / 2)), e)
    def tile(draw):
        g = Image.new("L", (3 * n, 3 * n), 0); b = Image.new("L", (3 * n, 3 * n), 0); draw(g, b); return [np.asarray(i.filter(ImageFilter.GaussianBlur(.7)).crop((n, n, 2 * n, 2 * n))).astype(np.float32) / 255 for i in (g, b)]
    def buti(g, b):
        for j in range(-1, 26):
            for i in range(-1, 26): cx, cy = i * 128 + (64 if j % 2 else 0), j * 128; motif(g, cx, cy, 20, 6, .3 * (j % 2)); ImageDraw.Draw(b).ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=255); ImageDraw.Draw(g).line((cx, cy + 22, cx + 8, cy + 44), fill=255, width=4); ImageDraw.Draw(b).ellipse((cx + 6, cy + 38, cx + 22, cy + 48), fill=255)
    def floral(g, b):
        r = np.random.default_rng(8); L = [(r.uniform(0, n), r.uniform(0, n), r.uniform(46, 96), r.integers(5, 9), r.uniform(0, 6)) for _ in range(26)]; S_ = [(r.uniform(0, n), r.uniform(0, n), r.uniform(12, 26), r.uniform(0, 3.1)) for _ in range(150)]
        for oy in range(3):
            for ox in range(3):
                for cx, cy, q, a in S_: e = Image.new("L", (int(q * 2.4), int(q * .9)), 0); ImageDraw.Draw(e).ellipse((0, 0, e.width - 1, e.height - 1), fill=255); e = e.rotate(np.degrees(a), expand=True); b.paste(255, (int(cx + ox * n), int(cy + oy * n)), e)
                for cx, cy, q, k, a in L: X0, Y0 = cx + ox * n, cy + oy * n; ImageDraw.Draw(b).ellipse((X0 - q, Y0 - q, X0 + q, Y0 + q), fill=0); motif(g, X0, Y0, q, k, a); motif(b, X0, Y0, q * .5, k, a + .4); ImageDraw.Draw(g).ellipse((X0 - q * .16, Y0 - q * .16, X0 + q * .16, Y0 + q * .16), fill=0)
    def ajrak(g, b):
        dg, db = ImageDraw.Draw(g), ImageDraw.Draw(b)
        for j in range(0, 24):
            for i in range(0, 24):
                cx, cy = i * 128 + 64, j * 128 + 64
                if (i + j) % 2: dg.polygon([(cx, cy - 56), (cx + 56, cy), (cx, cy + 56), (cx - 56, cy)], fill=255); dg.polygon([(cx, cy - 34), (cx + 34, cy), (cx, cy + 34), (cx - 34, cy)], fill=0); motif(b, cx, cy, 24, 8)
                else: motif(g, cx, cy, 38, 8); db.ellipse((cx - 9, cy - 9, cx + 9, cy + 9), fill=255)
        for j in range(0, 25): dg.line((0, j * 128, 3 * n, j * 128), fill=255, width=5); dg.line((j * 128, 0, j * 128, 3 * n), fill=255, width=5)
    for k, d in dict(plain=None, buti=buti, floral=floral, ajrak=ajrak).items():
        g, b = tile(d) if d else (np.zeros((n, n)), np.zeros((n, n))); Image.fromarray((np.dstack([base, g, b]) * 255).astype(np.uint8)).save(OUT / f"fab_{k}.webp", quality=84, method=6); print("fab", k, (OUT / f"fab_{k}.webp").stat().st_size >> 10, "KB", flush=True)

def trims():
    """eight embroidered bands, 0.5 m wide, tiling sideways. alpha = where thread is"""
    A = np.zeros((N, N, 4), np.uint8)
    for row in range(8):
        im = Image.new("RGBA", (N * 2, 256), (0, 0, 0, 0)); d = ImageDraw.Draw(im); g1, g2 = [((214, 170, 74), (246, 226, 170)), ((228, 228, 222), (180, 180, 178)), ((190, 40, 50), (240, 190, 80)), ((30, 110, 90), (235, 205, 120)), ((240, 236, 225), (214, 170, 74)), ((60, 50, 130), (220, 210, 240)), ((205, 90, 40), (250, 220, 140)), ((25, 25, 28), (212, 176, 90))][row]; p = [128, 64, 128, 256, 64, 128, 256, 128][row]
        d.rectangle((0, 8, N * 2, 18), fill=g1 + (255,)); d.rectangle((0, 236, N * 2, 248), fill=g1 + (255,)); d.rectangle((0, 28, N * 2, 33), fill=g2 + (255,))
        for i in range(-1, N * 2 // p + 1):
            cx = i * p + p // 2
            if row % 4 == 0: [d.ellipse((cx + np.cos(a) * 34 - 20, 130 + np.sin(a) * 34 - 20, cx + np.cos(a) * 34 + 20, 130 + np.sin(a) * 34 + 20), fill=g1 + (255,)) for a in np.arange(0, 6.2, 1.0472)]; d.ellipse((cx - 16, 114, cx + 16, 146), fill=g2 + (255,))
            elif row % 4 == 1: d.polygon([(cx, 50), (cx + p // 2, 130), (cx, 210), (cx - p // 2, 130)], outline=g1 + (255,), width=9); d.ellipse((cx - 11, 119, cx + 11, 141), fill=g2 + (255,))
            elif row % 4 == 2: d.polygon([(cx - p // 2, 226), (cx, 60), (cx + p // 2, 226)], outline=g2 + (255,), width=8); d.polygon([(cx - 22, 214), (cx, 130), (cx + 22, 214)], fill=g1 + (255,))
            else: d.arc((cx - p // 2, 60, cx + p // 2, 220), 0, 180, fill=g1 + (255,), width=10); d.arc((cx - p, 60, cx, 220), 180, 360, fill=g1 + (255,), width=10); [d.ellipse((cx - p // 4 + u - 13, 120, cx - p // 4 + u + 13, 146), fill=g2 + (255,)) for u in (0, p // 2)]
        s = im.crop((0, 0, N, 256)).resize((N, 128), Image.LANCZOS); a = np.asarray(s).copy(); t = .85 + .15 * np.sin(np.arange(N) * 1.7)[None, :, None]; a[..., :3] = np.clip(a[..., :3] * t, 0, 255); A[row * 128:row * 128 + 128] = a
    Image.fromarray(A).save(OUT / "trims.webp", quality=88, method=6, exact=True); print("trims", (OUT / "trims.webp").stat().st_size >> 10, "KB")

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True); H = Human(R / "mh"); P = posmap(H, H.base); S = X / "skins"; only = sys.argv[3:]; want = lambda n: not only or n in only
    BK, WH, SLT = (24, 19, 17), (196, 192, 186), (70, 64, 60); T = dict(
        m1=("young_caucasian_male2/young_lightskinned_male_diffuse2.png", (186, 136, 102), .9, .10, .16, BK, .96, 0, "eyebrow012"), m2=("middleage_caucasian_male/middleage_lightskinned_male_diffuse.png", (168, 116, 84), .9, .22, 1.0, BK, .96, .06, "eyebrow001"),
        m3=("middleage_caucasian_male/middleage_lightskinned_male_diffuse.png", (176, 126, 92), .85, 1.0, .92, BK, .96, .04, "eyebrow001"), mo=("old_caucasian_male/old_lightskinned_male_diffuse.png", (166, 118, 88), .85, 1.0, .9, WH, .5, .3, "eyebrow006"),
        f1=("young_caucasian_female2/young_lightskinned_female_diffuse2.png", (198, 148, 116), .95, 0, 0, BK, .96, 0, "eyebrow010", .8, .8), f2=("cutoff3d_indian_female_skin/indian_skin2e.png", (178, 126, 96), .7, 0, 0, BK, .96, 0, "eyebrow002", .3, .3),
        fo=("old_asian_female/old_lightskinned_female_diffuse2.png", (170, 122, 94), .8, 0, 0, SLT, .7, .05, "eyebrow010"))
    for i, (k, v) in enumerate(T.items()):
        if want(k): skin(H, P, S / v[0], *v[1:8], f"skin_{k}", 40 + i * 9, *v[8:])
    C, Hr = X / "clothes", X / "hair"; tex = lambda d: next(l.split(None, 1)[1].strip() for l in open(next(d.glob("*.mhmat")), errors="replace") if l.startswith("diffuseTexture")); T2 = lambda d: d / tex(d); q = lambda i: (i % 2 * 512, i // 2 * 512, 512, 512); e = lambda i, x, y: (x + i % 2 * 256, y + i // 2 * 256, 256, 256)
    if want("hair"): sheet([(T2(Hr / n), q(i), .85) for i, n in enumerate(("short01", "short02", "short03", "short04"))], "hair_a", 90); sheet([(T2(Hr / n), q(i), .85) for i, n in enumerate(("long01", "ponytail01", "braid01", "cortu_short_messy_hair"))], "hair_b", 90)
    if want("cloth"):
        sheet([(T2(C / "elvs_male_shirt_untucked_bd1"), q(0), .8), (T2(C / "elvs_male_trouser"), q(1), .8), (T2(C / "elvs_jeans_straight_leg"), q(2), .7), (T2(C / "namuhekam_male_polo_shirt"), q(3), .8)], "cloth_a")
        sheet([(T2(C / "male_casualsuit03"), q(0), 0), (T2(C / "male_casualsuit05"), q(1), 0), (T2(C / "male_elegantsuit01"), q(2), 0), (T2(C / "elvs_charity_veil1"), q(3), .7)], "cloth_b")
        sheet([(T2(C / "female_casualsuit01"), q(0), 0), (T2(C / "male_casualsuit06"), q(1), 0)] + [(T2(C / n), e(i, 0, 512), 0) for i, n in enumerate(("dressupdoc_sandals1", "elvs_male_flip_flop_sandals1", "mindfront_shoes_oxford_male", "punkduck_comfortable_sneakers"))] + [(T2(C / n), e(i, 512, 512), 0) for i, n in enumerate(("shoes01", "shoes03", "shoes04"))], "cloth_c")
    if want("fab"): fabrics(); trims()
