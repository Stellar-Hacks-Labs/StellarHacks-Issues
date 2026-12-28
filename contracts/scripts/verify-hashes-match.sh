#!/usr/bin/env bash
# Compare two hashes.txt (or sha256sum) files by digest only.
# Exits 1 on any mismatch — used by CI and by local dual-build checks.

set -euo pipefail

a="${1:?usage: verify-hashes-match.sh <hashes-a> <hashes-b>}"
b="${2:?usage: verify-hashes-match.sh <hashes-a> <hashes-b>}"

cut -d' ' -f1 "$a" | sort > /tmp/stelhacks-hash-a.$$
cut -d' ' -f1 "$b" | sort > /tmp/stelhacks-hash-b.$$
trap 'rm -f /tmp/stelhacks-hash-a.$$ /tmp/stelhacks-hash-b.$$' EXIT

if ! diff -u /tmp/stelhacks-hash-a.$$ /tmp/stelhacks-hash-b.$$; then
  echo "Wasm hash mismatch between $a and $b" >&2
  exit 1
fi

echo "Hashes match."
