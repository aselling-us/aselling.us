// import type { PageLoad } from "./$types";

// export const load: PageLoad = async () => ({ posts: getPosts() });

import { highlightExtension } from "#lib/highlight-helper.ts";
import { readingTimeLabel } from "#lib/reading-time.mjs";
import { deletePost, updatePost } from "#lib/server/post-actions.ts";
import { getPosts } from "#lib/server/posts.ts";
import { dev } from "$app/env";
import { error } from "@sveltejs/kit";
import { marked } from "marked";
import markedFootnote from "marked-footnote";
import type { Actions, PageServerLoad } from "./$types";

export const prerender = false;

const blogImages = import.meta.glob<string>(
  [
    "/src/content/blog/*.{jpg,jpeg,png,webp,gif,svg}",
    "/src/content/blog/drafts/*.{jpg,jpeg,png,webp,gif,svg}",
  ],
  { eager: true, query: "?url", import: "default" },
);

// goal: convert current slug to current tags, and then get all posts with same / similar tags. if none match / repeated, pick at random
function getRelatedPosts(currentSlug: string) {
  // changed from non-draft to any
  const currentPost = getPosts().find((p) => p.slug === currentSlug);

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

marked.use(markedFootnote(), { extensions: [highlightExtension] });
marked.use({
  renderer: {
    image({ href, title, text }) {
      let src = href;
      const isExternalOrRoot = /^(https?:|data:|\/)/i.test(href);

      if (!isExternalOrRoot) {
        const filename = href.replace(/^\.\//, "");
        const assetUrl =
          blogImages[`/src/content/blog/drafts/${filename}`] ??
          blogImages[`/src/content/blog/${filename}`];
        if (assetUrl) {
          src = assetUrl;
        }
      }
      if (title) {
        return `<figure class="post-figure">
          <img src="${src}" alt="${text}" />
          <figcaption>${marked.parseInline(title)}</figcaption>
        </figure>`;
      }

      return `<img src="${src}" alt="${text}" />`;
    },
  },
  gfm: true,
  breaks: true,
});

export const load: PageServerLoad = ({ params }) => {
  if (!dev) error(404, "Not found");

  const post = getPosts().find((p) => p.slug === params.slug && p.draft);
  if (!post) error(404, "Post not found");

  const { body, ...rest } = post;
  return {
    post: {
      ...rest,
      body,
      bodyHtml: marked.parse(body, { async: false }),
      minutes: readingTimeLabel(body),
    },
    related: getRelatedPosts(params.slug),
  };
};

export const actions = dev
  ? ({ updatePost, deletePost } satisfies Actions)
  : undefined;
