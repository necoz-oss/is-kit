import { expectType } from 'tsd';
import {
  and,
  andAll,
  constraint,
  isNumberPrimitive,
  isString,
  not,
  oneOf,
  or,
  safeParse,
  safeParseWith,
  type Check,
  type ParseResult,
  type Refine
} from '@/index';

// =============================================
// describe: two-sided partitions
// =============================================
// it: preserves both sides for Guard-only compositions
const xy = (v: unknown): v is 'x' | 'y' => v === 'x' || v === 'y';
const x = (v: unknown): v is 'x' => v === 'x';
declare const value: 'x' | 'y' | number | boolean;
for (const guard of [and(xy, x), andAll(xy, x)]) {
  if (guard(value)) expectType<'x'>(value);
  else expectType<'y' | number | boolean>(value);
}
for (const guard of [
  or(isString, isNumberPrimitive),
  oneOf(isString, isNumberPrimitive)
]) {
  if (guard(value)) expectType<'x' | 'y' | number>(value);
  else expectType<boolean>(value);
}

// =============================================
// describe: ordered successful evidence
// =============================================
// it: intersects wider outputs and preserves the initial input
type Domain = string | number;
declare const text: Check<Domain, string>;
declare const maybeX: Check<unknown, 'x' | number>;
const nonempty = constraint<string>((v) => v.length > 0);
const onlyX = constraint<'x'>((v) => v === 'x');
expectType<Check<Domain, 'x'>>(and(text, maybeX));
expectType<Check<Domain, 'x'>>(andAll(text, maybeX, onlyX));
expectType<Check<Domain, 'x'>>(andAll(text, [nonempty, xy, x, onlyX]));
expectType<Check<unknown, 'x'>>(andAll(isString, nonempty, x));
expectType<Check<Domain, 'x'>>(andAll(text, x));
const numeric = constraint<number>((n) => n > 0);
// @ts-expect-error A number check cannot consume a string.
and(isString, numeric);
// @ts-expect-error Nonempty strings need not be x.
andAll(isString, nonempty, onlyX);
// @ts-expect-error Tuple stages must also accept the previous output.
andAll(text, [xy, onlyX] as const);

// =============================================
// describe: shared input and parsing
// =============================================
// it: supports either order and all-Check branches
const positive = and(
  isNumberPrimitive,
  constraint<number>((n) => n > 0)
);
const mixed = or(isString, positive);
expectType<Check<unknown, Domain>>(mixed);
expectType<Check<unknown, Domain>>(oneOf(positive, isString));
expectType<Check<Domain, Domain>>(oneOf(text, positive));
expectType<Check<Domain, Domain>>(or(positive, text));
expectType<Check<string, string>>(or(isString, nonempty));
const alternatives = oneOf(text, positive);
const nested = andAll(mixed, alternatives, isString, nonempty);
expectType<Check<unknown, Domain>>(or(isString, andAll(positive, numeric)));
expectType<Check<unknown, string>>(
  andAll(or(isString, positive), isString, nonempty)
);
expectType<Check<unknown, string>>(nested);
declare const input: Domain;
if (nested(input)) expectType<Domain>(input);
else expectType<Domain>(input);
expectType<Domain[]>([input].filter(nested));
expectType<ParseResult<string>>(safeParse(nested, input));
expectType<(value: Domain) => ParseResult<'x'>>(safeParseWith(andAll(text, x)));
declare const zero: Refine<number, 0>;
// @ts-expect-error No shared input between string and number.
or(nonempty, numeric);
// @ts-expect-error The guard cannot bridge incompatible branch domains.
oneOf(isString, nonempty, zero);
// @ts-expect-error A shared string input cannot accept a number.
or(isString, nonempty)(1);
// @ts-expect-error Plain booleans carry no evidence.
oneOf(positive, (_v: unknown): boolean => true);

// =============================================
// describe: negation
// =============================================
// it: retains only the original domain, even for disjoint literals
expectType<Check<unknown, unknown>>(not(isString));
expectType<Check<number, number>>(not(numeric));
expectType<Check<Domain, Domain>>(not(text));
expectType<Check<'x' | 'y', 'x' | 'y'>>(not<'x' | 'y', 'x'>(x));
// it: Exclude leaves number intact, but zero can reach the negative branch
const stringOrZero = (v: Domain): v is string | 0 =>
  typeof v === 'string' || v === 0;
const negated = not(stringOrZero);
expectType<Check<Domain, Domain>>(negated);
if (negated(input)) expectType<Domain>(input);
else expectType<Domain>(input);
// it: Exclude<number, 0> would make the reachable zero branch never
declare const n: number;
if (!not(zero)(n)) expectType<number>(n);

// =============================================
// describe: callable alternatives
// =============================================
declare const selected: typeof positive | typeof isString;
expectType<Check<unknown, Domain>>(andAll(selected));
expectType<Check<unknown, Domain>>(or(selected, isString));
expectType<Check<unknown, unknown>>(not(selected));
declare const alternativeSteps:
  | readonly [typeof nonempty]
  | readonly [typeof numeric];
// @ts-expect-error One possible tuple passes strings to a number validator.
andAll(text, alternativeSteps);

function genericChecks<A, B extends A, C extends B>(
  first: Check<A, B>,
  step: Check<B, C>
) {
  expectType<Check<A, C>>(andAll(first, step));
  expectType<Check<A, A>>(not(first));
}
function genericBranches<A, B extends A, C extends A>(
  first: Check<A, B>,
  other: Refine<A, C>
) {
  expectType<Check<A, B | C>>(or(first, other));
  expectType<Check<A, B | C>>(oneOf(other, first));
}
// @ts-expect-error Spread must check all possible steps.
andAll(text, ...alternativeSteps);
const inline = andAll(
  or(isString, positive),
  oneOf(text, positive),
  isString,
  nonempty
);
expectType<Check<unknown, string>>(inline);
const finitePositive = andAll(
  isNumberPrimitive,
  constraint<number>(Number.isFinite),
  constraint<number>((n) => n > 0)
);
expectType<Check<unknown, number>>(finitePositive);
