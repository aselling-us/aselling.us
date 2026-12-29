<script lang="ts">
  import { dev } from "$app/env";
  import { CircleArrowLeft, CircleArrowRight } from "@lucide/svelte";
  import { flushSync, mount, onMount, unmount, untrack } from "svelte";
  import PlaceCard from "../../components/PlaceCard.svelte";
  import PlaceEditor from "../../components/PlaceEditor.svelte";
  import { placeColors, type Place } from "../../lib/types";
  import { groupMapPlaces, ringOffset } from "../../lib/place-map-layout";

  let { data } = $props();
  let map = $state.raw<import("leaflet").Map>();
  let leaflet = $state.raw<typeof import("leaflet")>();
  const markerBySlug = new Map<string, import("leaflet").CircleMarker>();

  function focusPlaceOnMap(place: Place & { mapCoords?: [number, number] }) {
    const marker = markerBySlug.get(place.slug);
    if (!map || !marker || !place.mapCoords) return;
    const mapElement = document.getElementById("map");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mapElement?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    mapElement?.focus({ preventScroll: true });
    map.setView(place.mapCoords, Math.max(map.getZoom(), 13), { animate: false });
    marker.openPopup();
  }

  let popover = $state<HTMLElement | null>(null);
  let imageIndexes = $state<Record<string, number>>({});
  let lightboxDialog = $state<HTMLDialogElement>();
  let lightboxSlug = $state<string | null>(null);
  const lightboxPlace = $derived(data.places.find((place) => place.slug === lightboxSlug));

  function openLightbox(place: Place) {
    lightboxSlug = place.slug;
    lightboxDialog?.showModal();
  }

  function handleLightboxKey(event: KeyboardEvent) {
    if (!lightboxDialog?.open || !lightboxPlace?.images?.length) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      moveImage(lightboxPlace.slug, lightboxPlace.images.length, event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  function getIndex(slug: string) {
    return imageIndexes[slug] ?? 0;
  }

  function moveImage(slug: string, count: number, step: number) {
    imageIndexes[slug] = ((imageIndexes[slug] ?? 0) + step + count) % count;
  }

  let editingPlace = $state<Place | null>(null);
  let editorPlaceId = $state("");

  function openNewPlace() {
    editorPlaceId = crypto.randomUUID();
    editingPlace = null;
    popover?.showPopover();
  }

  function openEditPlace(place: Place) {
    editorPlaceId = place.id || crypto.randomUUID();
    editingPlace = place;
    popover?.showPopover();
  }
  function countdown(date: string, kind: Place["kind"]): string | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match || !now) return null;

    const [, year, month, day] = match;

    // Match Astro's 7 p.m. assumption for events and concerts.
    const hour = kind === "event" || kind === "concert" ? 19 : 0;
    const target = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hour,
    ).getTime();

    const remaining = target - now;
    if (remaining <= 0) return null;

    const totalSeconds = Math.floor(remaining / 1000);
    const days = Math.floor(totalSeconds / 86400);

    if (days >= 30) return `in ${days} days`;

    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (value: number) => String(value).padStart(2, "0");

    return `${pad(days)}:${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  let now = $state(0);

  onMount(() => {
    now = Date.now();

    const timer = setInterval(() => {
      now = Date.now();
    }, 1000);

    let destroyed = false;
    let themeObserver: MutationObserver | undefined;

    import("leaflet").then((L) => {
      if (destroyed) return;

      const mapInstance = L.map("map").setView([44.0582, -121.3153], 5);
      map = mapInstance;

      let tileLayer: import("leaflet").TileLayer | undefined;
      let cityLabels: import("leaflet").TileLayer | undefined;
      let currentDark: boolean | undefined;
      function updateMapTheme() {
        const dark = document.documentElement.dataset.theme === "caravaggio";
        if (dark === currentDark) return;
        currentDark = dark;
        tileLayer?.remove();
        cityLabels?.remove();
        cityLabels = undefined;
        tileLayer = L.tileLayer(
          dark
            ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            attribution: dark
              ? 'Sources: Esri, HERE, <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, and the GIS User Community'
              : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            zIndex: 200,
          },
        ).addTo(mapInstance);
        if (dark) {
          cityLabels = L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
            { maxNativeZoom: 16, zIndex: 201 },
          ).addTo(mapInstance);
        }
      }

      updateMapTheme();
      themeObserver = new MutationObserver(updateMapTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      leaflet = L;
    });

    return () => {
      destroyed = true;
      themeObserver?.disconnect();
      map?.remove();
      clearInterval(timer);
    };
  });

  $effect(() => {
    if (!map || !leaflet) return;
    const L = leaflet;
    const currentMap = map;
    const markers = L.layerGroup().addTo(currentMap);
    const mountedCards: ReturnType<typeof mount>[] = [];
    const mapGroups = groupMapPlaces(data.places as (Place & { mapCoords?: [number, number] })[]);
    markerBySlug.clear();
    for (const place of data.places) {
      if (!place.mapCoords) continue;
      const popup = document.createElement("div");
      const marker = L.circleMarker(place.mapCoords, { color: placeColors[place.kind],   radius: 6  })
        .addTo(markers)
        .bindPopup(popup, { maxWidth: 340, minWidth: 260, maxHeight: 480, className: "place-map-popup" });
      markerBySlug.set(place.slug, marker);
      let mounted = false;
      marker.on("popupopen", () => {
        if (mounted) return;
        mounted = true;
        mountedCards.push(untrack(() => mount(PlaceCard, {
          target: popup,
          props: { place, getIndex, getCountdown: countdown, onMove: moveImage, onView: openLightbox, onEdit: openEditPlace, popup: true },
        })));
        // Leaflet initially measures an empty container. Recalculate once the
        // Svelte card is rendered so the popup is positioned and panned into view.
        flushSync();
        marker.getPopup()?.update();
      });
      const element = marker.getElement();
      if (element) {
        element.setAttribute("tabindex", "0");
        element.setAttribute("role", "button");
        element.setAttribute("aria-label", `View ${place.name}`);
        element.addEventListener("keydown", (event) => {
          if (!(event instanceof KeyboardEvent)) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            marker.openPopup();
          }
        });
      }
    }
    function positionMarkers() {
      for (const group of mapGroups) {
        const center = group[0].mapCoords;
        if (!center) continue;
        const origin = currentMap.project(center);
        group.forEach((place, index) => {
          const [x, y] = ringOffset(index, group.length);
          markerBySlug.get(place.slug)?.setLatLng(currentMap.unproject(origin.add([x, y])));
        });
      }
    }
    positionMarkers();
    currentMap.on("zoomend", positionMarkers);
    return () => {
      currentMap.off("zoomend", positionMarkers);
      markerBySlug.clear();
      markers.remove();
      for (const card of mountedCards) void unmount(card);
    };
  });
</script>

<svelte:window onkeydown={handleLightboxKey} />

<svelte:head>
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
  />
  <title>places | aselling.us</title>
</svelte:head>

<h1>Places</h1>

{#if dev}
  <button class="dev-btn mono-label" onclick={openNewPlace}>
    + New Place
  </button>

  <PlaceEditor bind:popover bind:editingPlace placeId={editorPlaceId} />
{/if}

<div id="map" tabindex="-1" aria-label="Places map"></div>

<ul class="places-list">
  {#each data.places as place (place.slug)}
    <li>
      <PlaceCard {place} {getIndex} getCountdown={countdown} onMove={moveImage} onView={openLightbox} onEdit={openEditPlace} onLocate={focusPlaceOnMap} mapReady={!!map && !!leaflet} />
    </li>
  {/each}
</ul>

<dialog class="image-viewer" bind:this={lightboxDialog} aria-label="Place image viewer" onclose={() => (lightboxSlug = null)}>
  <button type="button" class="viewer-close" aria-label="Close image viewer" onclick={() => lightboxDialog?.close()}>×</button>
  {#if lightboxPlace?.images?.length}
    {@const viewerIndex = (imageIndexes[lightboxPlace.slug] ?? 0) % lightboxPlace.images.length}
    <img class="viewer-image" src={lightboxPlace.images[viewerIndex].url} alt={`${lightboxPlace.name}, image ${viewerIndex + 1} of ${lightboxPlace.images.length}`} />
    <div class="viewer-caption">
      <span>{lightboxPlace.name}</span>
      {#if lightboxPlace.images.length > 1}
        <div class="viewer-controls">
          <button type="button" aria-label="Previous image" onclick={() => moveImage(lightboxPlace.slug, lightboxPlace.images?.length ?? 0, -1)}><CircleArrowLeft size={28} color="#2589C8" strokeWidth={1.25} aria-hidden="true" /></button>
          <span aria-live="polite">{viewerIndex + 1} / {lightboxPlace.images.length}</span>
          <button type="button" aria-label="Next image" onclick={() => moveImage(lightboxPlace.slug, lightboxPlace.images?.length ?? 0, 1)}><CircleArrowRight size={28} color="#2589C8" strokeWidth={1.25} aria-hidden="true" /></button>
        </div>
      {/if}
    </div>
  {/if}
</dialog>

<style>
  .places-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 0;
    margin: 1.5rem 0 0;
    list-style: none;
  }

  .image-viewer {
    position: fixed;
    inset: 0;
    width: min(96vw, 1200px);
    max-width: 96vw;
    max-height: 96dvh;
    padding: 3rem 1rem 1rem;
    overflow: auto;
    border: 1px solid #777;
    border-radius: 8px;
    background: #151515;
    color: #fff;
  }
  .image-viewer::backdrop { background: rgba(0, 0, 0, 0.85); }
  .viewer-image { display: block; max-width: 100%; max-height: 78dvh; width: auto; height: auto; object-fit: contain; margin: 0 auto; }
  .viewer-close { position: absolute; top: 0.5rem; right: 0.75rem; }
  .viewer-caption { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem 1rem; margin-top: 0.75rem; }
  .viewer-controls { display: flex; align-items: center; gap: 0.5rem; }
  .viewer-close, .viewer-controls button { display: inline-flex; align-items: center; justify-content: center; min-width: 2.5rem; min-height: 2.5rem; border: 1px solid #aaa; border-radius: 4px; background: #222; color: #fff; cursor: pointer; font-size: 1.1rem; }
  .viewer-close:focus-visible, .viewer-controls button:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }

  :global(.place-map-popup .leaflet-popup-content-wrapper) { padding: 0; overflow: hidden; background: var(--color-bg-elevated); color: var(--color-text); }
  :global(.place-map-popup .leaflet-popup-content) { margin: 0; line-height: normal; }
  :global(.place-map-popup .leaflet-popup-tip) { background: var(--color-bg-elevated); }
  :global(.place-map-popup .leaflet-popup-close-button) { z-index: 2; background: rgba(0, 0, 0, 0.7); color: white; border-radius: 0 0 0 5px; }

  #map {
    height: 480px;
    border-radius: 8px;
  }
</style>
