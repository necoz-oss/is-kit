import { andAll, isNumberPrimitive, isString, refineKey } from 'is-kit';

// Each line is intentionally rejected. The runner prints these diagnostics.
function twoSided(value: number | string) {
  if (!isNumberPrimitive(value)) return value.toFixed();
  return value.toUpperCase();
}
const hasStringKey = refineKey('value', isString);
andAll(isString, hasStringKey); // This precondition supplies the wrong input.
void twoSided;
