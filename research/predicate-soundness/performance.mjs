import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises';
import { arch, cpus, platform, release, tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'tsdown';
import {
  and,
  isNumberPrimitive,
  isString,
  predicateToRefine,
  safeParse,
  safeParseWith,
  struct
} from 'is-kit';
import {
  andCheck,
  constraint,
  fromGuard,
  parseCheck,
  parseCheckWith,
  structCheck
} from './validators.ts';
import {
  and as unifiedAnd,
  safeParse as unifiedParse,
  struct as unifiedStruct
} from './unified.ts';

const isPositive = (n) => n > 0;
const legacy = () => and(isNumberPrimitive, predicateToRefine(isPositive));
const direct = () => (value) => typeof value === 'number' && value > 0;
const unified = () => unifiedAnd(isNumberPrimitive, constraint(isPositive));
const separate = () =>
  andCheck(fromGuard(isNumberPrimitive), constraint(isPositive));
const legacyNested = () =>
  struct({ id: isString, child: struct({ score: legacy() }) });
const unifiedNested = () =>
  unifiedStruct({ id: isString, child: unifiedStruct({ score: unified() }) });
const separateNested = () =>
  structCheck({
    id: fromGuard(isString),
    child: structCheck({ score: separate() })
  });

const mixedInputs = [-1, 1, 3, 0, 'bad', 4, Infinity, NaN];
const nestedInputs = mixedInputs.map((score) => ({
  id: 'value',
  child: { score }
}));
const legacyTest = legacy();
const unifiedTest = unified();
const separateTest = separate();
const directTest = direct();
const legacyNestedTest = legacyNested();
const unifiedNestedTest = unifiedNested();
const separateNestedTest = separateNested();
const scalarTest = (test) => (index) => test(mixedInputs[index & 7]);
const nestedTest = (test) => (index) => test(nestedInputs[index & 7]);

for (let index = 0; index < mixedInputs.length; index += 1) {
  const input = mixedInputs[index];
  const expected = legacyTest(input);
  const outcomes = [
    unifiedTest(input),
    separateTest(input),
    directTest(input),
    safeParse(legacyTest, input).valid,
    unifiedParse(unifiedTest, input).valid,
    parseCheck(separateTest, input).valid
  ];
  if (outcomes.some((result) => result !== expected))
    throw new Error('Unequal scalar workloads');
  const nested = nestedInputs[index];
  if (
    unifiedNestedTest(nested) !== legacyNestedTest(nested) ||
    separateNestedTest(nested) !== legacyNestedTest(nested)
  )
    throw new Error('Unequal nested workloads');
}
if (
  constraint(isPositive) !== isPositive ||
  unifiedAnd !== and ||
  unifiedParse !== safeParse
) {
  throw new Error('Expected type-only adapters and shared runtime functions');
}

const ring = new Array(2048);
let hits = 0;
const rounds = 11;
function measure(label, workloads, iterations, construct) {
  const rows = workloads.map(([name, execute]) => ({
    name,
    execute,
    samples: []
  }));
  const time = ({ execute }, count) => {
    const start = performance.now();
    if (construct) {
      for (let index = 0; index < count; index += 1)
        ring[index & 2047] = execute();
    } else {
      let countTrue = 0;
      for (let index = 0; index < count; index += 1)
        countTrue += Number(execute(index));
      hits += countTrue;
    }
    return ((performance.now() - start) * 1e6) / count;
  };
  for (const row of rows) time(row, Math.floor(iterations / 3));
  for (let round = 0; round < rounds; round += 1) {
    for (let slot = 0; slot < rows.length; slot += 1) {
      const row = rows[(slot + round) % rows.length];
      row.samples.push(time(row, iterations));
    }
  }
  console.log(label, { iterations, rounds });
  for (const { name, samples } of rows) {
    samples.sort((a, b) => a - b);
    console.log(
      name,
      [samples[1], samples[5], samples[9]].map((n) => n.toFixed(1)).join(' / ')
    );
  }
}

console.log({
  node: process.version,
  v8: process.versions.v8,
  os: platform(),
  release: release(),
  arch: arch(),
  cpu: cpus()[0]?.model
});
console.log('ns/op (second-lowest / median / second-highest)');
measure(
  'construct scalar validator',
  [
    ['legacy', legacy],
    ['direct', direct],
    ['unified', unified],
    ['separate', separate]
  ],
  150_000,
  true
);
measure(
  'construct parser from prebuilt check',
  [
    ['legacy', () => safeParseWith(legacyTest)],
    ['separate', () => parseCheckWith(separateTest)]
  ],
  150_000,
  true
);
measure(
  'construct nested validator',
  [
    ['legacy', legacyNested],
    ['unified', unifiedNested],
    ['separate', separateNested]
  ],
  30_000,
  true
);
measure(
  'validate scalar',
  [
    ['legacy', scalarTest(legacyTest)],
    ['direct', scalarTest(directTest)],
    ['unified', scalarTest(unifiedTest)],
    ['separate', scalarTest(separateTest)]
  ],
  1_000_000,
  false
);
measure(
  'parse scalar',
  [
    ['legacy', scalarTest((input) => safeParse(legacyTest, input).valid)],
    ['unified', scalarTest((input) => unifiedParse(unifiedTest, input).valid)],
    ['separate', scalarTest((input) => parseCheck(separateTest, input).valid)]
  ],
  700_000,
  false
);
measure(
  'validate nested',
  [
    ['legacy', nestedTest(legacyNestedTest)],
    ['unified', nestedTest(unifiedNestedTest)],
    ['separate', nestedTest(separateNestedTest)]
  ],
  300_000,
  false
);
console.log('sink', hits, typeof ring[0]);

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixtures = fileURLToPath(new URL('.', import.meta.url));
const work = await mkdtemp(join(tmpdir(), 'is-kit-architecture-bundle-'));
try {
  const modules = join(work, 'node_modules');
  await mkdir(modules);
  await symlink(root, join(modules, 'is-kit'), 'dir');
  const imports = [
    "import { and, isNumberPrimitive, isString, predicateToRefine, safeParse, struct } from 'is-kit';",
    'import { and as unifiedAnd, safeParse as unifiedParse, struct as unifiedStruct } from ' +
      JSON.stringify(join(fixtures, 'unified.ts')) +
      ';',
    'import { andCheck, constraint, fromGuard, parseCheck, structCheck } from ' +
      JSON.stringify(join(fixtures, 'validators.ts')) +
      ';',
    'import type { Check } from ' +
      JSON.stringify(join(fixtures, 'validators.ts')) +
      ';',
    'const limit = (n: number) => n > 0;'
  ].join('\n');
  const entries = {
    direct:
      'export const accepts = ((x: unknown) => typeof x === "number" && limit(x));',
    directMetadata:
      'export const accepts = ((x: unknown) => typeof x === "number" && limit(x)) as Check<unknown, number>;',
    legacyCheck:
      'export const accepts = and(isNumberPrimitive, predicateToRefine(limit));',
    unifiedCheck:
      'export const accepts = unifiedAnd(isNumberPrimitive, constraint(limit));',
    separateCheck:
      'export const accepts = andCheck(fromGuard(isNumberPrimitive), constraint(limit));',
    legacyParse:
      'const check = and(isNumberPrimitive, predicateToRefine(limit)); export const parse = (input: unknown) => safeParse(check, input);',
    unifiedParse:
      'const check = unifiedAnd(isNumberPrimitive, constraint(limit)); export const parse = (input: unknown) => unifiedParse(check, input);',
    separateParse:
      'const check = andCheck(fromGuard(isNumberPrimitive), constraint(limit)); export const parse = (input: unknown) => parseCheck(check, input);',
    legacyNested:
      'const score = and(isNumberPrimitive, predicateToRefine(limit)); export const accepts = struct({id: isString, child: struct({score})});',
    unifiedNested:
      'const score = unifiedAnd(isNumberPrimitive, constraint(limit)); export const accepts = unifiedStruct({id: isString, child: unifiedStruct({score})});',
    separateNested:
      'const score = andCheck(fromGuard(isNumberPrimitive), constraint(limit)); export const accepts = structCheck({id: fromGuard(isString), child: structCheck({score})});'
  };
  console.log('standalone minified JS / gzip bytes');
  let directJs;
  for (const [name, expression] of Object.entries(entries)) {
    const entry = join(work, name + '.ts');
    const outDir = join(work, name);
    await writeFile(entry, imports + '\n' + expression);
    await build({
      config: false,
      cwd: work,
      entry: [entry],
      outDir,
      format: 'esm',
      target: 'es2022',
      dts: false,
      minify: true,
      sourcemap: false,
      deps: { alwaysBundle: ['is-kit'] },
      logLevel: 'silent'
    });
    const output = await readFile(join(outDir, name + '.mjs'));
    if (/\bfrom\s*["']is-kit["']/.test(output.toString())) {
      throw new Error('Bundle unexpectedly left is-kit external');
    }
    if (name === 'direct') directJs = output;
    if (name === 'directMetadata' && !output.equals(directJs)) {
      throw new Error(
        'Type metadata unexpectedly changed the emitted JavaScript'
      );
    }
    console.log(name, output.length, gzipSync(output).length);
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
