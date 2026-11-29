#!/usr/bin/env bash
# D-693 노토 기호 글꼴 조각 만들기 — 노토 산스(한글)에 없는 기호만 노토 기호 글꼴 두 가지에서 잘라 src/assets/fonts 에 둔다.
#
#   bash scripts/make-symbol-fonts.sh
#
# 필요한 것: pyftsubset(fonttools · brotli) · npm(공개 글꼴 꾸러미를 잠깐 받아 온다 — 저장소에는 잘라 낸 파일만).
# 기호를 더 쓰려면 아래 두 글자 줄에 더하고 다시 돌린 뒤, src/index.css 의 같은 @font-face unicode-range 에도 더한다.
set -euo pipefail
SYMBOLS='✓✔✕✗▾▸▴▪▫☐☑☰✂⌘✎◢❍❏❑∙➜❝✱⚠⬇⏸'
MATH='↺↻⟶⟲↶↷↵∗'
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
npm pack @fontsource/noto-sans-symbols-2@5.3.0 @fontsource/noto-sans-math@5.3.0 -q >/dev/null
mkdir sym math
tar xzf fontsource-noto-sans-symbols-2-5.3.0.tgz -C sym
tar xzf fontsource-noto-sans-math-5.3.0.tgz -C math
pyftsubset sym/package/files/noto-sans-symbols-2-symbols-400-normal.woff2 --text="$SYMBOLS" --flavor=woff2 --layout-features='*' --output-file="$ROOT/src/assets/fonts/noto-sans-symbols-2-os.woff2"
pyftsubset math/package/files/noto-sans-math-latin-400-normal.woff2 --text="$MATH" --flavor=woff2 --layout-features='*' --output-file="$ROOT/src/assets/fonts/noto-sans-math-os.woff2"
ls -la "$ROOT/src/assets/fonts"
