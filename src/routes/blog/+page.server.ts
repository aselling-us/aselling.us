import { readingTimeLabel } from "#lib/reading-time.mjs";
import {
  createPost,
  deletePost,
  updatePost,
} from "#lib/server/post-actions.ts";
import { getPosts } from "#lib/server/posts.js";
import { dev } from "$app/env";
import type { Actions, PageServerLoad } from "./$types";
export const prerender = !dev;

export const load: PageServerLoad = async () => {
  const posts = await getPosts();
  return {
    posts: (dev ? posts : posts.filter((p) => !p.draft)).map((p) => ({
      ...p,
      minutes: readingTimeLabel(p.body),
    })),
  };
};

// move to psot
export const actions = dev
  ? ({ createPost, updatePost, deletePost } satisfies Actions)
  : undefined;
