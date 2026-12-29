<script lang="ts">
  import { formatDate } from "#lib/date-helper.ts";
  import { placeColors, type Place } from "#lib/types.ts";
  import { dev } from "$app/env";
  import { CircleArrowLeft, CircleArrowRight, MapPin } from "@lucide/svelte";

  type CardPlace = Place & { notesPreview: string; mapCoords?: [number, number] };
  let { place, getIndex, getCountdown, onMove, onView, onEdit, onLocate, mapReady = false, popup = false }: {
    place: CardPlace;
    getIndex: (slug: string) => number;
    getCountdown: (date: string, kind: Place["kind"]) => string | null;
    onMove: (slug: string, count: number, step: number) => void;
    onView: (place: Place) => void;
    onEdit: (place: Place) => void;
    onLocate?: (place: CardPlace) => void;
    mapReady?: boolean;
    popup?: boolean;
  } = $props();
</script>

<article class="place-card" class:popup class:without-image={!place.images?.length} style:--place-accent={placeColors[place.kind]}>
      {#if place.images?.length}
        {@const index = getIndex(place.slug) % place.images.length}
        <figure class="slideshow" aria-label={`Photos of ${place.name}`}>
          <button type="button" class="slideshow-open" aria-label={`Open image ${index + 1} of ${place.name}`} onclick={() => onView(place)}>
            <img
              src={place.images[index].url}
              alt={`${place.name}, image ${index + 1} of ${place.images.length}`}
              loading="lazy"
            />
          </button>
          {#if place.images.length > 1}
            <figcaption class="slideshow-controls">
              <button type="button" aria-label={`Previous image for ${place.name}`} onclick={() => onMove(place.slug, place.images?.length ?? 0, -1)}><CircleArrowLeft size={28} color="#2589C8" strokeWidth={1.25} aria-hidden="true" /></button>
              <span aria-live="polite">{index + 1} / {place.images.length}</span>
              <button type="button" aria-label={`Next image for ${place.name}`} onclick={() => onMove(place.slug, place.images?.length ?? 0, 1)}><CircleArrowRight size={28} color="#2589C8" strokeWidth={1.25} aria-hidden="true" /></button>
            </figcaption>
          {/if}
        </figure>
      {/if}

      <div class="place-content">
        <div class="place-meta">
          <span class="place-kind">
            <span class="place-dot" aria-hidden="true"></span>{place.kind.replaceAll("-", " ")}
            {#if !popup && place.mapCoords && onLocate}
              <button type="button" class="locate-place" aria-label={`Show ${place.name} on the map`} title="Show on map" disabled={!mapReady} onclick={() => onLocate?.(place)}>
                <MapPin size={20} strokeWidth={1.5} aria-hidden="true" />
              </button>
            {/if}
          </span>
          {#if place.date}
            {@const remaining = getCountdown(place.date, place.kind)}
            {#if remaining}<span class="upcoming">Upcoming · {remaining}</span>{/if}
          {/if}
        </div>
        <h2>{place.name}</h2>
        {#if place.date && formatDate(place.date)}
          <p class="place-date">
            <time datetime={place.date}>{formatDate(place.date)}</time>
            {#if place.endDate && formatDate(place.endDate)}
              – <time datetime={place.endDate}>{formatDate(place.endDate)}</time>
            {/if}
          </p>
        {:else if place.endDate && formatDate(place.endDate)}
          <p class="place-date">Ends <time datetime={place.endDate}>{formatDate(place.endDate)}</time></p>
        {/if}
        {#if place.location || place.detail}
          <p class="place-detail">{[place.location, place.detail].filter((value, index, all) => value && all.indexOf(value) === index).join(" · ")}</p>
        {/if}
        {#if place.notesPreview}
          <p class="place-notes">{place.notesPreview}</p>
        {/if}
        {#if dev}
          <div class="place-actions">
            <button type="button" class="edit-place" onclick={() => onEdit(place)} aria-label={`Edit ${place.name}`}>Edit</button>
          </div>
        {/if}
      </div>
    </article>

<style>
  .place-card {
    display: grid;
    grid-template-columns: minmax(180px, 36%) minmax(0, 1fr);
    overflow: hidden;
    border: 1px solid var(--color-hairline);
    border-left: 3px solid var(--place-accent);
    border-radius: 8px;
    background: var(--color-bg-elevated, var(--color-bg));
  }

  .place-card.without-image { grid-template-columns: minmax(0, 1fr); }

  .slideshow {
    position: relative;
    min-height: 220px;
    margin: 0;
    background: var(--color-bg-inset, var(--color-bg));
  }

  .slideshow-open {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: zoom-in;
  }

  .slideshow img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .slideshow-controls {
    position: absolute;
    right: 0.65rem;
    bottom: 0.65rem;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.2rem;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.76);
    color: white;
    font: 0.75rem var(--font-mono, monospace);
  }

  .slideshow-controls button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2rem;
    min-height: 2rem;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 1rem;
  }

  .slideshow-controls button:hover { background: rgba(255, 255, 255, 0.2); }

  .place-content {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    min-width: 0;
    padding: 1.1rem 1.25rem;
  }

  .place-meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem 1rem;
    width: 100%;
    font: 0.7rem var(--font-mono, monospace);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .place-kind {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0 0 0.25rem;
    color: #4a5568;
    font-family: var(--font-mono);
    font-size: 0.95rem;
  }
  :global(html[data-theme="caravaggio"]) .place-kind { color: #cbd5e1; }
  .place-dot { width: 0.55rem; height: 0.55rem; border-radius: 50%; background: var(--place-accent); }
  .locate-place { display: inline-flex; align-items: center; justify-content: center; min-width: 2rem; min-height: 2rem; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--color-accent-bright); cursor: pointer; }
  .locate-place:hover { color: var(--color-highlight-bright); }
  .locate-place:disabled { opacity: 0.5; cursor: default; }
  .upcoming {
    padding: 0.3rem 0.5rem;
    border: 1px solid var(--color-highlight-bright);
    border-radius: 4px;
    color: var(--color-highlight-bright);
    background: var(--color-bg-elevated);
    font-weight: 600;
  }
  .place-content h2 { margin: 0; font-size: 1.2rem; line-height: 1.25; overflow-wrap: anywhere; }
  .place-date, .place-detail { margin: 0; color: var(--color-text-dim); font-size: 0.9rem; }
  .place-notes {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    margin: 0.25rem 0 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .place-actions { align-self: flex-end; margin-top: auto; }
  .edit-place { padding: 0.35rem 0.7rem; border: 1px solid var(--color-hairline); border-radius: 4px; background: transparent; color: var(--color-text); cursor: pointer; }
  .edit-place:hover { border-color: var(--place-accent); }
  .slideshow-open:focus-visible, .slideshow-controls button:focus-visible, .edit-place:focus-visible, .locate-place:focus-visible { outline: 2px solid var(--place-accent); outline-offset: 2px; }

  .place-card.popup { display: block; border: 0; border-left: 3px solid var(--place-accent); border-radius: 8px; }
  .popup .slideshow { min-height: 0; aspect-ratio: 16 / 10; }
  .popup .place-content { padding: 0.85rem; }
  @media (max-width: 600px) {
    .place-card { grid-template-columns: minmax(0, 1fr); }
    .slideshow { min-height: 0; aspect-ratio: 16 / 10; }
    .place-content { padding: 1rem; }
  }
</style>
