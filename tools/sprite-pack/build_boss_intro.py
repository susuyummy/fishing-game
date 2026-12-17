"""BOSS 出場特效用圖：從美術包的 BOSS 結算特效裁出標題底圖、光芒與光圈。

用法：python3 -I build_boss_intro.py <美術包資料夾> <輸出資料夾 assets/images/art>
"""
import glob
import os
import sys

from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]


def find(key):
    for f in sorted(glob.glob(os.path.join(SRC, '01_鱼', '*.png'))):
        name = os.path.basename(f)
        if key in name and '_EN_' not in name and '_VN_' not in name:
            return Image.open(f).convert('RGBA')
    raise SystemExit(f'找不到 {key}')


def bands(im):
    """依透明的橫向空白把圖切成上下幾塊。"""
    a = im.getchannel('A')
    w, h = im.size
    px = a.load()
    rows = [any(px[x, y] > 12 for x in range(0, w, 2)) for y in range(h)]
    out, start = [], None
    for y, on in enumerate(rows + [False]):
        if on and start is None:
            start = y
        elif not on and start is not None:
            if y - start > 20:
                out.append((start, y))
            start = None
    return [im.crop((0, s, w, e)) for s, e in out]


def save(im, name):
    im = im.crop(im.getchannel('A').getbbox())
    im.thumbnail((560, 560), Image.LANCZOS)
    im.save(os.path.join(OUT, name), optimize=True)
    print(name, im.size)


save(bands(find('53300_Result_01'))[0], 'boss_splat_purple.png')   # 紫色爆裂底
save(find('53401_Result_03'), 'boss_splat_blue.png')               # 藍色爆裂底
save(bands(find('56101_Result_01'))[-1], 'boss_splat_red.png')     # 紅色火焰底
save(find('53300_Result_02'), 'boss_burst.png')                    # 金色光芒
save(find('53501_Result_03'), 'boss_ring.png')                     # 白色光圈
