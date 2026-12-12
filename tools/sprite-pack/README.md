# 美術素材打包工具

把美術給的原始資料夾（`01_鱼`、`03_背景`、介面圖集…）轉成遊戲用的圖檔：

```bash
python3 tools/sprite-pack/build_fish.py <美術>/01_鱼 assets/images/fish2d
python3 tools/sprite-pack/build_bg.py <美術>/03_背景 assets/images/bg
python3 tools/sprite-pack/build_ui.py <美術> assets/images/art
python3 tools/sprite-pack/build_cannon.py <美術> assets/images/art
tools/sprite-pack/build_audio.sh <音效包> assets/audio
```

需要 Python 3 與 Pillow；音效轉檔需要 GStreamer（含 lame 外掛）。魚種與美術編號的對應在 `build_fish.py` 的 `MAP`，遊戲內的對應在 `js/fx.js` 的 `FISH_ART`。
