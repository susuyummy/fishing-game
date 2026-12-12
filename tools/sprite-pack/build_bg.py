"""把背景的後層(back)與前層(font)疊成 1280x720 場景圖。
用法：python3 build_bg.py <03_背景 資料夾> <輸出資料夾>"""
import sys, os
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
files = os.listdir(src)
def find(n):
    return os.path.join(src, next(f for f in files if f.startswith('Texture2D__' + n + '__')))
SCENES = {
    'coral': ['tx_bg05_back', 'tx_bg05_font'],
    'cave': ['tx_bg03_back', 'tx_bg03_font'],
    'bones': ['tx_bg11_back', 'tx_bg11_font'],
    'treasure': ['Bg06_BG', 'Bg06_font'],
}
for name, layers in SCENES.items():
    canvas = Image.new('RGBA', (1280, 720), (4, 30, 60, 255))
    for n in layers:
        im = Image.open(find(n)).convert('RGBA').resize((1280, 720), Image.LANCZOS)
        canvas.alpha_composite(im)
    canvas.convert('RGB').save(os.path.join(out, name + '.jpg'), quality=86)
    print(name)
