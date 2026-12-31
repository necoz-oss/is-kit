import { expectError, expectType } from 'tsd';
import type { Predicate } from '../../src/types';
import {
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
  isInstanceOf
} from '../../src/core/object';

// =============================================
// describe: object guards (types)
// =============================================
expectType<Predicate<(...args: never[]) => unknown>>(isFunction);
expectType<Predicate<Record<PropertyKey, unknown>>>(isObject);
expectType<Predicate<Record<string, unknown>>>(isPlainObject);
expectType<Predicate<readonly unknown[]>>(isArray);
expectType<Predicate<Date>>(isDate);
expectType<Predicate<RegExp>>(isRegExp);
expectType<Predicate<Map<unknown, unknown>>>(isMap);
expectType<Predicate<Set<unknown>>>(isSet);
expectType<Predicate<WeakMap<object, unknown>>>(isWeakMap);
expectType<Predicate<WeakSet<object>>>(isWeakSet);
expectType<Predicate<PromiseLike<unknown>>>(isPromiseLike);
expectType<Predicate<Iterable<unknown>>>(isIterable);
expectType<Predicate<AsyncIterable<unknown>>>(isAsyncIterable);
expectType<Predicate<ArrayBuffer>>(isArrayBuffer);
expectType<Predicate<DataView>>(isDataView);
expectType<
  Predicate<ArrayBufferView & { readonly BYTES_PER_ELEMENT?: unknown }>
>(isTypedArray);
expectType<Predicate<Error>>(isError);
expectType<Predicate<URL>>(isURL);
expectType<Predicate<Blob>>(isBlob);
expectType<Predicate<File>>(isFile);

// =============================================
// describe: isIterable narrowing (types)
// =============================================
// it: keeps primitive strings in the positive branch and excludes them from the negative branch
const stringOrNumber = 'hello' as string | number;
if (isIterable(stringOrNumber)) {
  expectType<string>(stringOrNumber);
} else {
  expectType<number>(stringOrNumber);
}

// =============================================
// describe: isTypedArray narrowing (types)
// =============================================
type TypedArrayView = ArrayBufferView & {
  readonly BYTES_PER_ELEMENT?: unknown;
};
type BuiltinTypedArray =
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array
  | Float32Array
  | Float64Array
  | BigInt64Array
  | BigUint64Array;

// it: keeps a view that is not a typed array in the false branch
declare const viewOrText: ArrayBufferView | string;
if (isTypedArray(viewOrText)) {
  expectType<TypedArrayView>(viewOrText);
} else {
  expectType<ArrayBufferView | string>(viewOrText);
}

declare const bareView: ArrayBufferView;
if (isTypedArray(bareView)) {
  expectType<TypedArrayView>(bareView);
} else {
  expectType<ArrayBufferView>(bareView);
}

// it: splits DataView from typed arrays
declare const dataViewOrBytes: DataView | Uint8Array;
if (isTypedArray(dataViewOrBytes)) {
  expectType<Uint8Array>(dataViewOrBytes);
} else {
  expectType<DataView>(dataViewOrBytes);
}

declare const anyBuiltinView: BuiltinTypedArray | DataView;
if (isTypedArray(anyBuiltinView)) {
  expectType<BuiltinTypedArray>(anyBuiltinView);
} else {
  expectType<DataView>(anyBuiltinView);
}

// it: keeps an already typed array unchanged in the true branch
declare const bytes: Uint8Array;
if (isTypedArray(bytes)) {
  expectType<Uint8Array>(bytes);
}

// it: narrows unknown without promising anything about BYTES_PER_ELEMENT
declare const unknownView: unknown;
if (isTypedArray(unknownView)) {
  expectType<TypedArrayView>(unknownView);
  expectType<unknown>(unknownView.BYTES_PER_ELEMENT);
} else {
  expectType<unknown>(unknownView);
}

// it: keeps a DataView in a union in the false branch
declare const dataViewOrText: DataView | string;
if (!isTypedArray(dataViewOrText)) {
  expectType<DataView | string>(dataViewOrText);
}

// it: cannot see the brand, so a typed array type leaves the false branch
// Note: Only the runtime check verifies the TypedArray brand. isTypedArray
// returns false for a Proxy around a Uint8Array, but its static type is removed
// from the false branch on every supported TypeScript version.
declare const bytesOrText: Uint8Array | string;
if (!isTypedArray(bytesOrText)) {
  expectType<string>(bytesOrText);
}

// Note: An object type declaring buffer, byteLength, byteOffset and any
// BYTES_PER_ELEMENT is also removed from the false branch, on every supported
// TypeScript version.
type TypedArrayLookAlike = {
  readonly buffer: ArrayBufferLike;
  readonly byteLength: number;
  readonly byteOffset: number;
  readonly BYTES_PER_ELEMENT: number;
};
declare const lookAlikeOrText: TypedArrayLookAlike | string;
if (!isTypedArray(lookAlikeOrText)) {
  expectType<string>(lookAlikeOrText);
}

// Note: A DataView is assignable to the optional-property type, so a value
// typed exactly DataView leaves the false branch even though isTypedArray
// returns false for it at runtime (#527). In a union it stays, as above.
declare const onlyDataView: DataView;
if (!isTypedArray(onlyDataView)) {
  expectType<never>(onlyDataView);
}

// =============================================
// describe: instanceOf and isInstanceOf (types)
// =============================================
abstract class Animal {
  abstract speak(): string;
}

class Dog extends Animal {
  speak(): string {
    return 'woof';
  }
}

const isAnimal = isInstanceOf(Animal);
expectType<Predicate<Animal>>(isAnimal);

const candidate: unknown = new Dog();
if (isAnimal(candidate)) {
  expectType<Animal>(candidate);
}

class User {
  constructor(public name: string) {}
}

const isUser = isInstanceOf(User);
expectType<Predicate<User>>(isUser);

const userInput: unknown = new User('Alice');
if (isUser(userInput)) {
  expectType<User>(userInput);
  expectType<string>(userInput.name);
}

// it: constructors with optional, multiple, and rest parameters
class MultiParam {
  constructor(
    public required: string,
    public optional?: number,
    ...rest: boolean[]
  ) {}
}

const isMultiParam = isInstanceOf(MultiParam);
expectType<Predicate<MultiParam>>(isMultiParam);

// it: subclasses of abstract classes
class Cat extends Animal {
  speak(): string {
    return 'meow';
  }
}

const isCat = isInstanceOf(Cat);
expectType<Predicate<Cat>>(isCat);

// it: non-constructor values remain rejected at compile time
expectError(isInstanceOf(() => {}));
expectError(isInstanceOf(42));

// it: both names preserve the same generic signature and constructor inference
expectType<typeof instanceOf>(isInstanceOf);
expectType<typeof isInstanceOf>(instanceOf);
expectType<Predicate<Animal>>(instanceOf(Animal));
expectType<Predicate<User>>(instanceOf(User));
expectType<Predicate<MultiParam>>(instanceOf(MultiParam));
expectType<Predicate<Cat>>(instanceOf(Cat));
expectError(instanceOf(() => {}));
expectError(instanceOf(42));
