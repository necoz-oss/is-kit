# Schema library comparison

Bundle cost of equivalent `is-kit`, Valibot, and Zod workloads. This is
**bundle impact** (minified + gzip of what a bundler emits), not npm download
size or runtime speed. The results back the
[Compare with Zod and Valibot](https://is-kit.dev/guides/compare-zod-valibot)
guide.

## Results

Measured on 2026-12-18 with the pinned versions in `package.json`:
`is-kit@1.18.0`, `valibot@1.6.0`, and `zod@4.6.7` (`zod` and `zod/mini`).

Settings match [`bench/bundle-size`](../bundle-size/MEASURE-BUNDLE-SIZE-README.md):

- **esbuild 0.25.0:** `target: es2020`, `platform: browser`, minified.
- **Rollup 4.34.0 + Terser 5:** minified via `@rollup/plugin-terser` 0.4.4.
- Both outputs are gzip-compressed at level 9.

"min" and "gzip" are **fixture size**. "+min" and "+gzip" are **incremental
cost**: fixture size minus an empty fixture that only writes to `globalThis`
(23 B min / 43 B gzip). Incremental cost is an estimate, because bundler
optimization depends on the fixture.

### esbuild

| Workload                   | Library  |      min |     gzip |     +min |    +gzip |
| -------------------------- | -------- | -------: | -------: | -------: | -------: |
| `string-check`             | is-kit   |  2,381 B |  1,034 B |  2,358 B |    991 B |
| `string-check`             | valibot  |  1,535 B |    721 B |  1,512 B |    678 B |
| `string-check`             | zod-mini |  8,335 B |  3,060 B |  8,312 B |  3,017 B |
| `string-check`             | zod      | 75,478 B | 22,126 B | 75,455 B | 22,083 B |
| `object-safe-parse`        | is-kit   |  3,915 B |  1,578 B |  3,892 B |  1,535 B |
| `object-safe-parse`        | valibot  |  2,890 B |  1,154 B |  2,867 B |  1,111 B |
| `object-safe-parse`        | zod-mini | 12,996 B |  4,563 B | 12,973 B |  4,520 B |
| `object-safe-parse`        | zod      | 89,914 B | 26,206 B | 89,891 B | 26,163 B |
| `nested-object-safe-parse` | is-kit   |  4,105 B |  1,651 B |  4,082 B |  1,608 B |
| `nested-object-safe-parse` | valibot  |  3,533 B |  1,333 B |  3,510 B |  1,290 B |
| `nested-object-safe-parse` | zod-mini | 14,626 B |  5,113 B | 14,603 B |  5,070 B |
| `nested-object-safe-parse` | zod      | 84,937 B | 24,999 B | 84,914 B | 24,956 B |

### rollup

| Workload                   | Library  |      min |     gzip |     +min |    +gzip |
| -------------------------- | -------- | -------: | -------: | -------: | -------: |
| `string-check`             | is-kit   |    601 B |    338 B |    578 B |    295 B |
| `string-check`             | valibot  |  1,193 B |    622 B |  1,170 B |    579 B |
| `string-check`             | zod-mini |  7,950 B |  2,842 B |  7,927 B |  2,799 B |
| `string-check`             | zod      | 66,148 B | 18,517 B | 66,125 B | 18,474 B |
| `object-safe-parse`        | is-kit   |  2,347 B |    931 B |  2,324 B |    888 B |
| `object-safe-parse`        | valibot  |  2,641 B |  1,061 B |  2,618 B |  1,018 B |
| `object-safe-parse`        | zod-mini | 12,468 B |  4,255 B | 12,445 B |  4,212 B |
| `object-safe-parse`        | zod      | 84,537 B | 23,515 B | 84,514 B | 23,472 B |
| `nested-object-safe-parse` | is-kit   |  2,398 B |    946 B |  2,375 B |    903 B |
| `nested-object-safe-parse` | valibot  |  3,294 B |  1,208 B |  3,271 B |  1,165 B |
| `nested-object-safe-parse` | zod-mini | 14,173 B |  4,792 B | 14,150 B |  4,749 B |
| `nested-object-safe-parse` | zod      | 79,454 B | 22,282 B | 79,431 B | 22,239 B |

With esbuild, `is-kit` retains some unused top-level guard initializers; see
[#569](https://github.com/necoz-oss/is-kit/issues/569) and the
[tree-shaking notes](../bundle-size/MEASURE-BUNDLE-SIZE-README.md#tree-shaking).

These are three small workloads. Do not read them as a general size ranking:
real applications combine more checks, and results change with the bundler,
target, and features used.

## Workloads

Each workload has one fixture per library in `fixtures/<workload>/`. Every
fixture writes its result to `globalThis.__sink` so dead-code elimination
cannot remove the example.

| Workload                   | is-kit                                    | Valibot                                    | Zod and Zod Mini                       |
| -------------------------- | ----------------------------------------- | ------------------------------------------ | -------------------------------------- |
| `string-check`             | `isString(input)`                         | `v.is(v.string(), input)`                  | `z.string().safeParse(input).success`  |
| `object-safe-parse`        | `safeParse(struct({ id, name }), input)`  | `v.safeParse(v.object(...), input)`        | `z.object(...).safeParse(input)`       |
| `nested-object-safe-parse` | `struct` with `arrayOf` and `optionalKey` | `v.object` with `v.array` and `v.optional` | `z.object` with `z.array` and optional |

Libraries are imported the way their documentation recommends for tree
shaking: `import * as v from 'valibot'`, `import * as z from 'zod'`, and
`import * as z from 'zod/mini'`.

### Equivalence check

Before reporting sizes, `measure.mjs` runs every bundle from both bundlers
against the same inputs and fails if a library accepts or rejects a different
set. The inputs cover only behavior that all libraries share. Known semantic
differences are excluded on purpose:

- Valibot and Zod remove unknown object keys and return a new object; `struct`
  keeps them and returns the input.
- `v.optional` and `.optional()` accept a present key whose value is
  `undefined`; `optionalKey(isString)` rejects it.
- `v.number()` accepts `Infinity`; `isNumber` and `z.number()` reject it.
- On failure, Valibot and Zod return issues with paths; `safeParse` returns
  `{ valid: false }`.

## Reproduce

```sh
pnpm --dir bench/schema-comparison install --ignore-workspace --frozen-lockfile
node bench/schema-comparison/measure.mjs
node bench/schema-comparison/measure.mjs --json
```

The install may report `ERR_PNPM_IGNORED_BUILDS` for esbuild. The measurement
does not need esbuild's install script, because pnpm installs the platform
binary package directly. Running `measure.mjs` with `node` skips pnpm's
dependency status check.
