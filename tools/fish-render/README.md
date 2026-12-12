# 3D 魚算圖工具

把 3D 魚模型算成遊戲用的逐格游動序列圖（`assets/images/fish3d/`）。

1. 把 three.js 0.160（`build/three.module.js` 與 `examples/jsm` 的 GLTFLoader、FBXLoader 及其依賴）放到 `vendor/`。
2. 把模型放到 `models/`（來源見專案根目錄的 CREDITS.md；模型檔不放進 repo）。
3. `python3 server.py`（埠 8770），再執行 `./run.sh jobs_final.json` 與 `./run.sh jobs_left.json`，結果存到 `out/`。
4. 修改 `crop_strips.py` 內的路徑後執行，裁切成序列圖並寫出 `meta.json`。

`jobs_*.json` 每一筆可調整：`clip`（動畫名稱）、`pitch`（相機俯角，弧度）、`yaw`（讓頭朝右 / 朝左）、`zoom`、`frames`。
