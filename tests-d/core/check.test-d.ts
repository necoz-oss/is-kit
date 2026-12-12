import { expectError, expectNotAssignable, expectType } from 'tsd';
import {
  and,
  constraint,
  isNumberPrimitive,
  isString,
  safeParse,
  type Check,
  type ParseResult,
  type Predicate,
  type Refine,
  type Refinement
} from '../../src';

// =============================================
// describe: success-oriented checks
// =============================================
// it: infers the domain without creating narrower evidence
const numeric = constraint((value: number) => value > 0);
expectType<Check<number, number>>(numeric);
expectType<Check<number, number>>(
  constraint((value: number): value is 1 => value === 1)
);
const broad = constraint((value) => {
  expectType<unknown>(value);
  return typeof value === 'string';
});
expectType<Check<unknown, unknown>>(broad);

// it: keeps both invocation branches and a failed parse from narrowing the input
const positive = and(isNumberPrimitive, numeric);
expectType<Check<unknown, number>>(positive);
expectNotAssignable<Predicate<number>>(positive);
expectError(and(isString, numeric));

declare const input: number | string;
if (positive(input)) {
  expectType<number | string>(input);
} else {
  expectType<number | string>(input);
}

declare const unknownInput: unknown;
expectError(safeParse(numeric, unknownInput));
expectType<ParseResult<number>>(safeParse(numeric, 1));
const result = safeParse(positive, input);
expectType<ParseResult<number>>(result);
if (result.valid) {
  expectType<number>(result.value);
} else {
  expectType<number | string>(input);
  expectError(input.toUpperCase());
}

const erased: (value: unknown) => boolean = positive;
expectType<ParseResult<unknown>>(safeParse(erased, unknownInput));

function identity<T>(value: T): T {
  return value;
}
expectType<Check<unknown, number>>(identity(positive));

// it: composes checks and refinements in both orders
type Domain = number | string;
const isNumber: Refinement<Domain, number> = (value): value is number =>
  typeof value === 'number';
const isOne = (n: number): n is 1 => n === 1;
const anyValue = constraint((_value: unknown) => true);

expectType<Check<Domain, number>>(and(isNumber, numeric));
expectType<Check<unknown, number>>(and(anyValue, isNumberPrimitive));
expectType<Check<unknown, number>>(and(anyValue, positive));
expectError(and(anyValue, numeric));
expectError(and(numeric, (value: string): value is 'one' => value === 'one'));
const oneFromUnknown = and(isNumberPrimitive, isOne);
expectType<Check<unknown, 1>>(and(oneFromUnknown, numeric));
const checkedOne = and(positive, isOne);
expectType<Check<unknown, 1>>(and(checkedOne, isNumberPrimitive));
expectType<Check<unknown, 1>>(
  and(positive, (n): n is 1 => {
    expectType<number>(n);
    return n === 1;
  })
);

declare const evidence: Refinement<Domain, number> | Check<Domain, number>;
expectType<Check<Domain, number>>(and(evidence, numeric));
declare const oneEvidence: Refine<number, 1> | Check<number, 1>;
expectType<Check<unknown, 1>>(and(positive, oneEvidence));
expectType<Check<unknown, 1>>(
  and(and(isNumberPrimitive, numeric), oneEvidence)
);

// it: preserves explicit instantiation and legacy overload reflection
expectType<Check<Domain, number>>(
  and<Domain, number, number>(isNumber, numeric)
);
expectType<Predicate<1>>(and<number, 1>(isNumberPrimitive, isOne));
expectType<Refinement<Domain, 1>>(and<Domain, number, 1>(isNumber, isOne));
expectType<ParseResult<number>>(safeParse<unknown, number>(positive, input));

declare const andReturn: ReturnType<typeof and>;
declare const andParameters: Parameters<typeof and>;
declare const parseReturn: ReturnType<typeof safeParse>;
declare const parseParameters: Parameters<typeof safeParse>;
expectType<Refinement<unknown, unknown>>(andReturn);
type LegacyAnd = <A, B extends A, C extends B>(
  precondition: Refinement<A, B>,
  condition: Refine<NoInfer<B>, C>
) => Refinement<A, C>;
expectType<Parameters<LegacyAnd>>(andParameters);
expectType<ParseResult<unknown>>(parseReturn);
expectType<[fn: (value: unknown) => boolean, value: unknown]>(parseParameters);
