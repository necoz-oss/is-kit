import { isString, optional, optionalKey, struct } from 'is-kit';

declare const mode: boolean;
const guard = struct({
  tag: mode ? optionalKey(isString) : isString,
  acceptsUndefined: optionalKey(optional(isString))
});
type Output<G> = G extends ((value: unknown) => value is infer T) ? T : never;
type Result = Output<typeof guard>;
const missing: Result = {};
const explicitUndefined: Result = { acceptsUndefined: undefined };
// @ts-expect-error: Exact optional properties do not permit explicit undefined here.
const invalid: Result = { tag: undefined };
void [missing, explicitUndefined, invalid];

declare const input: unknown;
if (guard(input)) {
  // @ts-expect-error: The conditional property may be absent.
  input.tag.toUpperCase();
  if ('tag' in input) {
    const tag: string = input.tag;
    void tag;
  }
}

// Characterize the unresolved false-branch regression under exact optionals.
function makeConditionalGuard(selected: boolean) {
  return struct({ tag: selected ? optionalKey(isString) : isString });
}
function characterizeFalseBranch(value: { tag?: string } | number) {
  if (!makeConditionalGuard(false)(value)) {
    const incorrectlyNarrowed: number = value;
    void incorrectlyNarrowed;
  }
}
void characterizeFalseBranch;
