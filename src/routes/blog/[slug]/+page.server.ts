import { renderBlogPost } from "#lib/server/render-blog.ts";
// import type { PageLoad } from "./$types";

// export const load: PageLoad = async () => ({ posts: getPosts() });

import { error } from "@sveltejs/kit";

import { readingTimeLabel } from "#lib/reading-time.mjs";
import { getPosts } from "#lib/server/posts.ts";
import { dev } from "$app/env";
import type { PageServerLoad } from "./$types";
const blogImages = import.meta.glob<string>(
  "/src/content/blog/*.{jpg,jpeg,png,webp,gif,svg,JPG,JPEG,PNG,WEBP,GIF,SVG}",
  { eager: true, query: "?url", import: "default" },
);

// goal: convert current slug to current tags, and then get all posts with same / similar tags. if none match / repeated, pick at random
function getRelatedPosts(currentSlug: string) {
  const currentPost = getPosts().find(
    (p) => p.slug === currentSlug && !p.draft,
  );
  if (!currentPost) return;

  const possibleKeys = currentPost?.tags ?? [];

  const relatedPosts = getPosts().filter(
    (post) =>
      // avoid current post
      post.slug !== currentSlug &&
      // no drafts
      (dev || !post.draft) &&
      // other posts include a possible tag
      post.tags?.some((t) => possibleKeys.includes(t)),
  );

  return relatedPosts;
}

export const load: PageServerLoad = ({ params }) => {
  const post = getPosts().find((p) => p.slug === params.slug && !p.draft);
  if (!post) error(404, "Post not found");

  const { body, ...rest } = post;
  return {
    post: {
      ...rest,
      ...renderBlogPost(body, blogImages, false),
      minutes: readingTimeLabel(body),
    },
    related: getRelatedPosts(params.slug),
  };
};
