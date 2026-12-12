#!/bin/sh
# usage: run.sh jobs.json
rm -f out/_results.json
timeout 180 google-chrome --headless=new --user-data-dir=/tmp/claude-1000/chrome-render --no-first-run --disable-extensions --enable-webgl --ignore-gpu-blocklist --use-angle=swiftshader --enable-unsafe-swiftshader --window-size=800,800 "http://127.0.0.1:8770/index.html?jobs=$1" >/tmp/claude-1000/chrome.log 2>&1 &
PID=$!
i=0; while [ ! -f out/_results.json ] && [ $i -lt 170 ]; do sleep 1; i=$((i+1)); done
kill $PID 2>/dev/null; sleep 1; pkill -f "user-data-dir=/tmp/claude-1000/chrome-rende[r]" 2>/dev/null
cat out/_results.json 2>/dev/null || (echo NO RESULTS; tail -5 /tmp/claude-1000/chrome.log)
