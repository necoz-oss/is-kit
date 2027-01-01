import {
  and,
  andAll,
  oneOf,
  or,
  constraint,
  isNumberPrimitive,
  isString,
  safeParse,
  safeParseWith
} from 'is-kit';
import type { Guard, ParseResult, Refine, Refinement } from 'is-kit';

// =============================================
// describe: packed callable compatibility
// =============================================
// Note: Ordinary Guard, Refine, and Check usage remains valid. Independently
// implemented Guard-only substitutes for `and` and `safeParseWith` are
// expected to fail assignment to the expanded public callable types.
// This fixture does not treat unsafe `safeParse` substitution as a
// passing public contract.

const parsed = safeParse(isString, 'ok');
const parser = safeParseWith(isString);
const composed = and(isString, (value): value is 'ok' => value === 'ok');
const positive = and(
  isNumberPrimitive,
  constraint((value: number) => value > 0)
);
const parsedCheck = safeParse(positive, 1);
const parsePositive = safeParseWith(positive);

export { and, safeParse, safeParseWith };
export const forwardedAnd: typeof and = and;
export const forwardedParse: typeof safeParse = safeParse;
export const forwardedParseWith: typeof safeParseWith = safeParseWith;

function parseWith<T>(guard: Guard<T>): (value: unknown) => ParseResult<T>;
function parseWith<A, B extends A>(
  guard: Refine<A, B>
): (value: A) => ParseResult<B>;
function parseWith(guard: (value: unknown) => boolean) {
  return (value: unknown) => safeParse(guard, value);
}

const compose =
  <A, B extends A, C extends B>(
    first: Refinement<A, B>,
    second: Refine<NoInfer<B>, C>
  ): Refinement<A, C> =>
  (value): value is C =>
    first(value) && second(value);

// @ts-expect-error Guard-only and substitutes are not assignable to the expanded callable.
const legacyAnd: typeof and = compose;
// @ts-expect-error Guard-only safeParseWith substitutes are not assignable to the expanded callable.
const legacyParseWith: typeof safeParseWith = parseWith;

void parsed;
void parser;
void composed;
void parsedCheck;
void parsePositive;
void legacyAnd;
void legacyParseWith;

// it: expanded callables still serve Guard-only consumers
type GuardChain = <A, B extends A>(
  first: Guard<A>,
  next: Refine<A, B>
) => Guard<B>;
type GuardUnion = <A, B>(first: Guard<A>, second: Guard<B>) => Guard<A | B>;
export const guardChain: GuardChain = andAll;
export const guardOr: GuardUnion = or;
export const guardOneOf: GuardUnion = oneOf;

declare const onlyGuards: GuardUnion;
// @ts-expect-error A Guard-only adapter cannot forward Check branches.
export const incompleteOr: typeof or = onlyGuards;
// @ts-expect-error A Guard-only adapter cannot forward Check branches.
export const incompleteOneOf: typeof oneOf = onlyGuards;
