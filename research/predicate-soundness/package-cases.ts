import {
  isPositive,
  isNumber,
  isDate,
  predicateToRefine,
  not,
  equalsBy,
  isString,
  equals,
  oneOfValues,
  struct
} from 'is-kit';
function positive(v: number | string) {
  if (isPositive(v)) {
    const t: number = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
function finite(v: number | string) {
  if (isNumber(v)) {
    const t: number = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
const refined = predicateToRefine<number>((n) => n > 0);
function refine(v: number) {
  if (refined(v)) {
    const t: number = v;
  } else {
    const f: never = v;
  }
}
function date(v: Date | string) {
  if (isDate(v)) {
    const t: Date = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
const negated = not<number | string, number>(isPositive);
function negate(v: number | string) {
  if (negated(v)) {
    const t: string = v;
    return v.toUpperCase();
  } else {
    const f: number = v;
  }
}
const len = equalsBy(isString, (v: string) => v.length)(3);
function length(v: number | string) {
  if (len(v)) {
    const t: string = v;
  } else {
    const f: number = v;
    return v.toFixed();
  }
}
const zero = equals(0);
function signed(v: 0 | string) {
  if (zero(v)) {
    const t: 0 = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
const values: number[] = [1, 2];
const member = oneOfValues(values);
function widened(v: number | string) {
  if (member(v)) {
    const t: number = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
const shape = struct({ id: isString }, { exact: true });
function exact(v: { id: string } | string) {
  if (shape(v)) {
    const t: { readonly id: string } = v;
  } else {
    const f: string = v;
    return v.toUpperCase();
  }
}
const extraProperty = { id: 'abc', extra: true };
for (const [name, fn] of Object.entries({
  positive: () => positive(-1),
  finite: () => finite(Infinity),
  date: () => date(new Date('invalid')),
  negate: () => negate(-1),
  length: () => length('hi'),
  signed: () => signed(-0),
  widened: () => widened(3),
  exact: () => exact(extraProperty)
})) {
  try {
    console.log(name, fn());
  } catch (e) {
    console.log(name, e instanceof Error ? e.name : e);
  }
}
console.log('refine(-1)', refined(-1));
