import {
  andAll as originalAndAll,
  isNumberPrimitive,
  isString,
  optionalKey,
  type OptionalObjectKeys,
  type ParseResult,
  type Predicate,
  type Refinement,
  type StructOptions
} from 'is-kit';
import {
  and,
  andMixedFirst,
  andAll,
  andAllMixedFirst,
  arrayOf,
  assert,
  lazy,
  not,
  nullable,
  optional,
  optionalKey as key,
  or,
  safeJsonParse,
  safeParse,
  safeParseWith,
  struct,
  structMode,
  successStruct,
  toStandardSchema,
  typedStruct
} from './unified.ts';
import { constraint, fromGuard, type Check } from './validators.ts';
import { filterChecked, findChecked } from './selection.ts';

function expect<T>(value: T): T {
  return value;
}

const limit = constraint((n: number) => n > 0);
const positive = and(isNumberPrimitive, limit);
const two = (n: number): n is 2 => n === 2;
const isTwo = and(isNumberPrimitive, two);
const mixture = or(isString, positive);
const mixedTwos = and(positive, two);
expect<Predicate<2>>(isTwo);
expect<Predicate<2>>(andMixedFirst(isNumberPrimitive, two));
expect<Check<unknown, number>>(andMixedFirst(isNumberPrimitive, limit));
function binaryReflection(
  current: ReturnType<typeof andMixedFirst>,
  mixedLast: ReturnType<typeof and>
) {
  expect<Refinement<unknown, unknown>>(current);
  expect<Check<unknown, unknown>>(mixedLast);
}
void binaryReflection;

expect<Check<unknown, 2>>(mixedTwos);
const complement: Check<unknown, unknown> = not(mixedTwos);
expect<ParseResult<number>>(safeParse(positive, 2));
expect<ParseResult<2>>(safeParse(mixedTwos, 2));
expect<ParseResult<number | string>>(safeParse(mixture, 'text'));
expect<ParseResult<number>>(safeParseWith(positive)(1));
expect<ParseResult<number>>(safeJsonParse('1', positive));
expect<ParseResult<number>>(safeParse(isNumberPrimitive, 1));
expect<ParseResult<unknown>>(safeParse((n: unknown): boolean => Boolean(n), 1));
console.log('unified logic', [
  positive(1),
  positive(-1),
  mixedTwos(2),
  mixture('x'),
  complement(-1)
]);

const last = (n: 2): n is 2 => n === 2;
const narrowCheck = fromGuard(last);
const ordinaryTuple = [two, last, last] as const;
expect<Predicate<2>>(originalAndAll(isNumberPrimitive, ...ordinaryTuple));
expect<Predicate<2>>(andAll(isNumberPrimitive, ...ordinaryTuple));
expect<Predicate<2>>(andAll(isNumberPrimitive, ordinaryTuple));
const mixedTuple = [limit, two, narrowCheck] as const;
expect<Check<unknown, 2>>(andAll(isNumberPrimitive, mixedTuple));
expect<Check<unknown, 2>>(andAll(isNumberPrimitive, ...mixedTuple));
function genericOrdinary<A, B extends A, C extends B, D extends C>(
  first: Refinement<A, B>,
  steps: readonly [Refinement<B, C>, Refinement<C, D>]
): Refinement<A, D> {
  return andAll(first, steps);
}
function genericMixed<A, B extends A, C extends B, D extends C>(
  first: Refinement<A, B>,
  steps: readonly [Check<B, C>, Refinement<C, D>]
): Check<A, D> {
  return andAll(first, steps);
}
expect<Predicate<2>>(genericOrdinary(isNumberPrimitive, [two, last]));
expect<Check<unknown, 2>>(
  genericMixed(isNumberPrimitive, [fromGuard(two), last])
);
function reflection(
  mixed: ReturnType<typeof andAll>,
  legacy: ReturnType<typeof originalAndAll>
) {
  expect<Check<unknown, unknown>>(mixed);
  expect<Predicate<unknown>>(legacy);
  // @ts-expect-error Appending mixed overloads changes last-signature reflection.
  expect<Predicate<unknown>>(mixed);
}
void reflection;

function keepCheck<A, B extends A>(check: Check<A, B>): Check<A, B> {
  return check;
}
expect<ParseResult<number>>(safeParse(keepCheck(positive), 2));
const erased: (input: unknown) => boolean = positive;

type FieldUnion =
  | Predicate<string>
  | Readonly<{ optional: true; guard: Check<unknown, number> }>;
function maybeOptional(mode: boolean): FieldUnion {
  return mode ? isString : key(positive);
}
const optionalField = struct({ tag: maybeOptional(false), required: isString });
expect<
  Check<unknown, { readonly tag?: string | number; readonly required: string }>
>(optionalField);
console.log('mixed conditional field', [
  optionalField({ required: 'ok' }),
  optionalField({ tag: undefined, required: 'ok' }),
  optionalField({ tag: 1, required: 'ok' }),
  optionalField({ tag: -1, required: 'ok' })
]);

const nested = typedStruct<{
  payload: { readonly tag?: number | string; readonly required: string };
  count?: number | null;
}>()({
  payload: optionalField,
  count: key(nullable(positive))
});
expect<
  Check<
    unknown,
    {
      readonly payload: {
        readonly tag?: string | number;
        readonly required: string;
      };
      readonly count?: number | null;
    }
  >
>(nested);
console.log(
  'mixed typed schema',
  safeParse(nested, { payload: { required: 'ok' }, count: null })
);
console.log(
  'optionality vs undefined',
  struct({ tag: optional(positive) })({ tag: undefined })
);
console.log(
  'mixed standard schema',
  toStandardSchema(positive)['~standard'].validate(2)
);

type Tree = { readonly value: number; readonly children: readonly Tree[] };
const tree: Check<unknown, Tree> = lazy(() =>
  struct({
    value: positive,
    children: arrayOf(tree)
  })
);
console.log(
  'recursive mixed rejection',
  safeParse(tree, { value: 1, children: [{ value: -1, children: [] }] })
);

function shapes(
  mode: boolean
): { a: typeof isString } | { b: typeof positive } {
  return mode ? { a: isString } : { b: positive };
}
const union = struct(shapes(false));
expect<Check<unknown, { readonly a: string } | { readonly b: number }>>(union);
const legacySchema = typedStruct<{ id: string }>()({ id: isString });
expect<Predicate<{ readonly id: string }>>(legacySchema);
const widenedFields: Readonly<Record<string, typeof positive>> = {};
const widened = successStruct(widenedFields);
expect<Check<unknown, object>>(widened);
const numeric = struct({ 0: positive });
expect<Check<unknown, { readonly 0: number }>>(numeric);
console.log('union, widened and numeric schema', [
  union({ b: 1 }),
  widened({}),
  numeric({ 0: 1 })
]);

function legacyMode(mode: boolean) {
  return struct({ tag: mode ? key(isString) : isString });
}
expect<Predicate<{ readonly tag: string }>>(legacyMode(true));
const optedIn = successStruct({ tag: key(isString) });
expect<Check<unknown, { readonly tag?: string }>>(optedIn);
const resultOption = { exact: false, result: 'check' } as const;
const erasedOption: StructOptions = resultOption;
function optionErasure(mode: boolean) {
  const shape = { tag: mode ? key(isString) : isString };
  expect<Check<unknown, { readonly tag?: string }>>(
    structMode(shape, resultOption)
  );
  expect<Predicate<{ readonly tag: string }>>(structMode(shape, erasedOption));
}
optionErasure(true);

// #542 is about the declared modifier of a target property, not mode choice.
type PrototypeName = {
  readonly toString?: string;
  required: string | undefined;
};
type DeclaredOptional<T> = {
  [K in keyof T]-?: Pick<T, K> extends Required<Pick<T, K>> ? never : K;
}[keyof T];
const observed542: OptionalObjectKeys<PrototypeName> extends never
  ? true
  : never = true;
const pickedModifier: DeclaredOptional<PrototypeName> = 'toString';
console.log('#542 independent modifier', observed542, pickedModifier);
const optionalPrototypeName = successStruct({ toString: key(isString) });
const noPrototype: unknown = Object.create(null);
console.log('#542 ownership', [
  optionalPrototypeName({}),
  optionalPrototypeName(noPrototype),
  optionalPrototypeName({ toString: 'own' })
]);

const sparse = new Array<number>(3);
sparse[1] = 2;
const seenFilter: (number | undefined)[] = [];
const seenFind: (number | undefined)[] = [];
const forFilter = constraint((n: number) => {
  seenFilter.push(n);
  return n > 0;
});
const forFind = and(
  fromGuard((n: number | undefined): n is number => n !== undefined),
  constraint((n: number) => {
    seenFind.push(n);
    return n > 0;
  })
);
const trackHoles = constraint((n: number | undefined) => {
  seenFind.push(n);
  return n === 2;
});
console.log('sparse filter/find', [
  filterChecked(sparse, forFilter),
  findChecked(sparse, trackHoles),
  seenFilter,
  seenFind
]);
expect<number | undefined>(findChecked(sparse, forFind));
const narrowValues: readonly (1 | 2)[] = [1, 2];
expect<(1 | 2)[]>(filterChecked(narrowValues, positive));
expect<1 | 2 | undefined>(findChecked(narrowValues, positive));
const unknownValues: unknown[] = [-1, 2, 'x'];
expect<number[]>(filterChecked(unknownValues, positive));
expect<number | undefined>(findChecked(unknownValues, positive));
expect<number[]>(unknownValues.filter(isNumberPrimitive));
expect<number | undefined>(unknownValues.find(isNumberPrimitive));
const inherited = new Array<number>(1);
Object.setPrototypeOf(
  inherited,
  Object.assign(Object.create(Array.prototype), { 0: 7 })
);
console.log(
  'array inherited index',
  filterChecked(inherited, positive),
  findChecked(inherited, positive)
);

function controls(input: unknown, flag: boolean) {
  // @ts-expect-error Mixed logic cannot become a Predicate.
  expect<Predicate<number>>(positive);
  // @ts-expect-error Assignment to boolean deliberately erases success evidence.
  expect<ParseResult<number>>(safeParse(erased, input));
  // @ts-expect-error Wrong input domain.
  and(isString, limit);
  // @ts-expect-error Alternative must handle the same input domain.
  or(isString, limit);
  // @ts-expect-error A reversed chain passes an incompatible input to its step.
  andAll(isString, [limit] as const);
  // @ts-expect-error A narrower consumer cannot receive unknown.
  safeParse(limit, input);
  // @ts-expect-error Check has no native filter narrowing.
  expect<number[]>(unknownValues.filter(positive));
  // @ts-expect-error Check has no native find narrowing.
  expect<number | undefined>(unknownValues.find(positive));
  // @ts-expect-error Native find calls the validator for holes with undefined.
  findChecked(sparse, forFilter);
  // @ts-expect-error Numeric-only predicate cannot inspect unknown array elements.
  filterChecked(unknownValues, limit);
  // @ts-expect-error With broad success evidence, preserve the original literal union.
  expect<1[]>(filterChecked(narrowValues, positive));
  // @ts-expect-error A mixed-schema callback cannot be assigned a Predicate.
  expect<Predicate<unknown>>(union);
  // @ts-expect-error Each variant of a union retains its own shape.
  expect<Check<unknown, { readonly a: string }>>(union);
  // @ts-expect-error A widened schema may be empty.
  expect<Check<unknown, { readonly tag: number }>>(widened);
  // @ts-expect-error Direct symbol keys have no struct runtime validation.
  struct({ [Symbol.iterator]: positive });
  const symbolUnion = flag ? { a: positive } : { [Symbol.iterator]: positive };
  // @ts-expect-error A symbol in any variant must be rejected.
  successStruct(symbolUnion);
  // @ts-expect-error A typed struct still has string-only schema fields.
  typedStruct<{ 0: number; id: number }>()({ 0: positive, id: positive });
  const mixedField = maybeOptional(flag);
  // @ts-expect-error A mixed marker does not fulfill a fixed optional field.
  typedStruct<{ tag?: string | number }>()({ tag: mixedField });
  // @ts-expect-error #542 still misclassifies an optional prototype-associated field.
  typedStruct<{ toString?: string }>()({ toString: optionalKey(isString) });
  // @ts-expect-error Mixed-first overload steals a normal guard call.
  expect<Predicate<2>>(andAllMixedFirst(isNumberPrimitive, ordinaryTuple));
  assert(positive, input);
  return expect<number>(input);
}
void controls;
