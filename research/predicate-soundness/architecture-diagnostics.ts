import { and, isNumberPrimitive, safeParseWith, type Predicate } from 'is-kit';
import {
  andCheck,
  fromGuard,
  optionalField,
  structCheck,
  type Check
} from './validators.ts';

const limit = (value: number): boolean => value > 0;
const positive = andCheck(fromGuard(isNumberPrimitive), limit);
const legacy: Predicate<number> = positive; // expect TS2322
and(isNumberPrimitive, limit); // expect TS2769
safeParseWith(positive); // expect TS2769

function make(mode: boolean) {
  const string = fromGuard(
    (value: unknown): value is string => typeof value === 'string'
  );
  return structCheck({
    tag: mode ? optionalField(string) : fromGuard(isNumberPrimitive)
  });
}
type Output<T> = T extends Check<unknown, infer B> ? B : never;
const absent: Output<ReturnType<typeof make>> = {};
const explicitlyUndefined: Output<ReturnType<typeof make>> = { tag: undefined }; // expect exact TS2375
void [legacy, absent, explicitlyUndefined];
