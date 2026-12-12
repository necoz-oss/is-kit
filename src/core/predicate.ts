import type { Check, Refine } from '@/types';

/**
 * Marks a boolean condition as a check over its input domain.
 * @param test Condition applied to a value of type A.
 * @returns The original condition with success evidence for A.
 */
export function constraint<A>(test: (value: A) => boolean): Check<A, A> {
  // WHY: The callback's input type already bounds any successful value.
  return test as Check<A, A>;
}

/**
 * Converts a boolean predicate into a refinement preserving the input type.
 *
 * @param fn Boolean-returning function over a value of type A.
 * @returns Refinement equivalent to the provided predicate.
 */
export const predicateToRefine =
  <A>(fn: (value: A) => boolean): Refine<A, A> =>
  (value: A): value is A =>
    fn(value);
