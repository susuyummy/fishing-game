"""把美術給的逐格魚圖（頭朝上、已裁切）組成頭朝右的序列圖。
用法：python3 build_fish.py <01_鱼 資料夾> <輸出資料夾>"""
import sys, os, re, json, collections
from PIL import Image

FRAMES = 24
# 美術編號 → 遊戲內代號
MAP = {
    '50001': 'neon', '50201': 'flying', '50101': 'koi', '50701': 'lionfish',
    '51101': 'penguin', '50301': 'lobster', '50601': 'jelly', '50401': 'turtle',
    '51201': 'squid', '51601': 'phoenix', '51501': 'luckykoi', '25410': 'mecha',
    '25409': 'thunder',
}
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
sets = collections.defaultdict(list)
for f in os.listdir(src):
    m = re.match(r'Sprite__[Ff]ish_(\d+)_Move01(?:_00)?_(\d+)__\d+\.png', f)
    if m and m.group(1) in MAP:
        sets[m.group(1)].append((int(m.group(2)), f))

def head_anchor(im):
    a = im.getchannel('A')
    w, h = im.size
    top = max(1, int(h * 0.35))
    sx = sy = n = 0
    px = a.load()
    for y in range(top):
        for x in range(w):
            v = px[x, y]
            if v > 40:
                sx += x * v; sy += y * v; n += v
    return (sx / n, sy / n) if n else (w / 2, h / 2)

meta = {}
for code, name in MAP.items():
    v = sorted(sets[code])
    step = len(v) / FRAMES
    pick = [v[int(i * step)][1] for i in range(FRAMES)]
    ims = [Image.open(os.path.join(src, f)).convert('RGBA') for f in pick]
    anchors = [head_anchor(im) for im in ims]
    # 把每格的頭部錨點對齊到同一點
    left = max(ax for ax, ay in anchors); topm = max(ay for ax, ay in anchors)
    W = max(int(left - ax) + im.width for im, (ax, ay) in zip(ims, anchors))
    H = max(int(topm - ay) + im.height for im, (ax, ay) in zip(ims, anchors))
    cells = []
    for im, (ax, ay) in zip(ims, anchors):
        c = Image.new('RGBA', (W, H)); c.paste(im, (int(left - ax), int(topm - ay))); cells.append(c)
    # 以所有格的聯集外框裁切並置中
    bbox = None
    for c in cells:
        b = c.getbbox()
        bbox = b if bbox is None else (min(bbox[0], b[0]), min(bbox[1], b[1]), max(bbox[2], b[2]), max(bbox[3], b[3]))
    cells = [c.crop(bbox).transpose(Image.Transpose.ROTATE_270) for c in cells]  # 頭朝上 → 頭朝右
    fw, fh = cells[0].size
    strip = Image.new('RGBA', (fw * FRAMES, fh))
    for i, c in enumerate(cells):
        strip.paste(c, (i * fw, 0))
    # 量化成 256 色（保留透明度），大型魚檔案可縮小約 3 倍
    strip = strip.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    strip.save(os.path.join(out, name + '.png'), optimize=True)
    meta[name] = {'code': code, 'frames': FRAMES, 'w': fw, 'h': fh}
    print(name, code, len(v), fw, fh)
json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), indent=1)
