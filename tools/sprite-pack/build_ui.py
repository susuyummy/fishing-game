"""從美術圖集裁出介面零件到 assets/images/art/。
用法：python3 build_ui.py <美術根目錄> <輸出資料夾>"""
import sys, os, glob
from PIL import Image
R, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
def tex(pattern):
    return Image.open(sorted(glob.glob(os.path.join(R, pattern)), key=os.path.getsize)[-1]).convert('RGBA')
def spr(name):
    g = sorted(glob.glob(os.path.join(R, '*', 'Sprite__' + name + '__*')), key=os.path.getsize)
    return Image.open(g[-1]).convert('RGBA')
def trim(im):
    a = im.getchannel('A').point(lambda v: 255 if v > 24 else 0)
    return im.crop(a.getbbox())
ui3 = tex('50_其他/Texture2D__Game302_UI_03__*')
ui1 = tex('10_文字数字/Texture2D__Game302_UINoText_01__*')
ui2 = tex('10_文字数字/Texture2D__Game302_UINoText_02__*')
box = tex('90_图集atlas/Texture2D__sactx-0-512x512-ASTC_4x4-MessageBox-*')
crops = {
    'jp_grand': (ui3, (645, 130, 950, 258)),
    'jp_mini': (ui3, (0, 255, 322, 378)),
    'jp_major': (ui3, (645, 258, 962, 382)),
    'frame_red': (ui3, (320, 255, 642, 380)),
    'frame_blue': (ui3, (0, 382, 322, 508)),
    'frame_bronze': (ui3, (642, 382, 962, 508)),
    'plate_balance': (ui2, (262, 215, 668, 312)),
    'plate_bet': (ui2, (562, 45, 856, 120)),
    'plate_star': (ui2, (862, 30, 1158, 135)),
    'ring_purple': (ui2, (0, 80, 250, 300)),
    'panel': (box, (0, 288, 332, 512)),
    'panel_tab': (box, (0, 222, 302, 290)),
    'sq_blue': (ui1, (948, 640, 1080, 765)),
    'sq_gold': (ui1, (800, 596, 925, 720)),
    'bar_purple': (ui1, (645, 725, 940, 795)),
    'btn_plus': (ui1, (905, 368, 1010, 470)),
    'btn_minus': (ui1, (1175, 438, 1280, 515)),
}
for name, (src, rect) in crops.items():
    trim(src.crop(rect)).save(os.path.join(out, name + '.png'), optimize=True)
for name, sname in {'btn_green': 'btn01_nor', 'btn_purple': 'btn_ration01', 'btn_close': 'close_1',
                    'coin': 'coin_gold', 'logo': 'main_title', 'seat_plate': 'news_board',
                    'menu_btn': 'item_board_s', 'hit': 'knob_hit01_nor'}.items():
    trim(spr(sname)).save(os.path.join(out, name + '.png'), optimize=True)
print(sorted(os.listdir(out)))
