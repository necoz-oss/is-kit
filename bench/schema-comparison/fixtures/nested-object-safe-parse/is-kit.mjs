import { arrayOf, isString, optionalKey, safeParse, struct } from 'is-kit';
const isProfile = struct({
  id: isString,
  tags: arrayOf(isString),
  nickname: optionalKey(isString)
});
globalThis.__sink = safeParse(isProfile, globalThis.__input);
