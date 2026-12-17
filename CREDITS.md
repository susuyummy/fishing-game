# 素材來源與授權

## 美術（《神鍾賜福》原創美術，版權所有）

以下素材為本專案擁有者的美術資源，僅授權本遊戲使用，**不得另行取用、轉載或再散布**：

| 用途 | 檔案 | 產生方式 |
|---|---|---|
| 魚與 BOSS 游動動畫 | `assets/images/fish2d/` | `tools/sprite-pack/build_fish.py`：把逐格圖對齊頭部、轉成頭朝右的 24 格序列圖 |
| 場景背景 | `assets/images/bg/coral.jpg`、`cave.jpg`、`bones.jpg` | `tools/sprite-pack/build_bg.py`：把前後景圖層疊成 1280×720 |
| 介面（彩金牌、面板、按鈕、餘額牌、標誌、金幣） | `assets/images/art/`、`assets/images/fx/coin.png` | `tools/sprite-pack/build_ui.py`：從介面圖集裁切 |
| 炮台、炮台底座、技能 / 道具圖示、選單圖示、捕魚網特效 | `assets/images/art/cannon_*.png`、`ic_*.png`、`mi_*.png`、`net.png` | `tools/sprite-pack/build_cannon.py`：組裝炮台零件、裁切圖示 |
| BOSS 出場特效（標題底圖、光芒、光圈） | `assets/images/art/boss_*.png` | `tools/sprite-pack/build_boss_intro.py` |
| 技能 / 道具圓形按鈕框 | `assets/images/art/ring_*.png` | `tools/sprite-pack/build_cannon.py` |
| 簽到、VIP、通行證、商城介面 | `assets/images/meta/` | `tools/sprite-pack/build_meta.py` |
| 背景音樂與音效（冰凍音效除外） | `assets/audio/*.mp3` | `tools/sprite-pack/build_audio.sh`：WAV 轉 MP3 |

## 氣泡（Kenney，CC0）

`assets/images/fx/bubble_*.png` 取自 [Fish Pack](https://opengameart.org/content/fish-pack-0)（Kenney，kenney.nl）。

## 冰凍音效

| 檔案 | 原始素材 | 作者 | 授權 |
|---|---|---|---|
| `freeze.ogg` | [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) | rubberduck | CC0 |

## 多人連線

多人模式在需要時才從 unpkg 載入 [PeerJS](https://peerjs.com/)（MIT 授權），並使用 PeerJS 提供的免費連線伺服器幫玩家互相找到對方；遊戲資料之後由玩家的瀏覽器直接互傳。
