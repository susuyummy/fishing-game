#!/usr/bin/env bash
# 把音效包的 WAV 轉成遊戲用的 MP3（需要 GStreamer 與 lame 外掛）。
# 用法：tools/sprite-pack/build_audio.sh <音效包資料夾> assets/audio
set -euo pipefail
A="$1"; O="$2"
conv() { gst-launch-1.0 -q filesrc location="$A/$1" ! wavparse ! audioconvert ! audioresample ! lamemp3enc target=bitrate cbr=false bitrate="$3" ! filesink location="$O/$2.mp3"; }
conv 01_音乐BGM/BGM03.wav bgm 112
conv 01_音乐BGM/BGM_BOSS_Normal.wav bgm_boss 112
conv 03_射击音效/fort01_shoot.wav shoot 96
conv 03_射击音效/fort03_hit.wav hit 96
conv 05_金币音效/gold_getcoin.wav coin 96
conv 05_金币音效/coin_spread.wav coins 96
conv 08_其他音效/Get_L_01.wav bigwin 96
conv 03_射击音效/fort25407_explosion.wav explode 96
conv 07_鱼音效/HyperEvo_Roar.wav boss 96
conv 06_系统UI音效/WUI_Touch.wav click 96
conv 06_系统UI音效/btnBet.wav chips 96
