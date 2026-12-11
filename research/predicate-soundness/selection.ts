import type { Check } from './validators.ts';

// Keep existing array precision as well as validated evidence. The extra call
// signature constrains the input without preventing B from being inferred.
export function filterChecked<T, A, B extends A>(
  values: readonly T[],
  test: Check<A, B> & ((value: NoInfer<T>) => boolean)
): (T & B)[] {
  return values.filter((value): value is T & B => test(value));
}

export function findChecked<T, A, B extends A>(
  values: readonly T[],
  test: Check<A, B> & ((value: NoInfer<T> | undefined) => boolean)
): (T & B) | undefined {
  return values.find((value): value is T & B => test(value));
}
