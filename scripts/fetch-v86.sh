#!/usr/bin/env bash
# v86 calisma dosyalarini (libv86.js, v86.wasm, seabios.bin, vgabios.bin) indirir.
# GitHub Actions icinde derlemeden once calisir. V86_VERSION ile surum sabitlenebilir.
set -euo pipefail

DEST="app/src/main/assets/web/v86"
mkdir -p "$DEST"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

(cd "$TMP" && npm pack "v86@${V86_VERSION:-latest}" >/dev/null && tar xzf v86-*.tgz)
PKG="$TMP/package"

pick() { # pick <dosya-adi> -> paket icinde ilk eslesme
  find "$PKG" -type f -name "$1" | head -n1
}

for f in libv86.js v86.wasm seabios.bin vgabios.bin; do
  src="$(pick "$f")"
  if [ -n "$src" ]; then
    cp "$src" "$DEST/$f"
  else
    echo "npm paketinde $f yok, GitHub'dan indiriliyor..."
    case "$f" in
      seabios.bin|vgabios.bin)
        curl -fL --retry 3 -o "$DEST/$f" "https://raw.githubusercontent.com/copy/v86/master/bios/$f" ;;
      *)
        curl -fL --retry 3 -o "$DEST/$f" "https://copy.sh/v86/build/$f" ;;
    esac
  fi
  test -s "$DEST/$f" || { echo "HATA: $f alinamadi"; exit 1; }
done
ls -la "$DEST"
