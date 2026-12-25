# 從「人物」資料夾裁切 Q 版人物 → 去背 PNG（assets/mascot）＋ App 圖示
from PIL import Image, ImageDraw, ImageFilter
import os, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "人物"); OUT = os.path.join(ROOT, "assets", "mascot")
os.makedirs(OUT, exist_ok=True)
def find(key): return [f for f in glob.glob(os.path.join(SRC, "*")) if key in os.path.basename(f)][0]

def cut(im, box, name, h, thresh=70):
    c = im.crop(box).convert("RGB")
    w = max(1, round(c.width * h / c.height)); c = c.resize((w, h), Image.LANCZOS)
    edge = [c.getpixel((x, y)) for x in range(0, w, 3) for y in (1, h - 2)] + [c.getpixel((x, y)) for y in range(0, h, 3) for x in (1, w - 2)]
    bg = tuple(sorted(v[i] for v in edge)[len(edge) // 2] for i in range(3))
    p = Image.new("RGB", (w + 8, h + 8), bg); p.paste(c, (4, 4))
    M = (255, 0, 255)
    ImageDraw.floodfill(p, (0, 0), M, thresh=thresh)
    px = p.load()
    mask = Image.new("L", p.size, 0); mp = mask.load()
    for y in range(p.height):
        for x in range(p.width):
            if px[x, y] != M: mp[x, y] = 255
    # 只保留離中心最近的那一塊（去掉旁邊的裝飾、文字）
    cx, cy = p.width // 2, p.height // 2; seed = None
    for r in range(0, max(p.size)):
        for dx, dy in ((0, 0), (r, 0), (-r, 0), (0, r), (0, -r)):
            x, y = cx + dx, cy + dy
            if 0 <= x < p.width and 0 <= y < p.height and mp[x, y] == 255: seed = (x, y); break
        if seed: break
    ImageDraw.floodfill(mask, seed, 128)
    a = mask.point(lambda v: 255 if v == 128 else 0)
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    o = p.convert("RGBA"); o.putalpha(a)
    bb = a.getbbox(); o = o.crop(bb)
    o.save(os.path.join(OUT, name + ".png"), optimize=True)
    print(name, o.size)
    return o

S = 2400 / 900
def sc(b, s=S): return tuple(round(v * s) for v in b)

A = Image.open(find("Allan"))
cut(A, sc((35, 35, 352, 660)), "allan_full", 640)
xs1 = [(343, 462), (480, 602), (618, 742), (736, 890)]
xs2 = [(343, 462), (468, 602), (618, 742), (762, 890)]
for (x0, x1), n in zip(xs1, ["smile", "laugh", "think", "confused"]): cut(A, sc((x0, 352, x1, 506)), "allan_" + n, 280)
for (x0, x1), n in zip(xs2, ["wow", "point", "wink", "talk"]): cut(A, sc((x0, 508, x1, 665)), "allan_" + n, 280)

H = Image.open(find("助教"))
cut(H, sc((38, 40, 192, 332)), "helper_full", 600, thresh=120)
bx = [(22, 186), (195, 360), (369, 533), (543, 707), (716, 881)]
for (x0, x1), n in zip(bx, ["happy", "laugh", "think", "wow", "confused"]): cut(H, sc((x0 + 5, 367, x1 - 5, 497)), "helper_" + n, 260)
for (x0, x1), n in zip(bx, ["talk", "present", "sad", "good", "cheer"]): cut(H, sc((x0 + 5, 518, x1 - 5, 650)), "helper_" + n, 260)

T = Image.open(find("Gemini"))
cut(T, (190, 238, 966, 1288), "devil", 520, thresh=45)
cut(T, (1072, 216, 1695, 1288), "nice", 520, thresh=45)
cut(T, (1785, 227, 2518, 1288), "judge", 520, thresh=45)
cut(Image.open(find("受稽女")), (306, 264, 1320, 1827), "staff_f", 520, thresh=45)
cut(Image.open(find("受稽男")), (330, 300, 1400, 1790), "staff_m", 520, thresh=45)

# App 圖示
face = Image.open(os.path.join(OUT, "allan_smile.png"))
for size in (192, 512):
    ic = Image.new("RGBA", (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(ic)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=size // 5, fill=(255, 201, 60, 255))
    f = face.copy(); f.thumbnail((int(size * .86), int(size * .86)), Image.LANCZOS)
    ic.alpha_composite(f, ((size - f.width) // 2, size - f.height))
    m = Image.new("L", (size, size), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), radius=size // 5, fill=255)
    ic.putalpha(Image.composite(ic.getchannel("A"), Image.new("L", (size, size), 0), m))
    ic.save(os.path.join(ROOT, "assets", f"icon-{size}.png"))
ic.resize((64, 64), Image.LANCZOS).save(os.path.join(ROOT, "assets", "icon.ico"))

# 內嵌成 js/mascots.js（WebP data URI；內嵌才能在 file:// 下也不污染畫布）
import base64, io, json, shutil
emb = {}
for f in sorted(glob.glob(os.path.join(OUT, "*.png"))):
    b = io.BytesIO(); Image.open(f).save(b, "WEBP", quality=86, method=6)
    emb[os.path.basename(f)[:-4]] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
with open(os.path.join(ROOT, "js", "mascots.js"), "w", encoding="utf-8") as fh:
    fh.write("// 由 tools/make_assets.py 產生，請勿手改\nwindow.MASCOTS=" + json.dumps(emb) + ";\n")

# 檢視用總表
fs = sorted(glob.glob(os.path.join(OUT, "*.png")))
sheet = Image.new("RGB", (6 * 200, ((len(fs) + 5) // 6) * 200), (90, 140, 200))
for i, f in enumerate(fs):
    im = Image.open(f); im.thumbnail((190, 190)); sheet.paste(im, ((i % 6) * 200 + 5, (i // 6) * 200 + 5), im)
import sys
if len(sys.argv) > 1: sheet.save(sys.argv[1], quality=85)
shutil.rmtree(OUT, ignore_errors=True)
