import { expectError, expectNotAssignable, expectType } from 'tsd';
import { isString, isNumber } from '@/core/primitive';
import { optionalKey, struct } from '@/core/combinators';
import { optional } from '@/core/nullish';
import type { InferSchema, Predicate, SchemaField, SchemaShape } from '@/types';

// A runtime choice must retain both the possible value types and key presence.
declare const mode: boolean;
const conditionalFields = struct({
  required: isString,
  requiredUndefined: optional(isString),
  optional: optionalKey(isString),
  optionalUndefined: optionalKey(optional(isString)),
  same: mode ? optionalKey(isString) : isString,
  mixed: mode ? optionalKey(isString) : isNumber,
  requiredUnion: mode ? isString : isNumber,
  optionalUnion: mode ? optionalKey(isString) : optionalKey(isNumber),
  1: mode ? optionalKey(isString) : isNumber
});
type ConditionalOutput = Readonly<{
  required: string;
  requiredUndefined: string | undefined;
  optional?: string;
  optionalUndefined?: string | undefined;
  same?: string;
  mixed?: string | number;
  requiredUnion: string | number;
  optionalUnion?: string | number;
  1?: string | number;
}>;
expectType<Predicate<ConditionalOutput>>(conditionalFields);
declare let conditionalInput: unknown;
if (conditionalFields(conditionalInput)) {
  expectType<ConditionalOutput>(conditionalInput);
  expectNotAssignable<string>(conditionalInput.same);
  expectError((conditionalInput.same = 'changed'));
}
const explicitField:
  | ReturnType<typeof optionalKey<typeof isString>>
  | typeof isNumber = mode ? optionalKey(isString) : isNumber;
expectType<Predicate<Readonly<{ tag?: string | number }>>>(
  struct({ tag: explicitField }, { exact: true })
);
expectType<Predicate<Readonly<{ nested: Readonly<{ tag?: string }> }>>>(
  struct({ nested: struct({ tag: mode ? optionalKey(isString) : isString }) })
);

// Generic and union-shaped schemas retain their actual field alternatives.
declare function inferGeneric<S extends SchemaShape<S>>(
  schema: S
): InferSchema<S>;
const genericSchema = { tag: explicitField, id: isString };
expectType<Readonly<{ tag?: string | number; id: string }>>(
  inferGeneric(genericSchema)
);
declare const unionSchema:
  | { tag: typeof isString }
  | { tag: ReturnType<typeof optionalKey<typeof isNumber>> };
expectType<Predicate<Readonly<{ tag?: string | number }>>>(struct(unionSchema));
declare const widenedField: SchemaField;
expectType<Predicate<Readonly<{ tag?: unknown }>>>(
  struct({ tag: widenedField })
);

// Characterization of the unresolved false-branch regression in #529/#527.
function conditionalGuard(selected: boolean) {
  return struct({ tag: selected ? optionalKey(isString) : isString });
}
function characterizeFalseBranch(value: { tag?: string } | number) {
  if (!conditionalGuard(false)(value)) {
    // The compiler excludes the object even though runtime rejects {}.
    expectType<number>(value);
  }
}
void characterizeFalseBranch;

// =============================================
// describe: struct
// =============================================
// it: narrows to readonly object with specified fields
const userStructGuard = struct({ id: isString, age: isNumber } as const);
expectType<Predicate<Readonly<{ id: string; age: number }>>>(userStructGuard);

declare let structCandidate: unknown;
if (userStructGuard(structCandidate)) {
  expectType<Readonly<{ id: string; age: number }>>(structCandidate);
}

// it: preserves required-only inference and narrowing in exact mode
const exactUserStructGuard = struct({ id: isString, age: isNumber } as const, {
  exact: true
});
expectType<Predicate<Readonly<{ id: string; age: number }>>>(
  exactUserStructGuard
);

declare let exactStructCandidate: unknown;
if (exactUserStructGuard(exactStructCandidate)) {
  expectType<Readonly<{ id: string; age: number }>>(exactStructCandidate);
}

// it: marks optionalKey fields as optional properties
const userWithOptionalNickname = struct({
  id: isString,
  nickname: optionalKey(isString)
} as const);
expectType<Predicate<Readonly<{ id: string; nickname?: string }>>>(
  userWithOptionalNickname
);

declare let optionalCandidate: unknown;
if (userWithOptionalNickname(optionalCandidate)) {
  expectType<Readonly<{ id: string; nickname?: string }>>(optionalCandidate);
  expectType<string | undefined>(optionalCandidate.nickname);
}

// it: rejects symbol-keyed schemas because struct only enumerates string keys
const symbolKey = Symbol('symbol-key');
expectError(struct({ [symbolKey]: isString }));

// it: preserves inferred fields for schemas rejected only by runtime metadata
// Note: TypeScript does not model property ownership or enumerability. Runtime
// validation rejects these schemas before either inferred field can be claimed.
const nonEnumerableSchema = { id: isString };
Object.defineProperty(nonEnumerableSchema, 'id', { enumerable: false });
expectType<Predicate<Readonly<{ id: string }>>>(struct(nonEnumerableSchema));

const inheritedSchema = Object.create({ id: isString }) as {
  id: typeof isString;
};
expectType<Predicate<Readonly<{ id: string }>>>(struct(inheritedSchema));

class InheritedSchema {
  get id() {
    return isString;
  }
}
expectType<Predicate<Readonly<{ id: string }>>>(struct(new InheritedSchema()));

// it: accepts own enumerable class fields
class OwnFieldSchema {
  id = isString;
}
expectType<Predicate<Readonly<{ id: string }>>>(struct(new OwnFieldSchema()));

// it: preserves numeric schema keys because JavaScript normalizes them to strings
const numericKeyStructGuard = struct({ 1: isString } as const);
expectType<Predicate<Readonly<{ 1: string }>>>(numericKeyStructGuard);

// it: composes key-level and value-level optional semantics
const userWithOptionalUndefinedNickname = struct({
  id: isString,
  nickname: optionalKey(optional(isString))
} as const);
expectType<Predicate<Readonly<{ id: string; nickname?: string | undefined }>>>(
  userWithOptionalUndefinedNickname
);

declare let optionalUndefinedCandidate: unknown;
if (userWithOptionalUndefinedNickname(optionalUndefinedCandidate)) {
  expectType<Readonly<{ id: string; nickname?: string | undefined }>>(
    optionalUndefinedCandidate
  );
  expectType<string | undefined>(optionalUndefinedCandidate.nickname);
}

// it: preserves readonly optional prototype-associated field types
const prototypeFields = struct({
  toString: optionalKey(isString),
  constructor: optionalKey(isString),
  valueOf: optionalKey(isString),
  hasOwnProperty: optionalKey(isString),
  ['__proto__']: optionalKey(isString)
});
expectType<
  Predicate<
    Readonly<{
      toString?: string;
      constructor?: string;
      valueOf?: string;
      hasOwnProperty?: string;
      __proto__?: string;
    }>
  >
>(prototypeFields);
declare let prototypeCandidate: unknown;
if (prototypeFields(prototypeCandidate)) {
  expectType<string | undefined>(prototypeCandidate.toString);
  prototypeCandidate.toString?.toUpperCase();
}
