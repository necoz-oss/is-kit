import * as v from 'valibot';
const Profile = v.object({
  id: v.string(),
  tags: v.array(v.string()),
  nickname: v.optional(v.string())
});
globalThis.__sink = v.safeParse(Profile, globalThis.__input);
