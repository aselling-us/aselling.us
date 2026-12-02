import {
  createPost,
  deletePost,
  updatePost,
} from "#lib/server/post-actions.ts";
import { getPosts } from "#lib/server/posts.js";
import type { Post } from "#lib/types.ts";
import { dev } from "$app/env";
import type { Actions, PageServerLoad } from "./$types";
export const prerender = !dev;

export const load: PageServerLoad = async (): Promise<{ posts: Post[] }> => {
  const posts: Post[] = await getPosts(); // remove `await` if getPosts() is synchronous

  return {
    posts: dev ? posts : posts.filter((post) => !post.draft),
  };
};

// move to psot
export const actions = dev
  ? ({ createPost, updatePost, deletePost } satisfies Actions)
  : undefined;
