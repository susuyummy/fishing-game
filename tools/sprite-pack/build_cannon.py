"""組炮台與裁技能圖示到 assets/images/art/。
用法：python3 build_cannon.py <美術根目錄> <輸出資料夾>"""
import sys, os, glob
from collections import deque
from PIL import Image, ImageOps
R, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

def spr(name, size=None):
    g = [f for f in glob.glob(os.path.join(R, '*', 'Sprite__' + name + '__*'))
         if size is None or Image.open(f).size == size]
    return Image.open(sorted(g)[0]).convert('RGBA')

def tex(pattern):
    return Image.open(sorted(glob.glob(os.path.join(R, pattern)), key=os.path.getsize)[-1]).convert('RGBA')

def trim(im):
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())

def main_blob(im):
    """只留下最大的一塊不透明區域（去掉圖集裡相鄰零件的邊角）。"""
    w, h = im.size
    a = im.getchannel('A').load()
    seen = [[False] * w for _ in range(h)]
    best = []
    for y in range(h):
        for x in range(w):
            if seen[y][x] or a[x, y] <= 20:
                continue
            comp, q = [], deque([(x, y)])
            seen[y][x] = True
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and a[nx, ny] > 20:
                        seen[ny][nx] = True
                        q.append((nx, ny))
            if len(comp) > len(best):
                best = comp
    mask = Image.new('L', im.size, 0)
    mp = mask.load()
    for x, y in best:
        mp[x, y] = 255
    from PIL import ImageFilter
    mask = mask.filter(ImageFilter.MaxFilter(5))  # 保留柔邊
    res = Image.new('RGBA', im.size)
    res.paste(im, (0, 0), Image.composite(im.getchannel('A'), Image.new('L', im.size, 0), mask))
    return trim(res)

# 金色炮台（fort04 組件，炮口朝上）
c = Image.new('RGBA', (560, 560))
core = spr('fort04_0', (269, 418))
arm = spr('fort04_1', (393, 543)).resize((196, 271), Image.LANCZOS)
claw = spr('fort04_3', (241, 274)).resize((120, 137), Image.LANCZOS)
c.alpha_composite(claw, (80, 300)); c.alpha_composite(ImageOps.mirror(claw), (360, 300))
c.alpha_composite(arm, (60, 120)); c.alpha_composite(ImageOps.mirror(arm), (300, 120))
c.alpha_composite(core, (280 - 134, 60))
trim(c).save(os.path.join(out, 'cannon_gold.png'), optimize=True)

# 紫色炮台（fort03 組件）
c = Image.new('RGBA', (420, 420))
tower = spr('fort03_01_0'); side = spr('Fx_fort03_04_0')
c.alpha_composite(side, (210 - 30 - side.width, 170)); c.alpha_composite(ImageOps.mirror(side), (210 + 30, 170))
c.alpha_composite(tower, (210 - tower.width // 2, 60))
trim(c).save(os.path.join(out, 'cannon_purple.png'), optimize=True)

# 炮台底座圓盤
ui2 = tex('10_文字数字/Texture2D__Game302_UINoText_02__*')
main_blob(ui2.crop((0, 680, 345, 1010))).save(os.path.join(out, 'cannon_base.png'), optimize=True)

# 技能圖示
ui1 = tex('10_文字数字/Texture2D__Game302_UINoText_01__*')
uiB = tex('50_其他/Texture2D__Game302_UI_02__*')
icons = {
    'ic_net': (ui1, (180, 75, 246, 141)),
    'ic_auto': (ui1, (247, 332, 315, 400)),
    'ic_bomb': (ui1, (247, 414, 315, 481)),
    'ic_rapid': (ui1, (65, 484, 133, 553)),
    'ic_freeze': (ui1, (299, 484, 368, 553)),
    'ic_lucky': (uiB, (415, 628, 525, 790)),
    'ic_laser': (uiB, (568, 708, 726, 896)),
}
for name, (src, rect) in icons.items():
    main_blob(src.crop(rect)).save(os.path.join(out, name + '.png'), optimize=True)
trim(Image.open(sorted(glob.glob(os.path.join(R, '*', 'Sprite__coin_gold__*')), key=os.path.getsize)[-1]).convert('RGBA')).save(os.path.join(out, 'ic_double.png'), optimize=True)
# 捕魚網特效：把鎖定框的弧形與箭頭排成一圈
t = tex('04_特效/*__fx_fort_target_Green__*')
t.putalpha(t.getchannel('A').point(lambda v: 0 if v < 28 else v))  # 去掉會留下接縫的極淡光暈
arc = t.copy()
arc.paste((0, 0, 0, 0), (0, 0, 104, 104))  # 左上角是箭頭，弧形只取其餘部分
tri = trim(t.crop((0, 0, 104, 104)))
net = Image.new('RGBA', (512, 512))
net.alpha_composite(arc, (256, 0)); net.alpha_composite(ImageOps.mirror(arc), (0, 0))
net.alpha_composite(ImageOps.flip(arc), (256, 256)); net.alpha_composite(ImageOps.flip(ImageOps.mirror(arc)), (0, 256))
for angle in (0, 90, 180, 270):
    layer = Image.new('RGBA', (512, 512))
    layer.alpha_composite(tri, (256 - tri.width // 2, 14))
    net.alpha_composite(layer.rotate(angle, resample=Image.BICUBIC))
net.save(os.path.join(out, 'net.png'), optimize=True)
# 選單圖示：只取圖示上半部（下半部是內建文字）
def top_part(sprite_name, ratio):
    im = spr(sprite_name, (80, 76))
    return trim(im.crop((17, 7, 63, int(im.height * ratio))))  # 只取圓框內的圖案
menu = {
    'mi_info': top_part('btn_function02_1', 0.62),
    'mi_music': top_part('btn_function07_1', 0.62),
    'mi_sound': top_part('btn_function10_1', 0.62),
    'mi_sound_off': top_part('btn_function11_1', 0.62),
    'mi_settings': main_blob(ui1.crop((300, 6, 356, 42))),
    'mi_home': main_blob(ui1.crop((184, 344, 244, 391))),
    'mi_play': main_blob(ui1.crop((0, 146, 48, 188))),
}
for name, im in menu.items():
    im.save(os.path.join(out, name + '.png'), optimize=True)
print('ok')

# 技能 / 道具圓形按鈕框（Game302_UINoText_02）
_ui2 = Image.open(glob.glob(os.path.join(R, "10_文字数字", 'Texture2D__Game302_UINoText_02__*.png'))[0]).convert('RGBA')
for _name, _box in [('ring_item', (2, 79, 253, 325)), ('ring_skill_off', (13, 342, 333, 663)), ('ring_skill', (13, 690, 333, 1011))]:
    _c = _ui2.crop(_box)
    _c.thumbnail((200, 200), Image.LANCZOS)
    _c.save(os.path.join(out, f'{_name}.png'), optimize=True)
