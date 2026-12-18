import * as z from 'zod/mini';
globalThis.__sink = z.string().safeParse(globalThis.__input).success;
