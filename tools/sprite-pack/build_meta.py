"""簽到、VIP、通行證、商城用的美術：依 manifest.csv 的名稱從美術包複製並縮小。

用法：python3 -I build_meta.py <美術包資料夾> <輸出資料夾 assets/images/meta>
"""
import csv
import os
import sys

from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
rows = list(csv.reader(open(os.path.join(SRC, 'manifest.csv'), encoding='utf-8')))

PICK = {
    'lattice_reward_copper': ('day.png', 180),
    'lattice_reward_gold': ('day_big.png', 180),
    'Million_luckybag': ('luckybag.png', 200),
    'mission_finish': ('stamp_done.png', 140),
    'text_mission_finish': ('got.png', 240),
    'reward_board_B': ('board_blue.png', 320),
    'reward_board_P': ('board_purple.png', 320),
    'reward_board_R': ('board_red.png', 320),
    'reward_board_Y': ('board_gold.png', 320),
    'reward_main_board': ('banner.png', 400),
    'reward_sel': ('select.png', 160),
    'reward_title_01': ('title_congrats.png', 500),
    'reward_bg': ('title_bg.png', 700),
    'PC_store_border': ('frame.png', 320),
    'btn_pic_close01_nor': ('close.png', 80),
    'Rewards_coin_g': ('coin_small.png', 40),
}

for name, (out, size) in PICK.items():
    match = [r for r in rows if len(r) > 5 and r[1] == name and r[2] == 'Sprite'] or \
            [r for r in rows if len(r) > 5 and r[1] == name]
    if not match:
        raise SystemExit(f'找不到 {name}')
    im = Image.open(os.path.join(SRC, match[0][0], match[0][-1])).convert('RGBA')
    box = im.getchannel('A').getbbox()
    if box:
        im = im.crop(box)
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, out), optimize=True)
    print(out, im.size)
