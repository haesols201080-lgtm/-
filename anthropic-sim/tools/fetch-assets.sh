#!/usr/bin/env bash
# Downloads CC0 textures from Poly Haven (polyhaven.com) into assets/tex and recompresses them.
# usage: bash tools/fetch-assets.sh
set -e
cd "$(dirname "$0")/.."
OUT=assets/tex; mkdir -p "$OUT"
TEX="aerial_asphalt_01 asphalt_01 concrete_floor_worn_001 large_grey_tiles leafy_grass park_dirt bark_platanus tarred_gravel concrete_wall_004 red_brick_03 brushed_concrete"
for id in $TEX; do
  for m in diff nor_gl arm; do
    f="$OUT/${id}_${m}.jpg"; [ -s "$f" ] && continue
    url="https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$id/${id}_${m}_1k.jpg"
    curl -sfL -m 60 -o "$f.tmp" "$url" || { echo "fail $url"; rm -f "$f.tmp"; continue; }
    size=1024; [ "$m" = arm ] && size=512
    python3 -I -c "
import sys; from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); im = im.resize((int(sys.argv[3]),)*2, Image.LANCZOS)
im.save(sys.argv[2], quality=84, optimize=True, progressive=True)" "$f.tmp" "$f" $size
    rm -f "$f.tmp"; echo "ok $f"
  done
done
du -sh "$OUT"
