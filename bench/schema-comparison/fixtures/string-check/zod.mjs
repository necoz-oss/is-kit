import * as z from 'zod';
globalThis.__sink = z.string().safeParse(globalThis.__input).success;
