import { andAll, isNumberPrimitive, isString, refineKey } from 'is-kit';

// Each line is intentionally rejected. The runner prints these diagnostics.
function twoSided(value: number | string) {
  if (!isNumberPrimitive(value)) return value.toFixed(); // expect TS2551
  return value.toUpperCase(); // expect TS2339
}
const hasStringKey = refineKey('value', isString);
andAll(isString, hasStringKey); // expect TS2769
void twoSided;
