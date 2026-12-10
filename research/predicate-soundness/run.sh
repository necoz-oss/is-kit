#!/usr/bin/env bash
# Run with the pinned Node on PATH (for example via mise exec).
set -eu

if [ "$#" -lt 2 ]; then
  echo 'Usage: bash run.sh <built is-kit package root> <absolute path to tsc> [<absolute path to another tsc> ...]' >&2
  exit 2
fi

package_root=$(cd "$1" && pwd)
shift
fixtures=$(cd -- "$(dirname -- "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
mkdir node_modules
ln -s "$package_root" node_modules/is-kit
printf '%s\n' '{"type":"module"}' > package.json
cp "$fixtures/composition.ts" "$fixtures/diagnostics.ts" .

for compiler in "$@"; do
  node "$compiler" --version
  for exact in false true; do
    flags=(--strict --target es2022 --module nodenext --moduleResolution nodenext
      --pretty false --noEmit --exactOptionalPropertyTypes "$exact")
    printf 'exactOptionalPropertyTypes = %s\n' "$exact"
    status=0
    node "$compiler" "${flags[@]}" composition.ts || status=$?
    printf 'composition exit = %s\n' "$status"
    if [ "$status" -ne 0 ]; then exit "$status"; fi
    status=0
    node "$compiler" "${flags[@]}" diagnostics.ts || status=$?
    printf 'diagnostic controls exit = %s\n' "$status"
    if [ "$status" -eq 0 ]; then exit 1; fi
  done
done
node --experimental-strip-types composition.ts
