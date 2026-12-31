#!/usr/bin/env node
/**
 * Tree-shaking regression checks against the packed is-kit package (#569).
 *
 * Uses pinned esbuild and Rolldown from tests/tree-shaking/. Asserts that
 * unused guard initializers are dropped, required code remains, bundled
 * programs execute correctly, intrinsic captures survive global replacement,
 * factory construction exceptions stay observable, and `@__PURE__` annotations
 * survive package compilation.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const toolingRoot = join(repositoryRoot, 'tests/tree-shaking');
const temporaryRoot = mkdtempSync(join(tmpdir(), 'is-kit-treeshake-'));
const packageDirectory = join(temporaryRoot, 'package');
const consumerDirectory = join(temporaryRoot, 'consumer');
const npmCacheDirectory = join(temporaryRoot, 'npm-cache');
const TARGET = 'es2020';
const GZIP_LEVEL = 9;

const npmEnvironment = {
  ...process.env,
  npm_config_cache: npmCacheDirectory,
  npm_config_update_notifier: 'false'
};

const run = (command, args, cwd) =>
  execFileSync(command, args, {
    cwd,
    env: npmEnvironment,
    stdio: 'pipe',
    encoding: 'utf8'
  });

const UNUSED_IS_STRING_MARKERS = [
  'defineIntrinsicBrandGuard',
  'isWeakMap',
  'isWeakSet',
  'isBlob',
  'isFile',
  'isURL',
  'isPrimitive',
  'isPositive',
  'isNegative',
  'isInfiniteNumber',
  'isSafeInteger',
  'isTypedArray',
  'isArrayBuffer',
  'isDataView',
  'isRegExp',
  'Object.prototype.toString',
  'Function.prototype.toString',
  'Object.freeze',
  'Error.isError',
  'Date.prototype.getTime',
  'RegExp.prototype',
  'ArrayBuffer.prototype',
  'DataView.prototype',
  'Uint8Array.prototype',
  'Map.prototype',
  'Map.prototype.entries',
  'Set.prototype',
  'Set.prototype.values',
  'WeakMap.prototype',
  'WeakSet.prototype',
  'BUILTIN_BRAND_SENTINEL',
  'OBJECT_CONSTRUCTOR_SOURCE'
];

const SIZE_BUDGETS = {
  'is-string': { minified: 200, gzip: 180 },
  'is-number': { minified: 350, gzip: 250 }
};

const EXPECTED_PURE_GUARD_EXPORTS = [
  'isString',
  'isNumberPrimitive',
  'isNaN',
  'isInfiniteNumber',
  'isFiniteNumber',
  'isNumber',
  'isInteger',
  'isSafeInteger',
  'isPositive',
  'isNegative',
  'isZero',
  'isBoolean',
  'isBigInt',
  'isSymbol',
  'isUndefined',
  'isNull',
  'isPrimitive',
  'isFunction',
  'isObject',
  'isPlainObject',
  'isArray',
  'isDate',
  'isRegExp',
  'isMap',
  'isSet',
  'isWeakMap',
  'isWeakSet',
  'isPromiseLike',
  'isIterable',
  'isAsyncIterable',
  'isArrayBuffer',
  'isDataView',
  'isTypedArray',
  'isError',
  'isURL',
  'isBlob',
  'isFile'
];

const EXPECTED_NESTED_PURE_GUARDS = [
  'isInfiniteNumber',
  'isPositive',
  'isNegative',
  'isZero'
];

const EXPECTED_PURE_CAPTURES = [
  'objectToString',
  'OBJECT_CONSTRUCTOR_SOURCE',
  'BUILTIN_BRAND_SENTINEL',
  'nativeIsError',
  'dateGetTime',
  'mapHas',
  'setHas',
  'weakMapHas',
  'weakSetHas',
  'regExpSource',
  'arrayBufferByteLength',
  'dataViewBuffer',
  'typedArrayName',
  'mapEntries',
  'setValues'
];

const THROWING_FACTORIES = [
  'struct',
  'typedStruct',
  'guardIn',
  'discriminatedUnion',
  'discriminatedUnionWithFallback'
];

const assertPackedPureAnnotations = (label, code) => {
  assert.match(
    code,
    /\/\* @__PURE__ \*\//,
    `${label} must preserve @__PURE__ annotations`
  );
  for (const name of EXPECTED_PURE_GUARD_EXPORTS) {
    assert.match(
      code,
      new RegExp(`\\b(?:const|let|var) ${name} = /\\* @__PURE__ \\*/`),
      `${label} must preserve @__PURE__ on ${name}`
    );
  }
  for (const name of EXPECTED_NESTED_PURE_GUARDS) {
    const initializer = code.match(
      new RegExp(`\\b(?:const|let|var) ${name} = ([^;]+);`)
    )?.[1];
    assert.ok(initializer, `${label} is missing ${name}`);
    assert.match(
      initializer,
      /^\/\* @__PURE__ \*\//,
      `${label} must preserve the outer @__PURE__ on ${name}`
    );
    assert.match(
      initializer,
      /\/\* @__PURE__ \*\/\s*predicateToRefine\b/,
      `${label} must preserve the nested @__PURE__ on ${name}`
    );
  }
  for (const name of EXPECTED_PURE_CAPTURES) {
    assert.match(
      code,
      new RegExp(`\\b(?:const|let|var) ${name} = /\\* @__PURE__ \\*/`),
      `${label} must preserve @__PURE__ on ${name}`
    );
  }
  for (const name of THROWING_FACTORIES) {
    assert.equal(
      new RegExp(
        `/\\* @__PURE__ \\*/\\s*(?:async\\s+)?function ${name}\\b`
      ).test(code),
      false,
      `${label} must not mark throwing factory ${name} as @__PURE__`
    );
  }
};

const assertNoMarkers = (code, markers, label) => {
  for (const marker of markers) {
    assert.equal(
      code.includes(marker),
      false,
      `${label} unexpectedly retained ${marker}`
    );
  }
};

const sizeOf = (code) => ({
  minified: Buffer.byteLength(code),
  gzip: gzipSync(code, { level: GZIP_LEVEL }).length
});

const importBundled = async (code, tag = 'run') => {
  const file = join(
    consumerDirectory,
    `bundle-${tag}-${Math.random().toString(16).slice(2)}.mjs`
  );
  writeFileSync(file, code);
  return import(`${pathToFileURL(file).href}?t=${Date.now()}`);
};

const ensureTooling = async () => {
  const esbuildEntry = join(toolingRoot, 'node_modules/esbuild/lib/main.js');
  const rolldownEntry = join(
    toolingRoot,
    'node_modules/rolldown/dist/index.mjs'
  );
  if (!existsSync(esbuildEntry) || !existsSync(rolldownEntry)) {
    throw new Error(
      'Tree-shaking tooling is missing. Run: pnpm --dir tests/tree-shaking install --frozen-lockfile'
    );
  }
  const esbuild = await import(pathToFileURL(esbuildEntry).href);
  const rolldown = await import(pathToFileURL(rolldownEntry).href);
  return { esbuild, rolldown };
};

async function bundleEsbuild(esbuild, entry, minify) {
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    minify,
    format: 'esm',
    target: TARGET,
    platform: 'browser',
    write: false,
    logLevel: 'silent',
    treeShaking: true
  });
  return result.outputFiles[0].text;
}

async function bundleRolldown(rolldown, entry, minify) {
  const bundle = await rolldown.rolldown({
    input: entry,
    treeshake: true
  });
  try {
    const { output } = await bundle.generate({
      format: 'es',
      minify: Boolean(minify)
    });
    return output[0].code;
  } finally {
    await bundle.close();
  }
}

/**
 * Replace a built-in after the module under test has initialized, then restore.
 * Isolates capture-semantics checks from other tests.
 */
const withReplacedIntrinsic = (host, key, replacement, runCheck) => {
  const original = host[key];
  try {
    host[key] = replacement;
    return runCheck();
  } finally {
    host[key] = original;
  }
};

try {
  const { esbuild, rolldown } = await ensureTooling();
  mkdirSync(packageDirectory, { recursive: true });
  mkdirSync(consumerDirectory, { recursive: true });

  run('npm', ['pack', '--pack-destination', packageDirectory], repositoryRoot);
  const [filename] = readdirSync(packageDirectory).filter((name) =>
    name.endsWith('.tgz')
  );
  if (!filename) throw new Error('npm pack did not create a tarball');
  const tarballPath = join(packageDirectory, filename);

  writeFileSync(
    join(consumerDirectory, 'package.json'),
    `${JSON.stringify({ private: true, type: 'module' }, null, 2)}\n`
  );
  run(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--package-lock=false',
      tarballPath
    ],
    consumerDirectory
  );

  const installed = join(consumerDirectory, 'node_modules/is-kit');
  const distMjs = readFileSync(join(installed, 'dist/index.mjs'), 'utf8');
  const distCjs = readFileSync(join(installed, 'dist/index.js'), 'utf8');
  const packageJson = JSON.parse(
    readFileSync(join(installed, 'package.json'), 'utf8')
  );

  assert.equal(packageJson.sideEffects, false);
  assert.deepEqual(packageJson.dependencies ?? {}, {});
  assertPackedPureAnnotations('packed ESM', distMjs);
  assertPackedPureAnnotations('packed CJS', distCjs);

  const bundlers = [
    {
      name: 'esbuild',
      version: esbuild.version,
      bundle: (entry, minify) => bundleEsbuild(esbuild, entry, minify)
    },
    {
      name: 'rolldown',
      version: rolldown.VERSION ?? 'unknown',
      bundle: (entry, minify) => bundleRolldown(rolldown, entry, minify)
    }
  ];

  console.log(
    `tree-shaking regressions | esbuild ${bundlers[0].version} | rolldown ${bundlers[1].version} | target ${TARGET}`
  );

  {
    const entry = join(consumerDirectory, 'is-string.mjs');
    writeFileSync(
      entry,
      `import { isString } from 'is-kit';
export const run = (input) => isString(input);
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      assertNoMarkers(
        minified,
        UNUSED_IS_STRING_MARKERS,
        `${bundler.name} is-string`
      );
      assert.match(minified, /typeof/);
      assert.match(minified, /string/);
      const sizes = sizeOf(minified);
      assert.ok(
        sizes.minified <= SIZE_BUDGETS['is-string'].minified,
        `${bundler.name} is-string minified ${sizes.minified}B exceeds budget`
      );
      assert.ok(
        sizes.gzip <= SIZE_BUDGETS['is-string'].gzip,
        `${bundler.name} is-string gzip ${sizes.gzip}B exceeds budget`
      );
      const mod = await importBundled(minified);
      assert.equal(mod.run('hello'), true);
      assert.equal(mod.run(1), false);
      console.log(
        `ok ${bundler.name.padEnd(8)} is-string        min=${sizes.minified} gzip=${sizes.gzip}`
      );
    }
  }

  for (const name of ['instanceOf', 'isInstanceOf']) {
    const entry = join(consumerDirectory, `${name}.mjs`);
    writeFileSync(
      entry,
      `import { ${name} } from 'is-kit';
export const run = ${name}(Date);
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      assertNoMarkers(
        minified,
        UNUSED_IS_STRING_MARKERS,
        `${bundler.name} ${name}`
      );
      const mod = await importBundled(minified, `${name}-${bundler.name}`);
      assert.equal(mod.run(new Date()), true);
      assert.equal(mod.run({}), false);
      const sizes = sizeOf(minified);
      console.log(
        `ok ${bundler.name.padEnd(8)} ${name} min=${sizes.minified} gzip=${sizes.gzip}`
      );
    }
  }

  {
    const entry = join(consumerDirectory, 'is-number.mjs');
    writeFileSync(
      entry,
      `import { isNumber } from 'is-kit';
export const run = (input) => isNumber(input);
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      assertNoMarkers(
        minified,
        ['defineIntrinsicBrandGuard', 'isWeakMap', 'Map.prototype'],
        `${bundler.name} is-number`
      );
      const sizes = sizeOf(minified);
      assert.ok(
        sizes.minified <= SIZE_BUDGETS['is-number'].minified,
        `${bundler.name} is-number minified ${sizes.minified}B exceeds budget`
      );
      const mod = await importBundled(minified);
      assert.equal(mod.run(1), true);
      assert.equal(mod.run(Number.NaN), false);
      assert.equal(mod.run(Infinity), false);
      assert.equal(mod.run(-0), true);
      console.log(
        `ok ${bundler.name.padEnd(8)} is-number        min=${sizes.minified} gzip=${sizes.gzip}`
      );
    }
  }

  {
    const requireConsumer = createRequire(
      join(consumerDirectory, 'package.json')
    );
    const kit = requireConsumer('is-kit');

    withReplacedIntrinsic(
      Number,
      'isNaN',
      () => true,
      () => {
        assert.equal(
          kit.isNaN(1),
          false,
          'isNaN must keep the Number.isNaN captured at module init'
        );
        assert.equal(kit.isNaN(Number.NaN), true);
      }
    );

    withReplacedIntrinsic(
      Number,
      'isFinite',
      () => true,
      () => {
        assert.equal(
          kit.isFiniteNumber(Infinity),
          false,
          'isFiniteNumber must keep Number.isFinite captured at module init'
        );
        assert.equal(kit.isNumber(Infinity), false);
        assert.equal(kit.isNumber(1), true);
      }
    );

    withReplacedIntrinsic(
      Number,
      'isInteger',
      () => true,
      () => {
        assert.equal(
          kit.isInteger(1.5),
          false,
          'isInteger must keep Number.isInteger captured at module init'
        );
        assert.equal(kit.isInteger(2), true);
      }
    );

    withReplacedIntrinsic(
      Number,
      'isSafeInteger',
      () => true,
      () => {
        assert.equal(
          kit.isSafeInteger(Number.MAX_SAFE_INTEGER + 1),
          false,
          'isSafeInteger must keep Number.isSafeInteger captured at module init'
        );
        assert.equal(kit.isSafeInteger(2), true);
      }
    );

    withReplacedIntrinsic(
      Array,
      'isArray',
      () => true,
      () => {
        assert.equal(
          kit.isArray({}),
          false,
          'isArray must keep Array.isArray captured at module init'
        );
        assert.equal(kit.isArray([]), true);
      }
    );

    console.log('ok packed   intrinsic-capture');

    const captureEntry = join(consumerDirectory, 'intrinsic-capture.mjs');
    writeFileSync(
      captureEntry,
      `import { isNaN, isFiniteNumber, isInteger, isSafeInteger, isArray, isNumber, isMap, isSet, isDate } from 'is-kit';
export const run = {
  isNaN,
  isFiniteNumber,
  isInteger,
  isSafeInteger,
  isArray,
  isNumber,
  isMap,
  isSet,
  isDate
};
`
    );

    for (const bundler of bundlers) {
      const minified = await bundler.bundle(captureEntry, true);
      const mod = await importBundled(minified, `capture-${bundler.name}`);
      const guards = mod.run;

      withReplacedIntrinsic(
        Number,
        'isNaN',
        () => true,
        () => {
          assert.equal(guards.isNaN(1), false, `${bundler.name} bundled isNaN`);
        }
      );
      withReplacedIntrinsic(
        Number,
        'isFinite',
        () => true,
        () => {
          assert.equal(
            guards.isFiniteNumber(Infinity),
            false,
            `${bundler.name} bundled isFiniteNumber`
          );
          assert.equal(guards.isNumber(Infinity), false);
        }
      );
      withReplacedIntrinsic(
        Number,
        'isInteger',
        () => true,
        () => {
          assert.equal(
            guards.isInteger(1.5),
            false,
            `${bundler.name} bundled isInteger`
          );
        }
      );
      withReplacedIntrinsic(
        Number,
        'isSafeInteger',
        () => true,
        () => {
          assert.equal(
            guards.isSafeInteger(Number.MAX_SAFE_INTEGER + 1),
            false,
            `${bundler.name} bundled isSafeInteger`
          );
        }
      );
      withReplacedIntrinsic(
        Array,
        'isArray',
        () => true,
        () => {
          assert.equal(
            guards.isArray({}),
            false,
            `${bundler.name} bundled isArray`
          );
        }
      );
      withReplacedIntrinsic(
        Map.prototype,
        'has',
        () => true,
        () => {
          assert.equal(
            guards.isMap(new Map()),
            true,
            `${bundler.name} bundled isMap`
          );
          assert.equal(
            guards.isMap({}),
            false,
            `${bundler.name} bundled isMap rejects plain objects`
          );
        }
      );
      withReplacedIntrinsic(
        Set.prototype,
        'has',
        () => true,
        () => {
          assert.equal(
            guards.isSet(new Set()),
            true,
            `${bundler.name} bundled isSet`
          );
          assert.equal(
            guards.isSet({}),
            false,
            `${bundler.name} bundled isSet rejects plain objects`
          );
        }
      );
      withReplacedIntrinsic(
        Date.prototype,
        'getTime',
        () => Number.NaN,
        () => {
          assert.equal(
            guards.isDate(new Date('2020-01-01T00:00:00.000Z')),
            true,
            `${bundler.name} bundled isDate`
          );
          assert.equal(
            guards.isDate(new Date(Number.NaN)),
            false,
            `${bundler.name} bundled invalid Date`
          );
        }
      );

      console.log(`ok ${bundler.name.padEnd(8)} intrinsic-capture`);
    }
  }

  {
    const entry = join(consumerDirectory, 'one-of-values.mjs');
    writeFileSync(
      entry,
      `import { oneOfValues } from 'is-kit';
const linear = oneOfValues(0, -0, Number.NaN, 'a');
const setPath = oneOfValues(0, -0, 1, 2, 3, 4, 5, 6, 7, 8, Number.NaN);
// Only one zero variant — Object.is must distinguish +0 vs -0 in both paths.
const linearPosOnly = oneOfValues(0, 1);
const linearNegOnly = oneOfValues(-0, 1);
const setPosOnly = oneOfValues(0, 1, 2, 3, 4, 5, 6, 7, 8);
const setNegOnly = oneOfValues(-0, 1, 2, 3, 4, 5, 6, 7, 8);
export const run = {
  linear,
  setPath,
  linearPosOnly,
  linearNegOnly,
  setPosOnly,
  setNegOnly
};
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      const mod = await importBundled(minified, `one-of-${bundler.name}`);
      for (const name of ['linear', 'setPath']) {
        const guard = mod.run[name];
        assert.equal(guard(0), true, `${bundler.name} ${name} +0`);
        assert.equal(guard(-0), true, `${bundler.name} ${name} -0`);
        assert.equal(guard(Number.NaN), true, `${bundler.name} ${name} NaN`);
        assert.equal(guard(9), false, `${bundler.name} ${name} miss`);
      }
      assert.equal(mod.run.linearPosOnly(0), true);
      assert.equal(
        mod.run.linearPosOnly(-0),
        false,
        `${bundler.name} linear +0-only must reject -0`
      );
      assert.equal(mod.run.linearNegOnly(-0), true);
      assert.equal(
        mod.run.linearNegOnly(0),
        false,
        `${bundler.name} linear -0-only must reject +0`
      );
      assert.equal(mod.run.setPosOnly(0), true);
      assert.equal(
        mod.run.setPosOnly(-0),
        false,
        `${bundler.name} set +0-only must reject -0`
      );
      assert.equal(mod.run.setNegOnly(-0), true);
      assert.equal(
        mod.run.setNegOnly(0),
        false,
        `${bundler.name} set -0-only must reject +0`
      );
      console.log(`ok ${bundler.name.padEnd(8)} one-of-values`);
    }
  }

  {
    const entry = join(consumerDirectory, 'struct.mjs');
    writeFileSync(
      entry,
      `import { struct, isString, isNumber } from 'is-kit';
const guard = struct({ name: isString, age: isNumber });
export const run = (input) => guard(input);
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      assert.equal(
        minified.includes('isWeakMap'),
        false,
        `${bundler.name} struct retained isWeakMap`
      );
      const mod = await importBundled(minified);
      assert.equal(mod.run({ name: 'a', age: 1 }), true);
      assert.equal(mod.run({ name: 'a', age: 'x' }), false);
      console.log(`ok ${bundler.name.padEnd(8)} struct`);
    }
  }

  {
    const entry = join(consumerDirectory, 'struct-throws.mjs');
    writeFileSync(
      entry,
      `import { struct } from 'is-kit';
struct({ [Symbol('x')]: (value) => typeof value === 'string' });
export const ran = true;
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      await assert.rejects(
        async () => importBundled(minified, 'struct-throws'),
        (error) => {
          assert.match(String(error?.message ?? error), /symbol/i);
          return true;
        }
      );
      console.log(`ok ${bundler.name.padEnd(8)} struct-throws`);
    }
  }

  {
    const entry = join(consumerDirectory, 'side-effect-arg.mjs');
    writeFileSync(
      entry,
      `import { and, arrayOf, define, oneOfValues, or, struct } from 'is-kit';
let calls = 0;
const probe = () => {
  calls += 1;
  return (value) => typeof value === 'string';
};
define(probe());
and(probe(), probe());
or(probe(), probe());
arrayOf(probe());
struct({ name: probe() });
oneOfValues(probe());
export const getCalls = () => calls;
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      const mod = await importBundled(minified, 'side-effect');
      assert.equal(
        mod.getCalls(),
        8,
        `${bundler.name} must evaluate unused factory argument side effects`
      );
      console.log(`ok ${bundler.name.padEnd(8)} side-effect-arg`);
    }
  }

  {
    const entry = join(consumerDirectory, 'is-map.mjs');
    writeFileSync(
      entry,
      `import { isMap } from 'is-kit';
export const run = (input) => isMap(input);
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      const mod = await importBundled(minified, 'is-map');
      assert.equal(mod.run(new Map()), true);
      assert.equal(mod.run({}), false);
      assert.equal(
        mod.run({
          [Symbol.toStringTag]: 'Map',
          has() {
            return false;
          }
        }),
        false,
        `${bundler.name} isMap must reject spoofed Map tag`
      );
      console.log(`ok ${bundler.name.padEnd(8)} is-map brand-check`);
    }
  }

  {
    const requireConsumer = createRequire(
      join(consumerDirectory, 'package.json')
    );
    const kit = requireConsumer('is-kit');
    const crossRealm = runInNewContext(`({
      array: [],
      map: new Map([[1, 2]]),
      set: new Set([1]),
      date: new Date('2020-01-01T00:00:00.000Z'),
      regexp: /x/u
    })`);

    assert.equal(kit.isArray(crossRealm.array), true);
    assert.equal(kit.isMap(crossRealm.map), true);
    assert.equal(kit.isSet(crossRealm.set), true);
    assert.equal(kit.isDate(crossRealm.date), true);
    assert.equal(kit.isRegExp(crossRealm.regexp), true);
    console.log('ok packed   cross-realm');

    const entry = join(consumerDirectory, 'cross-realm.mjs');
    writeFileSync(
      entry,
      `import { isArray, isMap, isSet, isDate, isRegExp } from 'is-kit';
export const run = { isArray, isMap, isSet, isDate, isRegExp };
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      const mod = await importBundled(minified, `cross-realm-${bundler.name}`);
      assert.equal(mod.run.isArray(crossRealm.array), true);
      assert.equal(mod.run.isMap(crossRealm.map), true);
      assert.equal(mod.run.isSet(crossRealm.set), true);
      assert.equal(mod.run.isDate(crossRealm.date), true);
      assert.equal(mod.run.isRegExp(crossRealm.regexp), true);
      console.log(`ok ${bundler.name.padEnd(8)} cross-realm`);
    }
  }

  {
    const requireConsumer = createRequire(
      join(consumerDirectory, 'package.json')
    );
    const kit = requireConsumer('is-kit');
    const originalHas = Map.prototype.has;
    try {
      Map.prototype.has = function () {
        throw new Error('replaced Map.prototype.has after module init');
      };
      assert.equal(
        kit.isMap(new Map()),
        true,
        'isMap must keep Map.prototype.has captured at module init'
      );
      assert.equal(kit.isMap({}), false);
    } finally {
      Map.prototype.has = originalHas;
    }
    console.log('ok packed   brand-intrinsic-capture');
  }

  {
    const entry = join(consumerDirectory, 'factory-throws.mjs');
    writeFileSync(
      entry,
      `import { guardIn, typedStruct, discriminatedUnion, discriminatedUnionWithFallback } from 'is-kit';
const errors = [];
for (const [name, call] of [
  ['guardIn', () => guardIn(1)],
  ['typedStruct', () => typedStruct({ id: () => true })],
  ['discriminatedUnion', () => discriminatedUnion('kind')],
  [
    'discriminatedUnionWithFallback',
    () => discriminatedUnionWithFallback('kind')
  ]
]) {
  try {
    call();
  } catch (error) {
    errors.push([name, String(error?.message ?? error)]);
  }
}
export const getErrors = () => errors;
`
    );
    for (const bundler of bundlers) {
      const minified = await bundler.bundle(entry, true);
      const mod = await importBundled(
        minified,
        `factory-throws-${bundler.name}`
      );
      const errors = mod.getErrors();
      assert.equal(
        errors.length,
        4,
        `${bundler.name} expected 4 factory throws`
      );
      for (const [name, message] of errors) {
        assert.match(
          message,
          /takes no arguments/i,
          `${bundler.name} ${name} must throw on invalid construction`
        );
      }
      console.log(`ok ${bundler.name.padEnd(8)} factory-throws`);
    }
  }

  console.log('tree-shaking regressions passed');
} catch (error) {
  console.error(
    error instanceof Error ? (error.stack ?? error.message) : error
  );
  process.exitCode = 1;
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
