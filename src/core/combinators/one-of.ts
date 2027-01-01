import type {
  CheckBranches,
  CheckPair,
  Validator,
  ValidatorInput,
  ValidatorSuccess
} from '../check-internals';
import type {
  Check,
  GuardedOf,
  GuardedWithin,
  Predicate,
  Refinement
} from '@/types';

/**
 * Combines validators sharing an input domain.
 *
 * @param branches Validators evaluated until one passes.
 * @returns Union of successful types, carried by a Check if any branch is a Check.
 */
export function oneOf<Fs extends readonly Validator[]>(
  ...branches: Fs & CheckBranches<Fs>
): Check<ValidatorInput<Fs[number]>, ValidatorSuccess<Fs[number]>>;
export function oneOf<A, B extends A, C extends A>(
  ...branches: CheckPair<A, B, C>
): Check<A, B | C>;
export function oneOf<Fs extends readonly Predicate<unknown>[]>(
  ...guards: Fs
): Predicate<GuardedOf<Fs[number]>>;
export function oneOf<A, Fs extends readonly Predicate<A>[]>(
  ...guards: Fs
): (input: A) => input is GuardedWithin<Fs, A>;
export function oneOf<A, B extends A, Rest extends readonly Refinement<A, A>[]>(
  first: Refinement<A, B>,
  ...rest: Rest
): Refinement<A, B | GuardedOf<Rest[number]>>;
export function oneOf(
  ...refinements: readonly ((input: never) => boolean)[]
): (input: never) => boolean {
  return (input) => refinements.some((refinement) => refinement(input));
}
