import {
  and,
  andAll,
  arrayOf,
  define,
  discriminatedUnion,
  equals,
  equalsKey,
  guardIn,
  hasKey,
  isAsyncIterable,
  isIterable,
  isNumber,
  isNumberPrimitive,
  isPositive,
  isPromiseLike,
  isString,
  isTypedArray,
  lazy,
  mapOf,
  nonEmptyArrayOf,
  nonNull,
  not,
  nullable,
  nullish,
  oneOf,
  optional,
  optionalKey,
  or,
  predicateToRefine,
  recordOf,
  refineDefinedKey,
  refineIndex,
  refineKey,
  required,
  setOf,
  struct,
  tupleOf,
  typedStruct,
  type Predicate,
  type Refine
} from 'is-kit';

// Observations of today's declarations. Keep this outside the package test suites.
function log<T>(label: string, value: T): void {
  console.log(label, value);
}

function scalar(label: string, guard: Refine<number | string, number>) {
  const probe = (value: number | string) => {
    if (guard(value)) log<number>(label + ' true', value);
    else log<string>(label + ' false', value);
  };
  probe(1);
  probe(-1);
}

const positive = predicateToRefine<number>((n) => n > 0);
scalar('and', and(isNumberPrimitive, positive));
scalar('andAll', andAll(isNumberPrimitive, positive));
scalar('guardIn', guardIn<number | string>()(isPositive));

function alternatives(guard: Predicate<number | string>, label: string) {
  function probe(value: number | string | boolean) {
    if (guard(value)) log<number | string>(label + ' true', value);
    else log<boolean>(label + ' false', value);
  }
  probe('s');
  probe(-1);
}
alternatives(or(isString, isPositive), 'or');
alternatives(oneOf(isString, isPositive), 'oneOf');
log('or with complete numeric arm', or(isPositive, isNumberPrimitive)(-1));

// The previous phase tested not(isPositive) directly. Check propagation into
// a success-only consumer, and an independent failure with a sound input guard.
const nonPositiveAsString = not<number | string, number>(isPositive);
const selected: string[] = [1, -1, 's'].filter(nonPositiveAsString);
log('filter after not', selected);

function literalComplement(value: string) {
  if (!not<string, 'a'>(equals('a'))(value))
    log<never>('literal complement false', value);
}
literalComplement('a');

const widened: Predicate<string> = equals('a');
function widePredicate(value: string) {
  if (!widened(value)) log<never>('widened predicate false', value);
}
widePredicate('b');

type Wide = { id: string };
type Narrow = { id: 'a' };
const isKnownA: Refine<Wide, Narrow> = (value): value is Narrow =>
  value.id === 'a';
function structuralComplement(value: Wide) {
  if (!not<Wide, Narrow>(isKnownA)(value))
    log<never>('structural complement false', value);
}
structuralComplement({ id: 'a' });

function collection<T>(
  label: string,
  guard: Predicate<T>,
  accepted: T,
  rejected: T
) {
  function probe(value: T | string) {
    if (guard(value)) log<T>(label + ' true', value);
    else log<string>(label + ' false', value);
  }
  probe(accepted);
  probe(rejected);
}
collection('arrayOf', arrayOf(isPositive), [1], [-1]);
collection('nonEmptyArrayOf', nonEmptyArrayOf(isPositive), [1], [-1]);
collection('tupleOf', tupleOf(isPositive), [1], [-1]);
collection(
  'mapOf',
  mapOf(isString, isPositive),
  new Map([['k', 1]]),
  new Map([['k', -1]])
);
collection('setOf', setOf(isPositive), new Set([1]), new Set([-1]));
collection('recordOf', recordOf(isString, isPositive), { k: 1 }, { k: -1 });

// No element callback is wrong here. Width alone invalidates the false branch.
collection(
  'recordOf narrowed keys',
  recordOf(equals('id'), isString),
  { id: 'ok' },
  { id: 'ok', extra: 1 } as { id: string }
);
class InheritedId {
  get id() {
    return 'ok';
  }
}
collection(
  'struct ownership',
  struct({ id: isString }),
  { id: 'ok' },
  new InheritedId()
);
collection(
  'typedStruct child',
  typedStruct<{ id: number }>()({ id: isPositive }),
  { id: 1 },
  { id: -1 }
);
collection(
  'nested optionalKey',
  struct({ nested: struct({ n: optionalKey(isPositive) }) }),
  { nested: {} },
  { nested: { n: -1 } }
);
collection('hasKey ownership', hasKey('id'), { id: 'ok' }, new InheritedId());

type Box = { n: number } | { text: string };
const withPositive = refineKey('n', isPositive);
const withDefinedPositive = refineDefinedKey('n', isPositive);
function refineProperty(value: { n: number }) {
  if (!withPositive(value)) log<never>('refineKey false', value);
  if (!withDefinedPositive(value)) log<never>('refineDefinedKey false', value);
}
refineProperty({ n: -1 });

function refineElement(value: readonly [number] | readonly string[]) {
  const isPositiveAtZero = refineIndex(
    0,
    guardIn<number | string>()(isPositive)
  );
  if (!isPositiveAtZero(value))
    log<readonly string[]>('refineIndex false', value);
}
refineElement([-1]);

type Tree = { readonly value: number; readonly children: readonly Tree[] };
const tree: Predicate<Tree> = lazy(() =>
  struct({ value: isPositive, children: arrayOf(tree) })
);
collection(
  'recursive lazy',
  tree,
  { value: 1, children: [] },
  {
    value: 1,
    children: [{ value: -1, children: [] }]
  }
);

function nullableProbe(value: number | string | null) {
  if (nullable(isPositive)(value)) log<number | null>('nullable true', value);
  else log<string>('nullable false', value);
}
function optionalProbe(value: number | string | undefined) {
  if (optional(isPositive)(value))
    log<number | undefined>('optional true', value);
  else log<string>('optional false', value);
}
function nullishProbe(value: number | string | null | undefined) {
  if (nullish(isPositive)(value))
    log<number | null | undefined>('nullish true', value);
  else log<string>('nullish false', value);
}
nullableProbe(null);
nullableProbe(-1);
optionalProbe(undefined);
optionalProbe(-1);
nullishProbe(null);
nullishProbe(-1);
scalar('nonNull of nullable', nonNull(nullable(isPositive)));
scalar('required of optional', required(optional(isPositive)));
const acceptUnknown: Predicate<unknown> = (_value): _value is unknown => true;
function broadRemoval(value: string | null | undefined) {
  if (!nonNull(acceptUnknown)(value))
    log<never>('nonNull unknown false', value);
  if (!required(acceptUnknown)(value))
    log<never>('required unknown false', value);
}
broadRemoval(null);
broadRemoval(undefined);

type Event = { kind: 'created'; id: number } | { kind: 'removed'; id: number };
const event = discriminatedUnion<Event>()('kind', ['created', 'removed'], {
  created: struct({ kind: equals('created'), id: isPositive }),
  removed: struct({ kind: equals('removed'), id: isNumberPrimitive })
});
collection<Event>(
  'discriminatedUnion',
  event,
  { kind: 'created', id: 1 },
  { kind: 'created', id: -1 }
);

const misleading = define<string>(
  (value): value is number => typeof value === 'number'
);
function positiveLeak(value: unknown) {
  const shape = struct({ id: or(misleading, isNumber) });
  // A non-finite number would be excluded by isNumber, but admitted by misleading.
  if (shape(value))
    log<string | number>('combined output (number masks error)', value.id);
  const wrapped = struct({ id: lazy(() => misleading) });
  if (wrapped(value)) log<string>('define / lazy / struct true', value.id);
}
positiveLeak({ id: Infinity });

const badIterator: unknown = { [Symbol.iterator]: () => 3 };
const iterables = [badIterator];
if (arrayOf(isIterable)(iterables)) {
  try {
    log('arrayOf isIterable contents', [...iterables[0]]);
  } catch (error) {
    log('arrayOf isIterable contents throws', error instanceof TypeError);
  }
}
const keyEquals = equalsKey('id', 'ok');
const idOnly: unknown = { id: 'ok' };
if (keyEquals<{ id: string; extra: number }>(idOnly)) {
  log<number>('equalsKey unchecked field', idOnly.extra);
}
function iterableFalse(value: string | number) {
  if (!isIterable(value)) log<number>('isIterable string false', value);
}
iterableFalse('hello');

function protocolChecks() {
  const fakeAsync: unknown = { [Symbol.asyncIterator]: () => 3 };
  if (isAsyncIterable(fakeAsync))
    log('async iterator returns', typeof fakeAsync[Symbol.asyncIterator]());
  const fakeThen: unknown = { then: () => 3 };
  if (isPromiseLike(fakeThen))
    log('then returns', typeof fakeThen.then(() => 'ok'));
  function typedView(view: ArrayBufferView | string) {
    if (!isTypedArray(view)) log<string>('DataView in false branch', view);
  }
  typedView(new DataView(new ArrayBuffer(8)));
}
protocolChecks();

const hasN = (value: Box): value is { n: number } => 'n' in value;
const equalsOne = (n: number): n is 1 => n === 1;
const hasOne = refineKey('n', equalsOne);
const ordered: Refine<Box, { n: 1 }> = andAll(hasN, hasOne);
log('ordered refinement', ordered({ n: 1 }));
function genericTuple<A, B extends A, C extends B, D extends C>(
  precondition: Refine<A, B>,
  steps: readonly [Refine<B, C>, Refine<C, D>]
): Refine<A, D> {
  const result = andAll(precondition, steps);
  return result;
}
const keepOne = (value: { n: 1 }): value is { n: 1 } => value.n === 1;
log('generic readonly chain', genericTuple(hasN, [hasOne, keepOne])({ n: 1 }));
const genericTupleOf = <const G extends readonly Predicate<unknown>[]>(
  ...guards: G
) => tupleOf(...guards);
function tupleProbe(value: unknown) {
  if (genericTupleOf(isString, isNumberPrimitive)(value))
    log<readonly [string, number]>('generic tupleOf', value);
}
tupleProbe(['ok', 1]);

function emptyOrProbe(value: string) {
  if (!or()(value)) log<never>('empty or false', value);
}
emptyOrProbe('input');
log('empty oneOf false', oneOf()('input'));

function recordPrototypeProbe(value: unknown) {
  if (recordOf(isString, isNumberPrimitive)(value)) {
    const key: string = 'toString';
    log<number>('recordOf inherited value', value[key]);
  }
}
recordPrototypeProbe({});

function brandedMapProbe(value: unknown) {
  if (mapOf(isString, isNumberPrimitive)(value))
    log('mapOf missing method', typeof value.get);
}
const mapWithoutPrototype = new Map([['k', 1]]);
Object.setPrototypeOf(mapWithoutPrototype, null);
brandedMapProbe(mapWithoutPrototype);

const order: string[] = [];
const sentinel = new Error('sentinel');
const first = define<number>((value) => {
  order.push('first');
  return typeof value === 'number';
});
const second = predicateToRefine<number>((value) => {
  order.push('second');
  return value > 0;
});
const raises = predicateToRefine<number>(() => {
  order.push('raises');
  throw sentinel;
});
const chain = andAll(first, second, raises);
chain('skip both');
chain(-1);
try {
  chain(1);
} catch (error) {
  log('same exception', error === sentinel);
}
log('chain order', order.join(','));
const mark = (label: string, result: boolean): Predicate<number> =>
  define<number>(() => {
    order.push(label);
    return result;
  });
order.length = 0;
or(
  mark('or false', false),
  mark('or true', true),
  mark('or skipped', false)
)(1);
oneOf(mark('oneOf true', true), mark('oneOf skipped', false))(1);
optional(mark('nullish skipped', false))(undefined);
const field = optionalKey(first);
log('optionalKey retains callback', field.guard === first);
log('alternative order', order.join(','));
