import {
  and,
  andAll,
  arrayOf,
  assert,
  define,
  equals,
  equalsKey,
  isIterable,
  isMap,
  isNumber,
  isNumberPrimitive,
  isPositive,
  isString,
  lazy,
  not,
  optional,
  optionalKey,
  or,
  predicateToRefine,
  recordOf,
  safeJsonParse,
  safeParse,
  safeParseWith,
  struct,
  toStandardSchema,
  typedStruct,
  type ParseResult,
  type Predicate,
  type Refinement
} from 'is-kit';
import {
  andAllCheck,
  andCheck,
  arrayCheck,
  assertCheck,
  constraint,
  filterCheck,
  findCheck,
  fromGuard,
  jsonCheck,
  lazyCheck,
  notCheck,
  optionalField,
  orCheck,
  parseCheck,
  parseCheckWith,
  readOwn,
  standardCheck,
  structCheck,
  typedStructCheck,
  type Check
} from './validators.ts';

function expect<T>(value: T): T {
  return value;
}
function log(label: string, value: unknown): void {
  console.log(label, value);
}

// A. Declaration-only boundaries over the real implementations.
const emptyOr: Predicate<never> = or() as unknown as Predicate<never>;
const returnNoFalseClaim: (value: number | string) => boolean = not<
  number | string,
  number
>(isPositive);
const shallowIterator: (value: unknown) => boolean = isIterable;
const idMatch: Predicate<Record<'id', 'ok'>> = equalsKey('id', 'ok');
log('equalsKey local positive boundary', idMatch({ id: 'ok' }));
log('targeted declarations', [
  emptyOr('a'),
  returnNoFalseClaim(-1),
  shallowIterator({ [Symbol.iterator]: () => 3 })
]);

type Mode = 'a' | 'b';
const notAOnPartition = not<Mode, 'a'>(equals('a'));
function partition(value: Mode) {
  return notAOnPartition(value) ? expect<'b'>(value) : expect<'a'>(value);
}
log('disjoint negation', [partition('a'), partition('b')]);

// B. Typed boolean constraints keep their input domain. A boolean return
// annotation is useful even in compilers with inferred type predicates.
const positiveLimit: (value: number) => boolean = (value) => value > 0;
const finiteLimit: (value: number) => boolean = Number.isFinite;
const booleanPositive = (value: unknown): boolean =>
  isNumberPrimitive(value) && finiteLimit(value) && positiveLimit(value);
function booleanWorkflow(value: number | string) {
  if (booleanPositive(value)) {
    expect<number | string>(value);
    // @ts-expect-error A boolean call has no success narrowing.
    expect<number>(value);
  }
  if (isNumberPrimitive(value)) {
    if (!positiveLimit(value)) expect<number>(value);
    else expect<number>(value);
  }
  const numbers = [value].filter(isNumberPrimitive).filter(positiveLimit);
  return expect<number[]>(numbers);
}
log('boolean direct and split filter', [
  booleanPositive(-1),
  booleanPositive(Infinity),
  booleanWorkflow(1)
]);
log('boolean parse has unknown output', safeParse(booleanPositive, 1));
const num = fromGuard(isNumberPrimitive);
const text = fromGuard(isString);

// C. Callables retain output when used through success consumers.
const finite = andCheck(num, finiteLimit);
const positive = andAllCheck(num, [
  constraint(finiteLimit),
  constraint(positiveLimit)
]);
const custom: Predicate<'ok'> = define(
  (value): value is 'ok' => value === 'ok'
);
const positiveOrOk = orCheck(positive, fromGuard(custom));
function inspect(input: number | string) {
  if (positive(input)) {
    // @ts-expect-error Boolean validation keeps the original type here, even on success.
    expect<number>(input);
  } else {
    // @ts-expect-error The numeric member remains possible here.
    expect<string>(input);
  }
  const result = parseCheck(positive, input);
  if (result.valid) return expect<number>(result.value);
  return expect<number | string>(input);
}
function inputOfUnknown(input: unknown) {
  const validated = parseCheck(positiveOrOk, input);
  if (validated.valid) return expect<number | 'ok'>(validated.value);
  return 'rejected';
}
const values: unknown[] = [-1, 'ok', 2, Infinity, 'other'];
log('check results', [
  inspect(-1),
  parseCheck(finite, Infinity),
  inputOfUnknown('ok')
]);
log('filter and find', [
  filterCheck(values, positiveOrOk),
  findCheck(values, positive)
]);
log('native filter and find', [values.filter(positive), values.find(positive)]);

const overlap: Refinement<{ id: string }, { id: 'a' }> = (
  value
): value is { id: 'a' } => value.id === 'a';
log('check negation broad results', [
  parseCheck(notCheck(positive), -1),
  parseCheck(notCheck<string>(equals('a')), 'a'),
  parseCheck(notCheck<string>(equals('a')), 'b'),
  parseCheck(notCheck(overlap), { id: 'a' }),
  parseCheck(notCheck(overlap), { id: 'b' })
]);

const wrappedNegation = fromGuard(not<number | string, number>(isPositive));
log(
  'adapting an unsafe positive claim',
  expect<ParseResult<string>>(parseCheck(wrappedNegation, -1))
);
const escaped = define<number>(positive);
function boolEscape(value: number | string) {
  if (!escaped(value))
    log(
      'explicit define boundary reintroduces exclusion',
      expect<string>(value)
    );
}
boolEscape(-1);

function generic<A, B extends A>(check: Check<A, B>, input: A): ParseResult<B> {
  const parsed = parseCheckWith(check);
  return parsed(input);
}
function ordered<A, B extends A, C extends B, D extends C>(
  first: Check<A, B>,
  steps: readonly [Check<B, C>, Check<C, D>],
  input: A
): ParseResult<D> {
  return parseCheck(andAllCheck(first, steps), input);
}
const one = (n: number): n is 1 => n === 1;
const orderedResult = ordered(
  num,
  [constraint(finiteLimit), fromGuard(one)],
  1
);
expect<ParseResult<1>>(orderedResult);
log('generic ordered result', orderedResult);

const exact = structCheck({ id: text }, { exact: true });
const extra = { id: 'ok', extra: true };
function exactFailure(input: { id: string } | string) {
  const result = parseCheck(exact, input);
  if (result.valid) return expect<string>(result.value.id);
  // @ts-expect-error A rejected object can still contain a string id.
  return expect<string>(input);
}
log('exact rejects extra keys', [exact(extra), exactFailure(extra)]);

function dynamic(mode: boolean) {
  const tag = mode ? optionalField(text) : num;
  return structCheck({ tag });
}
function onlyString(mode: boolean) {
  return structCheck({ tag: mode ? optionalField(text) : text });
}
function optionality(input: { tag?: string } | number) {
  const result = parseCheck(onlyString(false), input);
  if (result.valid) return result.value.tag;
  // @ts-expect-error Required mode can reject the optional object constituent.
  expect<number>(input);
  return input;
}
function conditionalTypes(input: unknown) {
  const result = parseCheck(dynamic(true), input);
  if (!result.valid) return;
  expect<{ readonly tag?: string | number }>(result.value);
  // @ts-expect-error The key may be absent.
  expect<{ readonly tag: string | number }>(result.value);
  // @ts-expect-error Successful outputs retain readonly properties.
  result.value.tag = 'mutated';
}
const nested = typedStructCheck<{
  payload: { readonly tag?: string | number };
  count?: number;
}>()({
  payload: dynamic(true),
  count: optionalField(positive)
});
const nestedResult = generic(nested, { payload: {}, count: 1 });
if (nestedResult.valid)
  expect<string | number | undefined>(nestedResult.value.payload.tag);
log('conditional schema', [
  dynamic(true)({}),
  dynamic(true)({ tag: undefined }),
  dynamic(true)({ tag: 'x' }),
  dynamic(false)({}),
  dynamic(false)({ tag: 1 }),
  optionality({})
]);
const optionalUndefined = structCheck({
  tag: optionalField(fromGuard(optional(isString)))
});
log(
  'optional field that accepts explicit undefined',
  optionalUndefined({ tag: undefined })
);
log('nested typedStruct', [
  nestedResult,
  parseCheck(nested, { payload: {}, count: -1 })
]);

type Tree = { readonly value: number; readonly children: readonly Tree[] };
const tree: Check<unknown, Tree> = lazyCheck(() =>
  structCheck({
    value: positive,
    children: arrayCheck(tree)
  })
);
log('recursive checks', [
  parseCheck(tree, { value: 1, children: [] }),
  parseCheck(tree, { value: 1, children: [{ value: -1, children: [] }] })
]);

const keyRestricted = fromGuard(recordOf(equals('id'), isString));
const keyResult = parseCheck(keyRestricted, { id: 'ok' });
if (keyResult.valid) expect<string | undefined>(keyResult.value.id);
log('record key check', [
  keyResult,
  parseCheck(keyRestricted, { id: 'ok', extra: 'x' }),
  readOwn({}, 'toString')
]);

// Wrapping a dishonest positive unchanged remains unsafe. This contrasting
// control uses malformed protocols and an actual JS brand with no methods.
const malformed = { [Symbol.iterator]: () => 3 };
const brandedMap = new Map([['k', 1]]);
Object.setPrototypeOf(brandedMap, null);
const inheritedProtocolClaims = [
  parseCheck(fromGuard(isIterable), malformed).valid,
  parseCheck(fromGuard(isMap), brandedMap).valid
];
const shallowProtocol = constraint<unknown>(isIterable);
const brandOnly = constraint<unknown>(isMap);
log('protocol and brand acceptance', [
  ...inheritedProtocolClaims,
  parseCheck(shallowProtocol, malformed).valid,
  parseCheck(brandOnly, brandedMap).valid,
  typeof brandedMap.get
]);

// D. Numeric evidence that remains true of the same immutable number.
declare const finiteBrand: unique symbol;
declare const positiveBrand: unique symbol;
type Finite = number & { readonly [finiteBrand]: 'finite' };
type Positive = Finite & { readonly [positiveBrand]: 'positive' };
const isFiniteEvidence: Predicate<Finite> = (value): value is Finite =>
  isNumber(value);
const isPositiveEvidence: Predicate<Positive> = (value): value is Positive =>
  isPositive(value);
const orderedBrand: Predicate<Positive> = and(
  isFiniteEvidence,
  (value: Finite): value is Positive => value > 0
);
const firstPositive = values.find(isPositiveEvidence);
const selectedBrand = values.filter(orderedBrand);
function repeated(value: Positive | string) {
  if (isPositiveEvidence(value)) return expect<Positive>(value);
  return expect<string>(value);
}
function uncheckedBrandOperations(value: Finite) {
  const sum = value + value;
  expect<number>(sum);
  // @ts-expect-error Number arithmetic does not preserve finite evidence.
  expect<Finite>(sum);
  return sum;
}
const large: unknown = Number.MAX_VALUE;
if (isFiniteEvidence(large))
  log('brand arithmetic may overflow', uncheckedBrandOperations(large));
if (firstPositive !== undefined)
  log('brand filter find repeat', [selectedBrand, repeated(firstPositive)]);
log('brand acceptance', [isPositiveEvidence(-1), isFiniteEvidence(Infinity)]);
const widenedBrand: Predicate<number> = isPositiveEvidence;
const widenedLiteral: Predicate<string> = equals('a');
function demonstrateWidening(value: number | string) {
  if (typeof value === 'number') {
    if (!widenedBrand(value))
      log('brand widening reaches never', expect<never>(value));
  } else if (!widenedLiteral(value)) {
    log('literal widening reaches never', expect<never>(value));
  }
}
demonstrateWidening(-1);
demonstrateWidening('b');
const tooStrictForFinite = and(
  isFiniteEvidence,
  predicateToRefine<Finite>((n) => n > 0)
);
function incompleteBrand(value: Finite) {
  if (!tooStrictForFinite(value))
    log('rejecting an already finite value', expect<never>(value));
}
const negative: unknown = -1;
if (isFiniteEvidence(negative)) incompleteBrand(negative);
if (firstPositive !== undefined) {
  const data = { n: firstPositive };
  const alias: { n: number } = data;
  alias.n = -1;
  log('mutable alias invalidates field evidence', [
    data.n,
    isPositiveEvidence(data.n)
  ]);
}

const brandedStruct = struct({ id: isPositiveEvidence }, { exact: true });
const typedBrand = typedStruct<{ id: number }>()({ id: isPositiveEvidence });
const brandedOrText = or(isPositiveEvidence, isString);
const brandChain = andAll(
  isNumberPrimitive,
  isFiniteEvidence,
  isPositiveEvidence
);
const brandNested = struct({ inner: lazy(() => typedBrand) });
type BrandTree = {
  readonly value: Positive;
  readonly children: readonly BrandTree[];
};
const brandTree: Predicate<BrandTree> = lazy(() =>
  struct({ value: isPositiveEvidence, children: arrayOf(brandTree) })
);
function assertBrand(input: unknown) {
  assert(isPositiveEvidence, input);
  return expect<Positive>(input);
}

const knownPositiveOrText = not<Positive | string, Positive>(
  isPositiveEvidence
);
const numberOrText = not<number | string, Positive>(isPositiveEvidence);
function broadNegatedBrand(value: number | string) {
  if (!numberOrText(value))
    log(
      'negating a brand inside broad number reaches never',
      expect<never>(value)
    );
}
broadNegatedBrand(2);
if (firstPositive !== undefined) {
  const shaped = { id: firstPositive, extra: true };
  function exactBrandFailure(value: { id: Positive } | string) {
    if (!brandedStruct(value))
      log('brand cannot make exact shape complete', expect<string>(value));
  }
  exactBrandFailure(shaped);
  log('brand composition and adapters', [
    brandChain(firstPositive),
    knownPositiveOrText(firstPositive),
    knownPositiveOrText('a'),
    expect<ParseResult<Positive | string>>(safeParse(brandedOrText, 'a')),
    expect<ParseResult<Positive>>(
      safeParseWith(isPositiveEvidence)(firstPositive)
    ),
    expect<ParseResult<Positive>>(safeJsonParse('2', isPositiveEvidence)),
    toStandardSchema(isPositiveEvidence)['~standard'].validate(firstPositive),
    safeParse(brandNested, { inner: { id: firstPositive } }),
    safeParse(brandTree, {
      value: firstPositive,
      children: [{ value: -1, children: [] }]
    }),
    assertBrand(firstPositive)
  ]);
}

// E. Existing success consumers are usable today when the guard has a valid
// positive claim and the caller never uses its complement.
function existing(input: number | string) {
  const parsed = safeParse(isPositive, input);
  const curried = safeParseWith(isPositive)(input);
  const json = safeJsonParse('2', isPositive);
  if (parsed.valid) expect<number>(parsed.value);
  else {
    // @ts-expect-error A failed parse on a union leaves numbers possible.
    expect<string>(input);
  }
  if (curried.valid) expect<number>(curried.value);
  if (json.valid) expect<number>(json.value);
  const schema = toStandardSchema(isPositive);
  return [parsed, curried, json, schema['~standard'].validate(input)];
}
function asserted(input: unknown) {
  assert(isPositive, input);
  return expect<number>(input);
}
function assertedCheck(input: unknown) {
  assertCheck(positive, input);
  return expect<number>(input);
}
log('existing success consumers', [existing(-1), asserted(2)]);
log('check success consumers', [
  jsonCheck('{"payload":{},"count":1}', nested),
  jsonCheck('{', nested),
  jsonCheck('{"payload":{},"count":-1}', nested),
  assertedCheck(2),
  standardCheck(nested)['~standard'].validate({ payload: {} })
]);

// Object and result-returning views of the same proof. The result view
// allocates for each visited input when it is used as the filtering primitive.
const positiveObject = { test: positive, validate: parseCheckWith(positive) };
const matches = values.flatMap((value) => {
  const parsed = positiveObject.validate(value);
  return parsed.valid ? [parsed.value] : [];
});
expect<number[]>(matches);
log('object and tagged-result views', [positiveObject.test(-1), matches]);

// Order and exceptions are observable when validators consume other checks.
const events: string[] = [];
const sentinel = new Error('check error');
const tracked = andAllCheck(
  fromGuard((input: unknown): input is number => {
    events.push('number');
    return isNumberPrimitive(input);
  }),
  [
    constraint((input: number) => {
      events.push('positive');
      return input > 0;
    }),
    constraint<number>(() => {
      events.push('final');
      throw sentinel;
    })
  ]
);
tracked('skip');
tracked(-1);
let sameError = false;
try {
  tracked(2);
} catch (error) {
  sameError = error === sentinel;
}
log('check order and exception identity', [events, sameError]);

function boundaryTypes(input: unknown) {
  // A raw boolean or metadata callable cannot supply a legacy type predicate.
  // @ts-expect-error The corrected signature exposes no caller-selected parent.
  idMatch<{ id: 'ok'; unchecked: number }>(input);
  // @ts-expect-error Callable metadata is not a predicate.
  const exposed: Predicate<number> = positive;
  // @ts-expect-error No conversion via legacy and.
  and(isNumberPrimitive, positiveLimit);
  // @ts-expect-error No conversion via legacy andAll.
  andAll(isNumberPrimitive, positiveLimit);
  // @ts-expect-error No conversion via legacy or.
  or(isString, positive);
  // @ts-expect-error No conversion via legacy not.
  not(positive);
  // @ts-expect-error Legacy fields expect predicates.
  struct({ tag: positive });
  // @ts-expect-error Legacy typed fields expect predicates.
  typedStruct<{ tag: number }>()({ tag: positive });
  // @ts-expect-error Legacy lazy expects a predicate.
  lazy(() => positive);
  // @ts-expect-error Legacy optional marker expects a predicate.
  optionalKey(positive);
  // @ts-expect-error A boolean-only parser result does not infer a number.
  expect<ParseResult<number>>(safeParse(positive, input));
  // @ts-expect-error No boolean-only safeParseWith overload.
  safeParseWith(positive);
  // @ts-expect-error No boolean-only safeJsonParse overload.
  safeJsonParse('1', positive);
  // @ts-expect-error No boolean-only assert overload.
  assert(positive, input);
  // @ts-expect-error Standard Schema adapter currently requires a predicate.
  toStandardSchema(positive);
  // @ts-expect-error Coarse method-presence evidence does not certify iteration.
  expect<ParseResult<Iterable<unknown>>>(parseCheck(shallowProtocol, input));
  // @ts-expect-error A brand-only check does not certify public Map methods.
  expect<ParseResult<Map<unknown, unknown>>>(parseCheck(brandOnly, input));
  // @ts-expect-error Native filter has no narrowing overload for Check.
  expect<number[]>([input].filter(positive));
  // @ts-expect-error Native find has no narrowing overload for Check.
  expect<number | undefined>([input].find(positive));
  // @ts-expect-error A number callback cannot run after string evidence.
  andCheck(text, positiveLimit);
  // @ts-expect-error A number validator cannot be called on unknown.
  parseCheck(constraint(positiveLimit), input);
  // @ts-expect-error Rejects narrower input domains for object fields.
  structCheck({ tag: constraint(positiveLimit) });
  // @ts-expect-error Typed required keys cannot use optional markers.
  typedStructCheck<{ tag: string }>()({ tag: optionalField(text) });
  // @ts-expect-error Typed optional keys must use optional markers.
  typedStructCheck<{ tag?: string }>()({ tag: text });
  const mixed = input ? text : optionalField(text);
  // @ts-expect-error A mixed required/optional marker does not satisfy a fixed typed key.
  typedStructCheck<{ tag?: string }>()({ tag: mixed });
  // @ts-expect-error String output does not satisfy a numeric typed key.
  typedStructCheck<{ tag: number }>()({ tag: text });
  // @ts-expect-error Extra keys are forbidden in typed schemas.
  typedStructCheck<{ tag: string }>()({ tag: text, extra: text });
  return exposed;
}
void conditionalTypes;
void boundaryTypes;
