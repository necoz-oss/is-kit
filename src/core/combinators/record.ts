import type { GuardedOf, Predicate } from '@/types';
import { define } from '../define';
import { hasOwnEntries } from '@/utils/guard-collections';
import { isPlainObject } from '../object';

// WHY: A plain object may inherit Object.prototype members that were not
// validated as record entries. Including them in the narrowed value type
// prevents dynamic access (for example, record[key] where key is 'toString')
// from being treated as a validated value. The intersection also covers
// named access such as record.toString, which would otherwise resolve to
// the inherited signature even when an own validated entry shadows it.
// Literal keys that do not overlap Object.prototype keep their precise
// value type. ObjectConstructor['prototype'] names the inherited shape
// without using the wrapper `Object` type.
type ObjectPrototype = ObjectConstructor['prototype'];
type InheritedObjectValue = ObjectPrototype[keyof ObjectPrototype];

type RecordOfValue<K extends string, V> = K extends keyof ObjectPrototype
  ? V | ObjectPrototype[K]
  : V;

type RecordOfResult<K extends string, V> = string extends K
  ? Readonly<
      Record<string, V | InheritedObjectValue> & {
        [P in keyof ObjectPrototype]?: V | ObjectPrototype[P];
      }
    >
  : Readonly<{ [P in K]?: RecordOfValue<P, V> }>;

/**
 * Validates a record-like object by guarding both keys and values.
 *
 * The key guard restricts which string keys may be present; it does not require
 * every key represented by the guarded key type.
 *
 * Every own string-keyed property is validated, whether it is enumerable or
 * not. Symbol-keyed properties are not validated; they sit outside the
 * string-keyed record type this predicate narrows to.
 *
 * Inherited `Object.prototype` members are not validated as record entries.
 * For a broad string key guard, the narrowed value type therefore includes
 * those inherited values, so dynamic property access is not promised to be a
 * validated entry. Check `Object.hasOwn(record, key)` before treating a
 * dynamically accessed value as an entry. Named access to an inherited
 * member, such as `record.toString`, likewise includes the validated value
 * type because an own entry may shadow it. The same applies to a literal key
 * that overlaps `Object.prototype`, such as `'toString'`; other literal keys
 * keep their precise guarded value type. Null-prototype records have no
 * inherited members, but the narrowed type remains conservative because the
 * guard does not distinguish them from ordinary plain objects.
 *
 * Compatibility note: non-enumerable string-keyed properties used to be
 * ignored. An object whose non-enumerable property fails either guard is now
 * rejected instead of passing with an unvalidated property in place.
 *
 * @param keyFunction Guard for string keys (for example, a literal-key pattern).
 * @param valueFunction Guard applied to each own value in the record.
 * @returns Predicate narrowing to a readonly record with guarded key/value types.
 */
export function recordOf<
  KF extends Predicate<string>,
  VF extends Predicate<unknown>
>(
  keyFunction: KF,
  valueFunction: VF
): Predicate<RecordOfResult<GuardedOf<KF>, GuardedOf<VF>>> {
  return define<RecordOfResult<GuardedOf<KF>, GuardedOf<VF>>>(
    (input) =>
      isPlainObject(input) && hasOwnEntries(input, keyFunction, valueFunction)
  );
}
