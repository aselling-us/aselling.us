<script lang="ts">
  import { formatDate } from "#lib/date-helper.ts";
  import Quote from "#lib/Quote.svelte";
  import type { LetterboxdData } from "#lib/server/letterboxd.ts";
  import { Heart, Popcorn, Repeat } from "@lucide/svelte";
  import type { PageData } from "./$types";

  const monthFormatter = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  function monthLabel(bucket: string) {
    return monthFormatter.format(new Date(`${bucket}-01T00:00:00Z`));
  }

  const profileUrl = "https://letterboxd.com/aselling/diary";

  let { data }: { data: PageData } = $props();
  const letterboxd = $derived(data.letterboxd as LetterboxdData);
  const { favorites, films, fetchedAt } = $derived(letterboxd);

  const years = $derived([...new Set(data.uniqueMonths.map((month) => month.slice(0, 4)))].reverse());
  let selectedYear = $derived(data.uniqueMonths[0]?.slice(0, 4) ?? "");
  const yearIndex = $derived(Math.max(0, years.indexOf(selectedYear)));
  const months = $derived(data.uniqueMonths.filter((month) => month.startsWith(`${selectedYear}-`)));
</script>

<svelte:head>
  <title>films | aselling.us</title>
</svelte:head>

<h1 class="h1watching">Watching</h1>
<p class="lede">
  Recent entries from my <a
    href={profileUrl}
    target="_blank"
    rel="noopener noreferrer">Letterboxd diary</a
  >.
</p>
<p class="mono-label updated-top">most recent update / {fetchedAt}</p>
<Quote cite="— Robert Grainier, Train Dreams">
  The world needs a hermit in the woods as much as a preacher in a pulpit.
</Quote>

<section class="favorites">
  <h2 class="mono-label section-label">four favorites</h2>
  <ul class="favorites-grid">
    {#each favorites as film (film.link)}
      <li class="favorite">
        <a href={film.link} target="_blank" rel="noopener noreferrer">
          {#if film.posterUrl}
            <img
              class="favorite-poster"
              src={film.posterUrl}
              alt="Poster for {film.title}"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
          {/if}
          <span class="favorite-title">
            {film.title}
            {#if film.year}
              <span class="film-year"> ({film.year})</span>
            {/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
</section>

<section>
  <h2 class="mono-label section-label">
    diary / last {String(films.length).padStart(2, "0")}
    <a
      class="shelf-link"
      href={profileUrl}
      target="_blank"
      rel="noopener noreferrer">view on Letterboxd →</a
    >
  </h2>

  {#if years.length}
    <div class="year-selector">
      <div class="year-heading">
        <label for="diary-year">Diary year</label>
        <output for="diary-year">{selectedYear}</output>
      </div>
      <div class="year-scroll">
        <div class="year-track" style:min-width={`${Math.max(100, years.length * 70)}px`}>
          <input
            id="diary-year"
            type="range"
            min="0"
            max={years.length - 1}
            step="1"
            value={yearIndex}
            aria-valuetext={selectedYear}
            oninput={(event) => (selectedYear = years[Number(event.currentTarget.value)])}
          />
          <div class="year-labels" aria-label="Choose diary year">
            {#each years as year (year)}
              <button
                type="button"
                class:active={year === selectedYear}
                aria-pressed={year === selectedYear}
                onclick={() => (selectedYear = year)}
              >{year}</button>
            {/each}
          </div>
        </div>
      </div>
    </div>

    {#key selectedYear}
      <div class="diary-months">
        {#each months as bucket, index (bucket)}
          <details class="diary-month" open={index === 0}>
            <summary>
              <span>{monthLabel(bucket)}</span>
              <span class="month-count">{data.filmsByMonth[bucket].length} {data.filmsByMonth[bucket].length === 1 ? "film" : "films"}</span>
            </summary>
  <ul class="minimal-list" role="list">
    {#each data.filmsByMonth[bucket] as film (film.link + film.watchedDate)}
      <li>
        <a
          href={film.link}
          target="_blank"
          rel="noopener noreferrer"
          class="poster-link"
        >
          {#if film.poster}
            <img
              class="pastimg"
              src={film.poster}
              alt="Poster for {film.title}"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
          {:else}
            <div class="poster-placeholder">No Poster</div>
          {/if}
        </a>

        <div class="film-meta">
          <span class="film-title">{@html film.title}</span>
          <!-- {#if film.rating}
            <span class="film-rating">{film.rating}</span>
          {/if} -->
          {#if film.directors}
            {#each film.directors as dir}
              <span class="film-dir">dir. {dir}</span>
            {/each}
          {/if}
          {#if film.year}
            <span class="film-release-year">released {film.year}</span>
          {/if}
          <!-- {#if film.liked}
            <span><Heart /></span>
          {/if} -->
          {#if film.watchedDate}
            <span class="film-log">
              <span class="log-label">
                {#if film.rewatch}
                  <span class="rewatch-label">
                    rewatched <Repeat size={14} strokeWidth={2} />
                  </span>
                {:else}
                  <span>watched <Popcorn size={14} strokeWidth={2} /></span>
                {/if}

                {formatDate(film.watchedDate)}
                {#if film.liked}
                  <span class="liked-label"
                    ><Heart size={14} strokeWidth={2} /></span
                  >
                {/if}
              </span>
            </span>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
          </details>
        {/each}
      </div>
    {/key}
  {:else}
    <p>No dated diary entries yet.</p>
  {/if}
</section>

<style>
  .h1watching {
    font-family: var(--font-writing);
  }

  .favorites-grid {
    list-style: none;
    padding: 0;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(4, minmax(160px, 260px));
    gap: var(--space-3);
  }
  @media (max-width: 700px) {
    .favorites-grid {
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-2);
    }
  }
  .favorite a {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: center;
  }
  .favorite-poster {
    width: 70%;
    aspect-ratio: 2 / 3;
    object-fit: cover;
    display: block;
    border: 1px solid var(--color-hairline);
  }
  .favorite a:hover .favorite-poster {
    border-color: var(--color-highlight);
  }
  .favorite-title {
    font-family: var(--font-display);
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--color-text);
  }
  .favorite a:hover .favorite-title {
    color: var(--color-highlight-bright);
  }

  .section-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-2);
    color: var(--color-highlight-bright);
    border-bottom: 1px solid var(--color-hairline);
    padding-bottom: var(--space-1);
    margin: 0 0 var(--space-3);
    font-size: 0.7rem;
    font-weight: 400;
  }

  section {
    margin-top: var(--space-4);
  }

  .year-selector {
    margin-bottom: 1.5rem;
    font-family: var(--font-mono, monospace);
    font-size: 0.85rem;
  }

  .year-heading {
    display: flex;
    justify-content: space-between;
    color: var(--color-text-dim);
    margin-bottom: 0.65rem;
  }

  .year-heading output {
    color: var(--color-highlight-bright);
  }

  .year-scroll {
    overflow-x: auto;
  }

  .year-track {
    width: 100%;
    padding: 0 0.5rem 0.3rem;
    box-sizing: border-box;
  }

  .year-track input {
    display: block;
    width: 100%;
    margin: 0;
    accent-color: var(--color-highlight-bright);
    cursor: pointer;
  }

  .year-labels {
    display: flex;
    justify-content: space-between;
    margin: 0.25rem -0.5rem 0;
  }

  .year-labels button {
    padding: 0.3rem 0.5rem;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--color-text-dim);
    cursor: pointer;
    font: inherit;
  }

  .year-labels button:hover,
  .year-labels button.active {
    color: var(--color-highlight-bright);
  }

  .year-track input:focus-visible,
  .year-labels button:focus-visible {
    outline: 2px solid var(--color-highlight-bright);
    outline-offset: 3px;
  }

  .diary-month {
    border-bottom: 1px solid var(--color-hairline);
  }

  .diary-month summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.8rem 0;
    cursor: pointer;
    font-family: var(--font-mono, monospace);
  }

  .diary-month summary::before {
    content: "+";
    color: var(--color-highlight-bright);
  }

  .diary-month[open] summary::before {
    content: "−";
  }

  .diary-month summary span:first-child {
    margin-right: auto;
  }

  .month-count {
    color: var(--color-text-dim);
    font-size: 0.8rem;
  }

  .diary-month .minimal-list {
    padding-block: 0.75rem 1.25rem;
  }

  /* Minimal Film List (adapted from .minimal-list & .book-*) */
  ul.minimal-list {
    list-style: none;
    padding-left: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    /* this centers it within the seciton */
    width: fit-content;
    max-width: 100%;
    margin-inline: auto;
  }

  ul.minimal-list li {
    position: relative;
    padding-left: 1.25rem;
    line-height: 1.5;
  }

  /* ul.minimal-list li::before {
    content: "·";
    position: absolute;
    left: 0;
    color: #888;
  } */

  .poster-link {
    display: inline-block;
    vertical-align: top;
    margin-right: 0.75rem;
    text-decoration: none;
  }

  .pastimg,
  .poster-placeholder {
    width: 90px;
    height: 135px;
    border-radius: 4px;
    display: inline-block;
    vertical-align: top;
    border: 1px solid var(--color-hairline-bright);
  }

  .pastimg {
    object-fit: cover;
  }

  .poster-placeholder {
    background: #edf2f7;
    color: #718096;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.75rem;
  }

  .film-meta {
    display: inline-flex;
    flex-direction: column;
    vertical-align: top;
    gap: 0.15rem;
    max-width: calc(100% - 110px);
  }

  .film-title {
    font-family: var(--font-writing, Georgia, "Times New Roman", serif);
    font-size: 1.05rem;
    font-weight: 500;
    line-height: 1.3;
  }

  .film-dir {
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
    font-size: 0.875rem;
    color: #444;
    font-style: italic;
  }

  .film-release-year {
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
    font-size: 0.8rem;
    color: #888;
    font-style: italic;
  }

  .film-log {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    width: fit-content;
    margin-top: 0.25rem;
    padding: 0.15rem 0.45rem;
    border-left: 2px solid #f9b923;
    background: #fafafa;
    font-family: var(
      --font-mono,
      ui-monospace,
      SFMono-Regular,
      Menlo,
      monospace
    );
    font-size: 0.72rem;
    color: #333;
    letter-spacing: 0.02em;
  }

  .log-label {
    text-transform: uppercase;
    font-size: 0.65rem;
    color: #888;
    letter-spacing: 0.06em;
  }
</style>
