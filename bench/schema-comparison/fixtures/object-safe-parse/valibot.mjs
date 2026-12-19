import * as v from 'valibot';
const User = v.object({ id: v.number(), name: v.string() });
globalThis.__sink = v.safeParse(User, globalThis.__input);
