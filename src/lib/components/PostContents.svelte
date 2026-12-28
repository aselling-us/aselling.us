<script lang="ts">
  import type { TocEntry } from "#lib/server/render-blog.ts";
  import { Ellipsis, EllipsisVertical } from "@lucide/svelte";

  let { entries }: { entries: TocEntry[] } = $props();
  let activeId = $state("");
  let open = $state(true);

  $effect(() => {
    const ids = entries.map((entry) => entry.id);
    let frame = 0;

    function updateActive() {
      frame = 0;
      const headings = ids
        .map((id) => document.getElementById(id))
        .filter((heading): heading is HTMLElement => heading !== null);
      if (!headings.length) {
        activeId = "";
        return;
      }

      // Follow the last section that has reached the reading line.
      const readingLine = Math.min(160, window.innerHeight * 0.25);
      let current = headings[0];
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= readingLine) current = heading;
        else break;
      }
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = headings[headings.length - 1];
      }
      activeId = current.id;
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(updateActive);
    }

    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  });
</script>

{#snippet links()}
  <ul>
    {#each entries as heading (heading.id)}
      <li class:level-two={heading.depth === 2} class:level-three={heading.depth === 3}>
        <a
          href={`#${heading.id}`}
          class:active={heading.id === activeId}
          aria-current={heading.id === activeId ? "location" : undefined}
        >{heading.text}</a>
      </li>
    {/each}
  </ul>
{/snippet}

{#if entries.length > 0}
  <aside class="contents">
    <div class="contents-header">
      {#if open}<span class="mono-label label">Contents</span>{/if}
      <button
        type="button"
        class="toggle"
        aria-label={open ? "Collapse table of contents" : "Expand table of contents"}
        aria-expanded={open}
        aria-controls="post-contents-links"
        onclick={() => (open = !open)}
      >
        {#if open}
          <Ellipsis size={28} color="#2589C8" strokeWidth={1.25} />
        {:else}
          <EllipsisVertical size={28} color="#2589C8" strokeWidth={1.25} />
        {/if}
      </button>
    </div>
    <nav id="post-contents-links" aria-label="Table of contents" hidden={!open}>
      {@render links()}
    </nav>
  </aside>
{/if}

<style>
  .contents {
    min-width: 0;
    margin-bottom: var(--space-3);
  }

  .contents-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  .label {
    color: var(--color-text-dim);
    font-size: 0.8rem;
  }

  ul {
    list-style: none;
    margin: 0.65rem 0 0;
    padding: 0;
    border-left: 1px solid var(--color-hairline-bright);
  }

  li {
    margin: 0;
  }

  a {
    display: block;
    padding: 0.3rem 0.75rem;
    color: var(--color-text-dim);
    border-left: 2px solid transparent;
    margin-left: -1px;
    font-size: 0.85rem;
    line-height: 1.4;
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .level-two a {
    padding-left: 1.5rem;
  }

  .level-three a {
    padding-left: 2.25rem;
  }

  a:hover,
  a.active {
    color: var(--color-highlight-bright);
  }

  a.active {
    border-left-color: var(--color-highlight-bright);
    font-weight: 600;
  }

  @media (min-width: 1024px) {
    .contents {
      position: sticky;
      top: 1.5rem;
      max-height: calc(100vh - 3rem);
      overflow-y: auto;
      align-self: start;
    }

  }
</style>
