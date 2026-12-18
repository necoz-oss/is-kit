import * as z from 'zod/mini';
const User = z.object({ id: z.number(), name: z.string() });
globalThis.__sink = User.safeParse(globalThis.__input);
