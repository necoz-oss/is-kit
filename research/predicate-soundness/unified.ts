import {
  and as legacyAnd,
  andAll as legacyAndAll,
  arrayOf as legacyArrayOf,
  assert as legacyAssert,
  lazy as legacyLazy,
  not as legacyNot,
  nullable as legacyNullable,
  optional as legacyOptional,
  optionalKey as legacyOptionalKey,
  or as legacyOr,
  safeJsonParse as legacyJson,
  safeParse as legacyParse,
  safeParseWith as legacyParseWith,
  struct as legacyStruct,
  toStandardSchema as legacyStandard,
  typedStruct as legacyTypedStruct,
  type NoExtraKeys,
  type ParseResult,
  type Predicate,
  type Refinement,
  type StructOptions
} from 'is-kit';
import type { Check } from './validators.ts';

// Declaration experiment over the same package functions. Casts attach proposed
// signatures only. None of these aliases attaches a runtime marker.
type Evidence<A, B extends A> = Refinement<A, B> | Check<A, B>;

type MixedAnd = {
  <A, B extends A, C extends B>(
    first: Evidence<A, B>,
    step: Check<NoInfer<B>, C>
  ): Check<A, C>;
  <A, B extends A, C extends B>(
    first: Check<A, B>,
    step: Evidence<NoInfer<B>, C>
  ): Check<A, C>;
};

export const and = legacyAnd as typeof legacyAnd & MixedAnd;
export const andMixedFirst = legacyAnd as MixedAnd & typeof legacyAnd;

// Mirror the existing output-tuple strategy for mixed chains. Put the legacy
// overloads first. The fallback can accept all predicates, so order matters.
type Inputs<In, Out extends readonly unknown[]> = readonly [In, ...Out];
type Steps<In, Out extends readonly unknown[]> = {
  [K in keyof Out]: Evidence<
    Inputs<In, Out>[K & keyof Inputs<In, Out>],
    Out[K] & Inputs<In, Out>[K & keyof Inputs<In, Out>]
  >;
};
type Last<In, Out extends readonly unknown[]> = Out extends readonly [
  ...unknown[],
  infer Tail
]
  ? Tail
  : In;
type AllChecks = {
  <A, B extends A, Out extends readonly B[]>(
    first: Evidence<A, B>,
    steps: Steps<NoInfer<B>, Out>
  ): Check<A, Last<B, Out>>;
  <A, B extends A, Out extends B[]>(
    first: Evidence<A, B>,
    ...steps: readonly unknown[] & Steps<B, Out>
  ): Check<A, Last<B, Out>>;
};
export const andAll = legacyAndAll as typeof legacyAndAll & AllChecks;
// Probe the alternative order and type reflection, without adding a new body.
export const andAllMixedFirst = legacyAndAll as AllChecks & typeof legacyAndAll;

export const or = legacyOr as typeof legacyOr & {
  <A, B extends A, C extends A>(
    first: Evidence<A, B>,
    alternative: Check<NoInfer<A>, C>
  ): Check<A, B | C>;
  <A, B extends A, C extends A>(
    first: Check<A, B>,
    alternative: Evidence<NoInfer<A>, C>
  ): Check<A, B | C>;
};

export const not = legacyNot as typeof legacyNot & {
  <A, B extends A>(test: Check<A, B>): Check<A, A>;
};

export const nullable = legacyNullable as typeof legacyNullable & {
  <A, B extends A>(test: Check<A, B>): Check<A | null, B | null>;
};
export const optional = legacyOptional as typeof legacyOptional & {
  <A, B extends A>(test: Check<A, B>): Check<A | undefined, B | undefined>;
};
export const arrayOf = legacyArrayOf as typeof legacyArrayOf & {
  <B>(test: Check<unknown, B>): Check<unknown, readonly B[]>;
};
export const lazy = legacyLazy as typeof legacyLazy & {
  <B>(factory: () => Evidence<unknown, B>): Check<unknown, B>;
};

type Test = Evidence<unknown, unknown>;
type Optional<G> = Readonly<{ optional: true; guard: G }>;
type Field = Test | Optional<Test>;
type Out<F> =
  F extends Optional<infer G>
    ? Out<G>
    : F extends Check<unknown, infer B>
      ? B
      : F extends Predicate<infer B>
        ? B
        : never;
type OptionalKeys<S> = {
  [K in keyof S]-?: Extract<S[K], Optional<Test>> extends never ? never : K;
}[keyof S];
type Shape<S> = S extends object
  ? string extends keyof S
    ? object
    : number extends keyof S
      ? object
      : { readonly [K in Exclude<keyof S, OptionalKeys<S>>]: Out<S[K]> } & {
          readonly [K in OptionalKeys<S>]?: Out<S[K]>;
        }
  : never;
type InvalidSchema<S> = S extends object
  ? S extends { [K in keyof S]-?: Field }
    ? Extract<keyof S, symbol>
    : S
  : S;
type Valid<S> = [InvalidSchema<S>] extends [never] ? unknown : never;

export const optionalKey = legacyOptionalKey as typeof legacyOptionalKey & {
  <G extends Check<unknown, unknown>>(test: G): Optional<G>;
};
type StructChecks = {
  <const S extends object>(
    schema: S & Valid<S>,
    options?: StructOptions
  ): Check<unknown, Shape<S>>;
};
export const struct = legacyStruct as typeof legacyStruct & StructChecks;
// An explicit boundary for all-predicate schemas whose result is incomplete.
export const successStruct = legacyStruct as unknown as StructChecks;

type ExplicitStruct = {
  <const S extends object>(
    schema: S & Valid<S>,
    options: StructOptions & { readonly result: 'check' }
  ): Check<unknown, Shape<S>>;
};
export const structMode = legacyStruct as ExplicitStruct & typeof legacyStruct;

type TypedShape<T> = {
  readonly [K in Extract<keyof T, string>]-?: {} extends Pick<T, K>
    ? Optional<Evidence<unknown, T[K]>>
    : Evidence<unknown, T[K]>;
};
export function typedStruct<T extends object>() {
  const builder = legacyTypedStruct<T>();
  return builder as typeof builder & {
    <const S extends TypedShape<T>>(
      schema: NoExtraKeys<S, TypedShape<T>> & Valid<S>,
      options?: StructOptions
    ): Check<unknown, Shape<S>>;
  };
}

export const safeParse = legacyParse as {
  <A, B extends A>(test: Check<A, B>, input: NoInfer<A>): ParseResult<B>;
} & typeof legacyParse;
export const safeParseWith = legacyParseWith as typeof legacyParseWith & {
  <A, B extends A>(test: Check<A, B>): (input: A) => ParseResult<B>;
};
export const safeJsonParse = legacyJson as typeof legacyJson & {
  <B>(input: string, test: Check<unknown, B>): ParseResult<B>;
};
// Explicit annotation is needed for an assertion called through a const alias.
type Assert = typeof legacyAssert & {
  <A, B extends A>(test: Check<A, B>, input: NoInfer<A>): asserts input is B;
};
export const assert: Assert = legacyAssert as Assert;

type StandardCheck<B> = {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      input: unknown
    ) =>
      | { readonly value: B; readonly issues?: undefined }
      | { readonly issues: ReadonlyArray<{ readonly message: string }> };
  };
};
export const toStandardSchema = legacyStandard as typeof legacyStandard & {
  <B>(test: Check<unknown, B>): StandardCheck<B>;
};
