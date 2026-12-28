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
    <!-- no dependency github logo -->
    <a href="https://github.com/aselling-us/aselling.us" aria-label="GitHub">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fill-rule="evenodd"
          clip-rule="evenodd"
          d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
        />
      </svg>
    </a>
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
    padding-inline: 20px;
  }
  .site-footer svg {
    vertical-align: middle;
      margin-left: 0.25rem;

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
