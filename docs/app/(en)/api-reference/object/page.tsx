import { ApiReferenceLayout } from '@/components/api-reference/api-reference-layout';
import { CodeBlock } from '@/components/code/code-block';
import { Heading } from '@/components/ui/heading';
import { Paragraph } from '@/components/ui/paragraph';
import { Stack } from '@/components/ui/stack';
import { API_REFERENCE_PATHS, createApiMetadata } from '@/lib/api-metadata';

export const metadata = createApiMetadata(API_REFERENCE_PATHS.object);

const sample = `import {
  isFunction,
  isObject,
  isPlainObject,
  isArray,
  isDate,
  isRegExp,
  isMap,
  isSet,
  isWeakMap,
  isWeakSet,
  isPromiseLike,
  isIterable,
  isAsyncIterable,
  isArrayBuffer,
  isDataView,
  isTypedArray,
  isError,
  isURL,
  isBlob,
  isFile,
  instanceOf,
} from 'is-kit';

// Function / Object basics
isFunction(() => {}); // true
isObject({}); // true
isObject(null); // false
isPlainObject({ a: 1 }); // true
isPlainObject(Object.create(null)); // true
class Custom {}
isPlainObject(new Custom()); // false
isPlainObject(Object.create(Object.create(null))); // false

// Collections
isArray([]); // true
isMap(new Map()); // true
isSet(new Set()); // true
isWeakMap(new WeakMap()); // true
isWeakSet(new WeakSet()); // true

// Date / RegExp
isDate(new Date()); // true
isDate(new Date('invalid')); // false
isRegExp(/abc/); // true

// Promise-like / Iterables
isPromiseLike(Promise.resolve()); // true
isPromiseLike({ then() {} }); // true
isIterable(new Set([1, 2, 3])); // true
isIterable('hello'); // true (primitive strings are iterable)
// Only checks for a callable Symbol.iterator; it is never invoked.
isIterable({ [Symbol.iterator]: () => 42 }); // true, but spreading it throws
const asyncGen = (async function* () { yield 1; })();
isAsyncIterable(asyncGen); // true

// Binary data
isArrayBuffer(new ArrayBuffer(8)); // true
isDataView(new DataView(new ArrayBuffer(8))); // true
isTypedArray(new Uint8Array([1, 2])); // true
isTypedArray(new DataView(new ArrayBuffer(8))); // false

// Errors and web types
isError(new Error('boom')); // true
isURL(new URL('https://example.com')); // true
isBlob(new Blob(['hi'])); // true
isFile(new File(['hi'], 'greeting.txt')); // true

// Constructor-based guard factory
class Animal {}
class Dog extends Animal {}
const isAnimal = instanceOf(Animal);
isAnimal(new Dog()); // true
isAnimal({}); // false`;

const typedArrayNarrowedType = `if (isTypedArray(value)) {
  // value: ArrayBufferView & { readonly BYTES_PER_ELEMENT?: unknown }
}`;

export default function ObjectPage() {
  return (
    <ApiReferenceLayout currentHref={API_REFERENCE_PATHS.object}>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h1'>object</Heading>
          <Paragraph>
            Object/collection/structured data guards. Includes
            <code className='mx-1'>instanceOf</code> for creating reusable
            constructor-based guards. The deprecated alias{' '}
            <code>isInstanceOf</code> remains available throughout v2.{' '}
            <code className='mx-1'>isURL</code>,{' '}
            <code className='mx-1'>isBlob</code>, and{' '}
            <code className='mx-1'>isFile</code> return <code>false</code> in
            runtimes that do not provide the corresponding constructor.
          </Paragraph>
          <Paragraph>
            <code className='mr-1'>isPlainObject</code> accepts ordinary plain
            objects, <code>null</code>-prototype objects (
            <code>Object.create(null)</code>), and plain objects created in
            other JavaScript realms. It rejects objects with custom prototypes,
            such as class instances or objects inheriting from a custom{' '}
            <code>null</code>-prototype parent.
          </Paragraph>
        </Stack>
        <CodeBlock code={sample} language='ts' />
      </Stack>

      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>isIterable and isAsyncIterable</Heading>
          <Paragraph>
            Both guards check for a callable iterator method without invoking
            it.
          </Paragraph>
          <ul className='list-disc space-y-2 pl-5'>
            <li>
              <code className='mr-1'>isIterable</code> checks{' '}
              <code>Symbol.iterator</code>, and{' '}
              <code className='mr-1'>isAsyncIterable</code> checks{' '}
              <code>Symbol.asyncIterator</code>. Either guard only checks that
              the method is callable.
            </li>
            <li>
              The method is never invoked. Passing the guard does not guarantee
              that it returns a valid iterator or that iteration will succeed.
            </li>
            <li>
              <code className='mr-1'>isIterable</code> also accepts primitive
              strings, such as <code>&apos;hello&apos;</code>, because strings
              implement the iterable protocol. v1.17.1 and earlier returned{' '}
              <code>false</code> for them.
            </li>
          </ul>
        </Stack>
      </Stack>

      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>isTypedArray</Heading>
          <Paragraph>
            <code className='mr-1'>isTypedArray</code> narrows to:
          </Paragraph>
          <CodeBlock code={typedArrayNarrowedType} language='ts' />
          <Heading variant='h3'>Runtime behavior</Heading>
          <ul className='list-disc space-y-2 pl-5'>
            <li>
              The runtime check reads the typed array brand, not{' '}
              <code>BYTES_PER_ELEMENT</code>.
            </li>
            <li>
              The type therefore promises nothing about{' '}
              <code>BYTES_PER_ELEMENT</code>; it is typed conservatively as an
              optional <code>readonly unknown</code>.
            </li>
          </ul>
          <Heading variant='h3'>
            TypeScript structural-typing limitations
          </Heading>
          <Paragraph>
            The narrowed type is structural and cannot carry the runtime brand.
          </Paragraph>
          <ul className='list-disc space-y-2 pl-5'>
            <li>
              An <code>ArrayBufferView</code>, or a <code>DataView</code> in a
              union such as <code>DataView | Uint8Array</code>, stays in the
              false branch.
            </li>
            <li>
              These values leave the false branch even though{' '}
              <code>isTypedArray</code> returns <code>false</code> for them:
              <ul className='mt-2 list-disc space-y-2 pl-5'>
                <li>
                  a value typed exactly as <code>DataView</code>
                </li>
                <li>
                  a value typed as a typed array that is not one at runtime,
                  such as a <code>Proxy</code> around a <code>Uint8Array</code>
                </li>
                <li>
                  an object type that declares <code>buffer</code>,{' '}
                  <code>byteLength</code>, <code>byteOffset</code>, and{' '}
                  <code>BYTES_PER_ELEMENT</code>
                </li>
              </ul>
            </li>
          </ul>
        </Stack>
      </Stack>
    </ApiReferenceLayout>
  );
}
