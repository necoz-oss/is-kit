#!/usr/bin/env node
// Compares the bundle cost of equivalent is-kit, Valibot, and Zod workloads.
// Every library is resolved from its PUBLISHED package in this folder's
// node_modules, never from the repository source.
//
// Settings intentionally match bench/bundle-size/measure-bundle-size.mjs so
// both reports can be read side by side.

import { build, version as esbuildVersion } from 'esbuild';
import { rollup } from 'rollup';
import nodeResolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const TARGET = 'es2020';
const GZIP_LEVEL = 9;
const LIBRARIES = ['is-kit', 'valibot', 'zod-mini', 'zod'];
const IGNORED_ROLLUP_WARNINGS = new Set([
  'CIRCULAR_DEPENDENCY',
  'INVALID_ANNOTATION'
]);
const fixturesDir = fileURLToPath(new URL('./fixtures/', import.meta.url));

// WHY: Each fixture must accept and reject the same inputs; otherwise the
// size comparison would measure different features. Inputs cover only the
// behavior that all four libraries share. Documented semantic differences,
// such as unknown-key stripping or non-finite numbers, are excluded.
const CASES = {
  'string-check': [
    ['text', true],
    [1, false],
    [null, false]
  ],
  'object-safe-parse': [
    [{ id: 1, name: 'Ada' }, true],
    [{ id: 1, name: 'Ada', extra: true }, true],
    [{ id: '1', name: 'Ada' }, false],
    [{ name: 'Ada' }, false],
    [null, false]
  ],
  'nested-object-safe-parse': [
    [{ id: 'a', tags: [] }, true],
    [{ id: 'a', tags: ['x'], nickname: 'Ada' }, true],
    [{ id: 'a', tags: [1] }, false],
    [{ id: 'a', tags: [], nickname: 1 }, false],
    [{ id: 'a' }, false]
  ]
};

const readVersion = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`./node_modules/${name}/package.json`, import.meta.url),
      'utf8'
    )
  ).version;

const versions = {
  'is-kit': readVersion('is-kit'),
  valibot: readVersion('valibot'),
  zod: readVersion('zod'),
  esbuild: esbuildVersion,
  rollup: readVersion('rollup')
};

const size = (code) => ({
  minified: Buffer.byteLength(code),
  gzip: gzipSync(code, { level: GZIP_LEVEL }).length
});

async function withEsbuild(path) {
  const result = await build({
    entryPoints: [path],
    bundle: true,
    minify: true,
    format: 'esm',
    target: TARGET,
    platform: 'browser',
    write: false,
    logLevel: 'silent'
  });
  return result.outputFiles[0].text;
}

async function withRollup(path) {
  const bundle = await rollup({
    input: path,
    plugins: [nodeResolve(), terser({ ecma: 2020, module: true })],
    onwarn(warning, defaultHandler) {
      if (warning.code === 'UNRESOLVED_IMPORT') {
        throw new Error(warning.message);
      }
      // WHY: Third-party packages emit these warnings while bundling. They
      // do not change the output and would hide the result tables.
      if (IGNORED_ROLLUP_WARNINGS.has(warning.code)) return;
      defaultHandler(warning);
    }
  });
  const { output } = await bundle.generate({ format: 'esm' });
  return output[0].code;
}

// Normalizes boolean results and the result objects of each parser.
const isAccepted = (sink) =>
  sink === true || sink?.success === true || sink?.valid === true;

function assertBehavior(workload, library, code) {
  for (const [input, expected] of CASES[workload]) {
    const context = createContext({ __input: input });
    runInContext(code, context);
    assert.equal(
      isAccepted(context.__sink),
      expected,
      `${workload}/${library} returned an unexpected result for ${JSON.stringify(input)}`
    );
  }
}

const floor = {
  esbuild: size(await withEsbuild(join(fixturesDir, 'baseline-empty.mjs'))),
  rollup: size(await withRollup(join(fixturesDir, 'baseline-empty.mjs')))
};

const results = [];
for (const workload of Object.keys(CASES)) {
  const available = readdirSync(join(fixturesDir, workload));
  for (const library of LIBRARIES) {
    assert.ok(
      available.includes(`${library}.mjs`),
      `missing ${workload}/${library}`
    );
    const path = join(fixturesDir, workload, `${library}.mjs`);
    const esbuildCode = await withEsbuild(path);
    const rollupCode = await withRollup(path);
    assertBehavior(workload, library, esbuildCode);
    assertBehavior(workload, library, rollupCode);
    results.push({
      workload,
      library,
      esbuild: size(esbuildCode),
      rollup: size(rollupCode)
    });
  }
}

const format = (value) => value.toLocaleString('en-US');

console.log(
  `is-kit ${versions['is-kit']} | valibot ${versions.valibot} | zod ${versions.zod} | ` +
    `esbuild ${versions.esbuild} | rollup ${versions.rollup} + terser | ` +
    `target ${TARGET} | gzip level ${GZIP_LEVEL}`
);
console.log(
  `Empty-fixture floor: esbuild ${floor.esbuild.minified} B min / ${floor.esbuild.gzip} B gzip, ` +
    `rollup ${floor.rollup.minified} B min / ${floor.rollup.gzip} B gzip`
);
console.log('All fixtures accepted and rejected the same inputs.\n');

for (const bundler of ['esbuild', 'rollup']) {
  console.log(`### ${bundler}\n`);
  console.log('| Workload | Library | min | gzip | +min | +gzip |');
  console.log('| --- | --- | ---: | ---: | ---: | ---: |');
  for (const result of results) {
    const measured = result[bundler];
    console.log(
      `| \`${result.workload}\` | ${result.library} | ` +
        `${format(measured.minified)} B | ${format(measured.gzip)} B | ` +
        `${format(measured.minified - floor[bundler].minified)} B | ` +
        `${format(measured.gzip - floor[bundler].gzip)} B |`
    );
  }
  console.log();
}

if (process.argv.includes('--json')) {
  console.log(
    JSON.stringify(
      { versions, target: TARGET, gzipLevel: GZIP_LEVEL, floor, results },
      null,
      2
    )
  );
}
