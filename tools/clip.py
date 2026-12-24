# Joins the frames of tools/clip.mjs into one animated WebP: python clip.py <frames dir> <out.webp> [width] [frames per second] [quality] [trim]
import json, os, sys
from PIL import Image
d, out = sys.argv[1:3]; w = int(sys.argv[3]) if len(sys.argv) > 3 else 800; fps = float(sys.argv[4]) if len(sys.argv) > 4 else 15; q = int(sys.argv[5]) if len(sys.argv) > 5 else 62
cut = float(sys.argv[6]) if len(sys.argv) > 6 else 0  # share of the height to trim at the top and the bottom
t = json.load(open(os.path.join(d, 'times.json'))); n = max(2, int(t[-1] * fps)); j = 0; im = []
for k in range(n):
    while j + 1 < len(t) and t[j + 1] <= k / fps + 1e-4: j += 1
    f = Image.open(os.path.join(d, '%04d.jpg' % (j + 1))).convert('RGB'); h = f.height; f = f.crop((0, round(h * cut), f.width, round(h * (1 - cut)))); im.append(f.resize((w, round(f.height * w / f.width)), Image.LANCZOS))
im[0].save(out, save_all=True, append_images=im[1:], duration=round(1000 / fps), loop=0, quality=q, method=4)
print(out, len(im), 'frames', os.path.getsize(out) // 1024, 'KB')
