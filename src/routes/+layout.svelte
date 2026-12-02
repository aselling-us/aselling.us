<script lang="ts">
  import { navItems } from "#lib/nav-items.ts";
  import { page } from "$app/state";
  import "../../styles/global.css";
  const year = new Date().getFullYear();
  const shortMonth = new Date().toLocaleString("en-US", { month: "short" });
  let { data, children } = $props();
  import Iconify from "@iconify/svelte";
  import { flowerLotus } from "@lucide/lab";
  import { House, Icon } from "@lucide/svelte";
  import { onMount } from "svelte";

  let dark = $state(false);

  function toggleTheme() {
    dark = !dark;

    if (dark) {
      document.documentElement.dataset.theme = "caravaggio";
    } else {
      document.documentElement.removeAttribute("data-theme");
    }

    document.cookie = `theme=${dark ? "caravaggio" : "monet"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  onMount(() => {
    dark = document.documentElement.dataset.theme === "caravaggio";
  });
</script>

<svelte:head>
  <title>aselling.us</title>
</svelte:head>

<header class="site-header">
  <div class="header-row">
    <a href="/" class="nav-link house" aria-label="Home">
      <House size={28} strokeWidth={2.25} color="var(--color-accent-bright)" />
    </a>

    <button
      type="button"
      class="theme-switch"
      class:dark
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onclick={toggleTheme}
    >
      <Icon iconNode={flowerLotus} size={16} />
      <Iconify icon="game-icons:lightning-branches" width="16" />
      <span class="switch-thumb"></span>
    </button>
    <nav aria-label="Primary">
      <!-- fetches routes for header from nav-items.ts -->
      <ul>
        {#each navItems as item}
          {@const active = page.url.pathname === item.href}
          {@const external = /^(https?:)?\/\//.test(item.href)}

          <li>
            <a
              href={item.href}
              class="nav-link"
              class:active
              aria-current={active ? "page" : undefined}
              target={external ? "_blank" : undefined}
              rel={external ? "noopener noreferrer" : undefined}
            >
              <span class="mono-label nav-n">{item.n}</span>
              <span class="nav-label">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </nav>
  </div>
  <hr />
</header>
<main
  class="wrap-wide"
  style="padding-top: var(--space-4); padding-bottom: var(--space-5); min-height: 60vh;"
>
  {@render children()}
</main>

<footer class="wrap-wide site-footer tn">
  <span class="mono-label">
    {shortMonth}
    {year} — {data.version} built with Svelte
  </span>
  <a class="mono-label footer-link" href="/rss.xml">rss</a>
</footer>

<style>
  .site-footer {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: var(--space-3) 0 var(--space-4);
    border-top: 1px solid var(--color-hairline);
  }

  .footer-link {
    color: var(--color-accent-bright);
  }

  .footer-link:hover {
    color: var(--color-highlight-bright);
  }

  .site-footer .mono-label {
    font-family: "Sacramento", cursive;
    text-transform: lowercase;
  }

  .site-header {
    padding: var(--space-3) var(--space-4);
  }

  .site-header ul {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: var(--space-3);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .nav-link {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  hr {
    border: none;
    border-top: 1px solid #d1d5db;
    margin: 1.5rem 0;
  }
  .house {
    display: flex;

    align-items: baseline; /* Centers vertically */
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .theme-switch {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 64px;
    height: 32px;
    padding: 0 4px;
    border: 1px solid var(--color-hairline);
    border-radius: 999px;
    background: var(--color-bg-inset);
    color: var(--color-text);
    cursor: pointer;
  }

  .switch-thumb {
    position: absolute;
    left: 2px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--color-accent-bright);
    pointer-events: none;
    transition: transform 0.2s;
  }

  .theme-switch.dark .switch-thumb {
    transform: translateX(33px);
  }
  @media (max-width: 700px) {
    .site-header {
      padding: var(--space-2);
    }

    .header-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 0.75rem;
    }

    nav {
      grid-column: 2;
      grid-row: 1;
      min-width: 0;
    }

    .site-header ul {
      justify-content: center;
      flex-wrap: wrap;
      gap: 0.5rem 0.75rem;
    }

    .nav-link {
      gap: 0.25rem;
    }

    .theme-switch {
      grid-column: 3;
      grid-row: 1;
      flex-direction: column;
      width: 32px;
      height: 64px;
      padding: 4px 0;
    }

    .switch-thumb {
      top: 2px;
      left: 3px;
    }

    .theme-switch.dark .switch-thumb {
      transform: translateY(33px);
    }
  }
</style>
