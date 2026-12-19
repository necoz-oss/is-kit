import * as z from 'zod';
const Profile = z.object({
  id: z.string(),
  tags: z.array(z.string()),
  nickname: z.string().optional()
});
globalThis.__sink = Profile.safeParse(globalThis.__input);
