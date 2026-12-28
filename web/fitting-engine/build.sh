#!/bin/sh
# 엔진 빌드: 이론값 비교(네이티브) -> 웹용 파일
cd "$(dirname "$0")" && gcc -O3 -march=native -ffast-math -w test.c -lm -o /tmp/cloth_test && /tmp/cloth_test && python3 -m ziglang cc -target wasm32-freestanding -O3 -ffast-math -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -o ../public/fitting/engine/cloth.wasm fast.c
