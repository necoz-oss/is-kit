import {
  assert,
  optionalKey,
  struct,
  isPlainObject,
  type NoExtraKeys,
  type ParseResult,
  type Predicate,
  type Refinement,
  type StructOptions
} from 'is-kit';

// Experiment only. This symbol is type metadata about the callable. Neither
// the function nor the validated value needs a symbol property at runtime.
declare const output: unique symbol;
export type Check<A, B extends A> = ((value: A) => boolean) & {
  readonly [output]: B;
};

export function fromGuard<A, B extends A>(
  guard: Refinement<A, B>
): Check<A, B> {
  const test: (value: A) => boolean = guard;
  return test as Check<A, B>;
}

export function constraint<A>(test: (input: A) => boolean): Check<A, A> {
  return test as Check<A, A>;
}

export function andCheck<A, B extends A, C extends B>(
  first: Check<A, B>,
  second: Check<NoInfer<B>, C>
): Check<A, C>;
export function andCheck<A, B extends A>(
  first: Check<A, B>,
  second: (value: NoInfer<B>) => boolean
): Check<A, B>;
export function andCheck(
  first: (value: never) => boolean,
  second: (value: never) => boolean
) {
  return (value: never) => first(value) && second(value);
}

// A representative ordered tuple. This is not a full replacement for the
// existing variadic inference and overloads.
export function andAllCheck<A, B extends A, C extends B, D extends C>(
  first: Check<A, B>,
  steps: readonly [Check<NoInfer<B>, C>, Check<NoInfer<C>, D>]
): Check<A, D> {
  return andCheck(andCheck(first, steps[0]), steps[1]);
}

export function orCheck<A, B extends A, C extends A>(
  first: Check<A, B>,
  second: Check<NoInfer<A>, C>
): Check<A, B | C> {
  return ((value) => first(value) || second(value)) as Check<A, B | C>;
}

export function notCheck<A>(test: (value: A) => boolean): Check<A, A> {
  return constraint((value) => !test(value));
}

type Marker<G extends Check<unknown, unknown>> = Readonly<{
  optional: true;
  guard: G;
}>;
type Field = Check<unknown, unknown> | Marker<Check<unknown, unknown>>;
type FieldOutput<F> =
  F extends Marker<infer G>
    ? G[typeof output]
    : F extends Check<unknown, unknown>
      ? F[typeof output]
      : never;
type OptionalKeys<S> = {
  [K in keyof S]-?: Extract<S[K], Marker<Check<unknown, unknown>>> extends never
    ? never
    : K;
}[keyof S];
type Shape<S> = {
  readonly [K in Exclude<keyof S, OptionalKeys<S>>]: FieldOutput<S[K]>;
} & { readonly [K in OptionalKeys<S>]?: FieldOutput<S[K]> };

export function optionalField<G extends Check<unknown, unknown>>(
  guard: G
): Marker<G> {
  // optionalKey only stores the original function. Keep the assertion local.
  return optionalKey(
    guard as unknown as Predicate<unknown>
  ) as unknown as Marker<G>;
}

export function structCheck<const S extends Readonly<Record<string, Field>>>(
  schema: S & (Extract<keyof S, symbol> extends never ? unknown : never),
  options?: StructOptions
): Check<unknown, Shape<S>> {
  // Delegate runtime validation to the package. Discard its inferred predicate
  // here: the prototype computes success metadata and exposes a boolean.
  const test: (value: unknown) => boolean = struct(
    schema as unknown as Record<string, Predicate<unknown>>,
    options
  );
  return test as Check<unknown, Shape<S>>;
}

type TypedShape<T> = {
  readonly [K in Extract<keyof T, string>]-?: {} extends Pick<T, K>
    ? Marker<Check<unknown, T[K]>>
    : Check<unknown, T[K]>;
};

export function typedStructCheck<T extends object>() {
  return <const S extends TypedShape<T> & Readonly<Record<string, Field>>>(
    schema: NoExtraKeys<S, TypedShape<T>> &
      (Extract<keyof NoExtraKeys<S, TypedShape<T>>, symbol> extends never
        ? unknown
        : never),
    options?: StructOptions
  ) => structCheck(schema, options);
}

export function lazyCheck<T>(
  factory: () => Check<unknown, T>
): Check<unknown, T> {
  let test: Check<unknown, T> | undefined;
  return ((value: unknown) => (test ??= factory())(value)) as Check<unknown, T>;
}

export function parseCheck<A, B extends A>(
  check: Check<A, B>,
  value: NoInfer<A>
): ParseResult<B> {
  return check(value) ? { valid: true, value: value as B } : { valid: false };
}

export function parseCheckWith<A, B extends A>(check: Check<A, B>) {
  return (value: A): ParseResult<B> => parseCheck(check, value);
}

export function jsonCheck<B>(
  text: string,
  check: Check<unknown, B>
): ParseResult<B> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { valid: false };
  }
  return parseCheck(check, value);
}

export function assertCheck<A, B extends A>(
  check: Check<A, B>,
  value: A
): asserts value is B {
  // Assertion has only a success claim. The callback never escapes.
  assert((input: A): input is B => check(input), value);
}

export function filterCheck<A, B extends A>(
  values: readonly A[],
  check: Check<NoInfer<A>, B>
): B[] {
  return values.filter((value): value is B => check(value));
}

export function findCheck<A, B extends A>(
  values: readonly A[],
  check: Check<NoInfer<A>, B>
): B | undefined {
  return values.find((value): value is B => check(value));
}

export function standardCheck<B>(check: Check<unknown, B>) {
  return {
    '~standard': {
      version: 1 as const,
      vendor: 'is-kit-investigation',
      validate: (value: unknown) => {
        const result = parseCheck(check, value);
        return result.valid
          ? { value: result.value }
          : { issues: [{ message: 'Invalid value' }] };
      }
    }
  };
}

// A view over own entries avoids claiming that a generic property access is
// validated. This is a separate positive-claim concern from Check's type.
export function readOwn(value: unknown, key: string): unknown {
  return isPlainObject(value) && Object.hasOwn(value, key)
    ? value[key]
    : undefined;
}

export function arrayCheck<T>(
  child: Check<unknown, T>
): Check<unknown, readonly T[]> {
  return ((value: unknown) => {
    if (!Array.isArray(value)) return false;
    for (let index = 0; index < value.length; index += 1) {
      if (!child(value[index])) return false;
    }
    return true;
  }) as Check<unknown, readonly T[]>;
}
