#!/usr/bin/env bash
# Run with the pinned Node on PATH (for example via mise exec).
set -eu

mode=all
case "${1:-}" in
  --package|--architecture|--composition|--compatibility) mode="${1#--}"; shift ;;
esac
if [ "$#" -lt 2 ]; then
  echo 'Usage: bash run.sh [--package|--architecture|--composition|--compatibility] <is-kit package root> <absolute path to tsc> [<absolute path to another tsc> ...]' >&2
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
cp "$fixtures/"*.ts .

sources=()
if [ "$mode" = all ] || [ "$mode" = package ]; then sources+=(package-cases.ts); fi
if [ "$mode" = all ] || [ "$mode" = composition ]; then sources+=(composition.ts); fi
if [ "$mode" = all ] || [ "$mode" = architecture ]; then sources+=(architecture.ts); fi

if [ "$mode" = all ] || [ "$mode" = compatibility ]; then sources+=(compatibility.ts); fi

for compiler in "$@"; do
  node "$compiler" --version
  for exact in false true; do
    flags=(--strict --target es2022 --module nodenext --moduleResolution nodenext
      --pretty false --noEmit --allowImportingTsExtensions --exactOptionalPropertyTypes "$exact")
    printf 'exactOptionalPropertyTypes = %s\n' "$exact"
    for source in "${sources[@]}"; do
      printf 'Checking %s\n' "$source"
      node "$compiler" "${flags[@]}" "$source"
    done

    controls=()
    if [ "$mode" = all ] || [ "$mode" = composition ]; then controls+=(diagnostics.ts); fi
    if [ "$mode" = all ] || [ "$mode" = architecture ]; then controls+=(architecture-diagnostics.ts); fi
    for control in "${controls[@]}"; do
      status=0
      node "$compiler" "${flags[@]}" "$control" > diagnostic-output.txt 2>&1 || status=$?
      cat diagnostic-output.txt
      expected=$(awk -v exact="$exact" '
        /\/\/ expect TS[0-9]+$/ || (exact == "true" && /\/\/ expect exact TS[0-9]+$/) { print NR, $NF }
      ' "$control")
      actual=$(sed -nE "s/^$control\(([0-9]+),[0-9]+\): error (TS[0-9]+): .*/\1 \2/p" diagnostic-output.txt)
      all_errors=$(sed -nE '/(^|: )error TS[0-9]+:/p' diagnostic-output.txt | wc -l)
      expected_errors=$(printf '%s\n' "$expected" | wc -l)
      if [ "$status" -eq 0 ] || [ "$actual" != "$expected" ] || [ "$all_errors" -ne "$expected_errors" ]; then
        echo "Unexpected diagnostics from $control" >&2
        exit 1
      fi
    done
  done
done
for source in "${sources[@]}"; do
  printf 'Running %s\n' "$source"
  node --experimental-strip-types "$source"
done
