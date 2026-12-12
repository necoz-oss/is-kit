import { recordOf } from '@/core/combinators';
import { isString, isNumber } from '@/core/primitive';

describe('recordOf (key/value guards)', () => {
  const isABKey = (k: unknown): k is 'a' | 'b' =>
    typeof k === 'string' && (k === 'a' || k === 'b');

  const isNumericStringKey = (k: unknown): k is `${number}` =>
    typeof k === 'string' && /^\d+$/.test(k);

  it('accepts an empty plain object (vacuous truth)', () => {
    const guard = recordOf(isString, isNumber);
    expect(guard({})).toBe(true);
  });

  it('does not validate inherited Object.prototype members as entries', () => {
    const guard = recordOf(isString, isNumber);
    const value: Record<string, unknown> = { a: 1 };

    // Regression (#531): the narrowed type includes inherited values because
    // dynamic access can resolve to them even though they are not own entries.
    expect(guard(value)).toBe(true);
    expect(Object.hasOwn(value, 'toString')).toBe(false);
    expect(typeof value.toString).toBe('function');
    expect(Object.hasOwn(value, 'constructor')).toBe(false);
    expect(typeof value.constructor).toBe('function');
  });

  it('validates an own property that shadows an inherited member', () => {
    const guard = recordOf(isString, isNumber);

    expect(guard({ toString: 1 })).toBe(true);
    expect(guard({ toString: 'not a number' })).toBe(false);
    expect(guard({ constructor: 1 })).toBe(true);
    expect(guard({ constructor: 'not a number' })).toBe(false);
  });

  it('accepts null-prototype records without inherited members', () => {
    const guard = recordOf(isString, isNumber);
    const value = Object.create(null);
    value.a = 1;

    expect(guard(value)).toBe(true);
    expect(Object.hasOwn(value, 'toString')).toBe(false);
    expect(value.toString).toBeUndefined();
  });

  it('keeps literal prototype keys optional while validating own values', () => {
    const isPrototypeKey = (
      k: unknown
    ): k is 'a' | 'toString' | 'constructor' =>
      k === 'a' || k === 'toString' || k === 'constructor';
    const guard = recordOf(isPrototypeKey, isNumber);
    const inheritedOnly: Record<string, unknown> = { a: 1 };

    expect(guard(inheritedOnly)).toBe(true);
    expect(Object.hasOwn(inheritedOnly, 'toString')).toBe(false);
    expect(typeof inheritedOnly.toString).toBe('function');
    expect(guard({ toString: 1 })).toBe(true);
    expect(guard({ toString: 'not a number' })).toBe(false);
    expect(guard({ constructor: 1 })).toBe(true);
    expect(guard({ constructor: 'not a number' })).toBe(false);
  });

  it('rejects objects inheriting fields from a custom null-prototype parent', () => {
    const parent = Object.create(null);
    parent.inherited = 'value';
    const value = Object.create(parent);
    value.own = 1;

    expect(recordOf(isString, isNumber)(value)).toBe(false);
  });

  it('validates all keys as string and all values as number', () => {
    const guard = recordOf(isString, isNumber);
    expect(guard({ a: 1, b: 2 })).toBe(true);
  });

  it('rejects when some value fails the value predicate', () => {
    const guard = recordOf(isString, isNumber);
    expect(guard({ a: 1, b: '2' })).toBe(false);
  });

  it('Object.keys treats numeric literal keys as strings', () => {
    const guard = recordOf(isString, isNumber);

    expect(guard({ 1: 1, 2: 2 })).toBe(true);
  });

  it('can reject numeric-string keys with a stricter key guard', () => {
    const isAlphaKey = (k: unknown): k is string =>
      typeof k === 'string' && /^[A-Za-z]+$/.test(k);

    const guard = recordOf(isAlphaKey, isNumber);

    expect(guard({ a: 1, b: 2 })).toBe(true);
    expect(guard({ 1: 1, 2: 2 } as any)).toBe(false);
  });

  it('can restrict keys to a specific union of string literals', () => {
    const guard = recordOf(isABKey, isNumber);

    expect(guard({ a: 1 })).toBe(true);
    expect(guard({ a: 1, b: 2 })).toBe(true);
    expect(guard({ a: 1, c: 3 } as Record<string, number>)).toBe(false);
    expect(guard({ c: 3 } as Record<string, number>)).toBe(false);
  });

  it('can require numeric-string keys (e.g., "0", "1", ...)', () => {
    const guard = recordOf(isNumericStringKey, isNumber);

    expect(guard({ '0': 1, '1': 2 })).toBe(true);
    expect(guard({ '0': 1, x: 2 } as Record<string, number>)).toBe(false);
  });

  it('ignores symbol keys (Object.keys does not include symbols)', () => {
    const sym = Symbol('k');
    const obj: any = { a: 1 };
    obj[sym] = 'not-checked';

    const guard = recordOf(isString, isNumber);

    expect(guard(obj)).toBe(true);
  });

  it('rejects a non-enumerable property whose value fails the value guard', () => {
    const obj: Record<string, unknown> = {};
    Object.defineProperty(obj, 'x', {
      value: 'not a number',
      enumerable: false
    });

    const guard = recordOf(isString, isNumber);

    // Regression: the guard used to pass here because Object.keys skips
    // non-enumerable properties, yet the narrowed type allowed reading x.
    expect(guard(obj)).toBe(false);
    expect(Object.keys(obj)).toEqual([]);
  });

  it('rejects a non-enumerable property whose key fails the key guard', () => {
    const obj: Record<string, unknown> = { a: 1 };
    Object.defineProperty(obj, 'c', {
      value: 3,
      enumerable: false
    });

    expect(recordOf(isABKey, isNumber)(obj)).toBe(false);
  });

  it('accepts a non-enumerable property that passes both guards', () => {
    const obj = { a: 1 };
    Object.defineProperty(obj, 'hidden', {
      value: 2,
      enumerable: false
    });

    const guard = recordOf(isString, isNumber);

    expect(guard(obj)).toBe(true);
  });

  it('validates non-enumerable properties on null-prototype records', () => {
    const obj = Object.create(null);
    Object.defineProperty(obj, 'hidden', {
      value: 'nope',
      enumerable: false
    });

    expect(recordOf(isString, isNumber)(obj)).toBe(false);
  });

  it('does not consider inherited properties (plain objects only)', () => {
    const base = { a: 1 };
    const derived = Object.create(base);
    Object.assign(derived, { b: 2 });

    const guard = recordOf(isString, isNumber);
    expect(guard(derived)).toBe(false);
  });

  it('rejects arrays if recordOf targets plain objects only', () => {
    const guard = recordOf(isString, isNumber);

    expect(guard([1, 2, 3] as any)).toBe(false);
  });

  it('rejects Date/Map/Set if plain objects only', () => {
    const guard = recordOf(isString, isNumber);

    expect(guard(new Date() as any)).toBe(false);
    expect(guard(new Map() as any)).toBe(false);
    expect(guard(new Set() as any)).toBe(false);
  });

  it('accepts objects with null prototype (still plain)', () => {
    const obj = Object.create(null);
    (obj as any).a = 1;
    const guard = recordOf(isString, isNumber);

    expect(guard(obj)).toBe(true);
  });

  it('narrows to Readonly<Record<"a"|"b", number>> with a literal-key guard', () => {
    const isAB = (k: unknown): k is 'a' | 'b' =>
      typeof k === 'string' && (k === 'a' || k === 'b');

    const guard = recordOf(isAB, isNumber);

    const u: unknown = { a: 1, b: 2 };
    expect(guard(u)).toBe(true);
  });
});
