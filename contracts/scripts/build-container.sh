#!/usr/bin/env bash
# Build both contracts inside the pinned container and write Wasm + hashes.
#
# Usage:
#   ./scripts/build-container.sh [out-dir]
#
# Two independent runs against the same source tree must print identical
# hashes.txt. That is the acceptance check for reproducible builds.

set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-"$root/out/wasm"}"
image="stelhacks-contracts:local"
# Fixed epoch so two builds of the same commit do not diverge on timestamps.
epoch="${SOURCE_DATE_EPOCH:-0}"

mkdir -p "$out"

docker build \
  --build-arg "SOURCE_DATE_EPOCH=$epoch" \
  -t "$image" \
  "$root"

# Extract /out without leaving a running container behind.
cid="$(docker create "$image")"
trap 'docker rm -f "$cid" >/dev/null 2>&1 || true' EXIT
docker cp "$cid:/out/." "$out/"

echo "Wrote Wasm and hashes to $out"
cat "$out/hashes.txt"
