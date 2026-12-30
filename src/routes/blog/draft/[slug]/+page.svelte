<script lang="ts">
  import PostContents from "#lib/components/PostContents.svelte";
  import { formatBlogDate } from "#lib/date-helper.ts";
  import { renderInlineMarkdown } from "#lib/inline-markdown.mjs";
  import { readingTimeLabel } from "#lib/reading-time.mjs";
  import { slugify } from "#lib/slugify.js";
  import type { Post } from "#lib/types.ts";
  import { dev } from "$app/env";
  import { marked } from "marked";
  import PostEditor from "../../../../components/PostEditor.svelte";
  import type { PageData } from "./$types";
  let { data }: { data: PageData } = $props();

  let popover = $state<HTMLElement | null>(null);

  let editingPost = $state<Post | null>(null);
  const related = $derived(data.related?.slice(0, 2)); // first two
  const post = $derived(data.post);

  function openEditPost(post: Post) {
    console.log("Post passed to editor:", post);
    editingPost = post;
    popover?.showPopover();
  }
</script>

<svelte:head>
  <title>{marked.parseInline(post.title)}</title>
  <!-- <meta name="description" content={post.description} /> -->
</svelte:head>

<!-- ===== NEW POST BUTTON -->
{#if dev}
  <PostEditor bind:popover bind:editingPost />
{/if}

<div class="post-layout" class:has-contents={post.toc.length > 0}>
  <PostContents entries={post.toc} />
<article class="post">
  <span class="mono-label reading-time">
    {formatBlogDate(post.date)}{" · "}
    {post.minutes}
  </span>
  <h1 class="h1writing">{@html marked.parseInline(post.title)}</h1>
  {#if dev}
    {#if post.draft}
      <span class="draft-badge mono-label">draft</span>
    {/if}

    <button
      type="button"
      class="mono-label edit-btn"
      onclick={() => openEditPost(post)}
    >
      edit
    </button>
  {/if}
  {#if post.tags?.length}
    <ul class="tag-list">
      {#each post.tags as tag}
        <li class="tag mono-label">
          <a href={`/topics/${slugify(tag)}`}>{tag}</a>
        </li>
      {/each}
    </ul>
  {/if}
  {#if post.cover}
    <figure class="post-cover">
      <img
        src={post.cover}
        alt={post.coverCaption ?? `Cover art for ${post.title}`}
        width="720"
      />
      {#if post.coverCaption}<figcaption class="h1writing">
          {@html marked.parseInline(post.coverCaption)}
        </figcaption>{/if}
    </figure>
  {/if}

  <div class="prose">{@html post.bodyHtml}</div>
</article>
</div>

{#if related?.length}
  <section class="related-post">
    <span class="mono-label section-label">related</span>
    {#each related as post (post.slug)}
      <a class="related-link" href="/blog/{post.slug}">
        <span class="related-title">
          {@html renderInlineMarkdown(post.title)}
          <span class="mono-label reading-time">
            · {readingTimeLabel(post.body)}
          </span>
        </span>
        <span class="mono-label related-date">
          {formatBlogDate(post.date)}
        </span>
      </a>
    {/each}
  </section>
{/if}

<style>
  .post-layout {
    max-width: 100ch;
    margin: 0 auto;
  }

  @media (min-width: 1024px) {
    .post-layout {
      max-width: 100ch;
    }

    .post-layout.has-contents {
      max-width: none;
      width: min(calc(100vw - 3rem), calc(100ch + 28rem));
      position: relative;
      left: 50%;
      transform: translateX(-50%);
      display: grid;
      grid-template-columns: 12rem minmax(0, 1fr) 12rem;
      gap: 2rem;
      align-items: start;
    }
  }

  .post {
    width: 100%;
    min-width: 0;
    max-width: 100ch;
    margin: 0 auto;
  }

  @media (min-width: 1024px) {
    .post {
      max-width: 100ch;
    }
  }

  .post-cover {
    margin: var(--space-3) 0 0;
  }
  .post-cover img {
    width: 100%;
    height: auto;
    display: block;
    border: 1px solid var(--color-hairline);
  }
  .post-cover figcaption {
    margin-top: 0.4rem;
    text-transform: none;
    letter-spacing: 0.04em;
  }

  .prose {
    margin-top: var(--space-3);
    font-family: var(--font-prose);
    font-size: var(--text-prose);
  }
  .prose :global(p) {
    color: var(--color-text);
  }
  .prose :global(img) {
    max-width: 100%;
    height: auto;
    display: block;
    margin: var(--space-3) auto;
    border: 1px solid var(--color-hairline);
  }
  /* captioned inline images (markdown `![alt](src "caption")`) are wrapped
     in a figure by rehype-image-captions.mjs — reset the img's own margin
     so the figure owns the spacing instead */
  .prose :global(figure) {
    margin: var(--space-3) auto;
  }
  .prose :global(figure img) {
    margin: 0 auto;
  }
  .prose :global(figcaption) {
    margin-top: 0.4rem;
    text-align: center;
    text-transform: none;
    letter-spacing: 0.04em;
  }
  /* `==highlight==` markdown (remark-flexible-markers, see astro.config.mjs)
     — gold, not blue, since blue is already the link color */
  /* .prose :global(mark) {
    background: var(--color-highlight-bright);
    color: var(--color-bg);
    padding: 0.05em 0.2em;
    border-radius: 2px;
  } */
  .prose :global(blockquote) {
    position: relative;
    margin: var(--space-3) 0;
    padding: var(--space-2) var(--space-3);
    border-left: 2px solid var(--color-highlight);
    background: var(--color-bg-inset);
    font-family: var(--font-display);
    font-style: italic;
    font-size: 1.1rem;
    line-height: 1.6;
    color: var(--color-text);
  }
  .prose :global(blockquote::before) {
    content: "\201C";
    position: absolute;
    top: -0.1em;
    left: var(--space-1);
    font-family: var(--font-display);
    font-style: normal;
    font-size: 2.4rem;
    line-height: 1;
    color: var(--color-hairline-bright);
  }
  .prose :global(blockquote p) {
    margin: 0 0 var(--space-1);
    padding-left: var(--space-2);
  }
  .prose :global(blockquote p:last-child) {
    margin-bottom: 0;
  }
  /* `---` on its own line (thematic break) -- needs a blank line above and
     below or CommonMark treats it as a setext heading underline instead */
  .prose :global(hr) {
    border: none;
    border-top: 1px solid var(--color-hairline);
    margin: var(--space-4) 0;
  }
  .h1writing {
    font-family: var(--font-writing);
  }

  .tag-list {
    list-style: none;
    display: flex;
    gap: 0.5rem;
    padding: 0;
    margin: 0.8rem 0 0;
  }
  .tag a {
    display: inline-block;
    color: var(--color-accent-bright);
    border: 1px solid var(--color-hairline-bright);
    border-radius: 3px;
    padding: 0.15rem 0.5rem;
    text-decoration: none;
    transition:
      color 0.15s ease,
      border-color 0.15s ease;
  }
  .tag a:hover {
    color: var(--color-highlight-bright);
    border-color: var(--color-highlight);
  }

  .related-post {
    margin-top: var(--space-4);
    padding-top: var(--space-2);
    border-top: 1px solid var(--color-hairline);
  }
  .related-post .section-label {
    color: var(--color-highlight-bright);
    font-size: 0.7rem;
    font-weight: 400;
    display: block;
    margin-bottom: var(--space-1);
  }
  .related-link {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .related-link + .related-link {
    margin-top: var(--space-1);
  }
  .related-title {
    font-family: var(--font-display);
    font-size: 1rem;
    color: var(--color-accent-bright);
  }
  .related-link:hover .related-title {
    color: var(--color-highlight-bright);
  }
  .related-date {
    color: var(--color-text-faint);
    flex-shrink: 0;
  }
</style>
