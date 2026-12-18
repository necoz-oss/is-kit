import * as z from 'zod/mini';
const Profile = z.object({
  id: z.string(),
  tags: z.array(z.string()),
  nickname: z.optional(z.string())
});
globalThis.__sink = Profile.safeParse(globalThis.__input);
