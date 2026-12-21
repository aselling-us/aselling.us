<script lang="ts">
  import { formatDateForInput } from "#lib/date-helper.ts";
  import type { PlaceSearchResult } from "#lib/server/place-search.ts";
  import type { Place } from "#lib/types.ts";
  import { dev } from "$app/env";
  import { deserialize, enhance } from "$app/forms";
  import { Trash } from "@lucide/svelte";
  import { onDestroy, untrack } from "svelte";

  let {
    popover = $bindable<HTMLElement | null>(null),
    editingPlace = $bindable<Place | null>(null),
    placeId = "",
  } = $props();

  let placeForm = $state<HTMLFormElement>(undefined!);
  let reviewDialog = $state<HTMLDialogElement>(undefined!);
  let latitudeInput = $state<HTMLInputElement>(undefined!);
  let longitudeInput = $state<HTMLInputElement>(undefined!);
  let lookupQuery = $state("");
  let lookupResults = $state<PlaceSearchResult[]>([]);
  let lookupMessage = $state("");
  let lookingUp = $state(false);
  let lookupController: AbortController | undefined;

  type ImageItem = { key: string; kind: "existing" | "upload"; name: string; url: string };
  type Upload = { key: string; file: File; url: string };
  let imageInput = $state<HTMLInputElement>();
  let imageItems = $state<ImageItem[]>([]);
  let uploads = $state<Upload[]>([]);
  let imageAnnouncement = $state("");
  let draggedKey = $state<string | null>(null);
  let press: { key: string; pointerId: number; x: number; y: number; active: boolean } | null = null;

  function revokeUploads() {
    for (const upload of uploads) URL.revokeObjectURL(upload.url);
  }

  $effect(() => {
    const currentPlace = editingPlace;
    placeId;
    untrack(() => {
      revokeUploads();
      uploads = [];
      imageItems = (currentPlace?.images ?? []).map((image: { path: string; url: string }) => ({
        key: image.path, kind: "existing" as const,
        name: image.path.split("/").pop() ?? image.path, url: image.url,
      }));
      imageAnnouncement = "";
      draggedKey = null;
      press = null;
    });
  });

  onDestroy(revokeUploads);

  function syncUploadInput() {
    if (!imageInput) return;
    const transfer = new DataTransfer();
    for (const upload of uploads) transfer.items.add(upload.file);
    imageInput.files = transfer.files;
  }

  function addImages(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const chosen = Array.from(input.files ?? []);
    const added = chosen.map((file) => ({ key: crypto.randomUUID(), file, url: URL.createObjectURL(file) }));
    uploads = [...uploads, ...added];
    imageItems = [...imageItems, ...added.map((upload) => ({ key: upload.key, kind: "upload" as const, name: upload.file.name, url: upload.url }))];
    syncUploadInput();
    if (added.length) imageAnnouncement = `Added ${added.length} image${added.length === 1 ? "" : "s"}.`;
  }

  function removeUpload(key: string) {
    const upload = uploads.find((item) => item.key === key);
    if (!upload) return;
    URL.revokeObjectURL(upload.url);
    uploads = uploads.filter((item) => item.key !== key);
    imageItems = imageItems.filter((item) => item.key !== key);
    syncUploadInput();
    imageAnnouncement = `Removed ${upload.file.name}.`;
  }

  function moveImage(key: string, destination: number) {
    const from = imageItems.findIndex((item) => item.key === key);
    if (from < 0 || destination < 0 || destination >= imageItems.length || from === destination) return;
    const reordered = [...imageItems];
    const [item] = reordered.splice(from, 1);
    reordered.splice(destination, 0, item);
    imageItems = reordered;
    imageAnnouncement = `${item.name} moved to position ${destination + 1} of ${reordered.length}.`;
  }

  function startImageDrag(event: PointerEvent, key: string) {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    press = { key, pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  }

  function dragImage(event: PointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return;
    if (!press.active && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return;
    press.active = true;
    draggedKey = press.key;
    event.preventDefault();
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-image-key]");
    const destination = imageItems.findIndex((item) => item.key === target?.dataset.imageKey);
    if (destination >= 0) moveImage(press.key, destination);
  }

  function endImageDrag(event: PointerEvent) {
    if (press?.pointerId !== event.pointerId) return;
    press = null;
    draggedKey = null;
  }

  const imageOrder = $derived(imageItems.map((item) => item.kind === "existing"
    ? `existing:${item.key}`
    : `upload:${uploads.findIndex((upload) => upload.key === item.key)}`));

  function resetLookup() {
    lookupController?.abort();
    lookupQuery = "";
    lookupResults = [];
    lookupMessage = "";
    lookingUp = false;
  }

  $effect(() => {
    placeId;
    resetLookup();
  });

  async function lookupCoordinates() {
    const form = new FormData(placeForm);
    const query = lookupQuery.trim() || String(form.get("location") ?? "").trim() || String(form.get("name") ?? "").trim();
    if (!query) {
      lookupMessage = "Enter a place name or address to search.";
      return;
    }
    lookupController?.abort();
    const controller = new AbortController();
    lookupController = controller;
    lookupResults = [];
    lookupMessage = "";
    lookingUp = true;
    try {
      const body = new FormData();
      body.set("query", query);
      const response = await fetch("?/lookupPlace", {
        method: "POST", body, headers: { "x-sveltekit-action": "true" }, signal: controller.signal,
      });
      const result = deserialize(await response.text());
      if (controller.signal.aborted) return;
      if (result.type === "success") {
        lookupResults = (result.data?.results ?? []) as PlaceSearchResult[];
        if (!lookupResults.length) lookupMessage = "No matching places found. Try a more specific search.";
      } else {
        lookupMessage = result.type === "failure" ? String(result.data?.message ?? "Lookup failed.") : "Lookup failed. Try again.";
      }
    } catch (err) {
      if (!controller.signal.aborted) lookupMessage = "Place lookup is unavailable. Try again.";
    } finally {
      if (lookupController === controller) lookingUp = false;
    }
  }

  function selectLocation(result: PlaceSearchResult) {
    latitudeInput.value = String(result.latitude);
    longitudeInput.value = String(result.longitude);
    lookupResults = [];
    lookupMessage = `Coordinates selected for ${result.label}.`;
  }

  let actionMessage = $state("");
  let reviewFields = $state<{ name: string; value: string }[]>([]);

  function closeEditor() {
    resetLookup();
    revokeUploads();
    uploads = [];
    imageItems = [];
    placeForm?.reset();
    popover?.hidePopover();
    editingPlace = null;
  }

  function reviewChanges() {
    if (!placeForm.reportValidity()) return;

    // Shows the current form values. Add before/after comparisons
    // here once the Place fields are defined.
    reviewFields = Array.from(new FormData(placeForm).entries()).filter(([name]) => name !== "imageOrder").map(
      ([name, value]) => ({
        name,
        value: value instanceof File ? value.name || "(no file)" : value,
      }),
    );

    if (imageItems.length) {
      const removed = new Set(new FormData(placeForm).getAll("removeImage").map(String));
      const kept = imageItems.filter((item) => item.kind !== "existing" || !removed.has(item.key));
      reviewFields.push({ name: "Slideshow order", value: kept.map((item) => item.name).join(", ") || "(no images)" });
    }
    reviewDialog.showModal();
  }

  function confirmUpdate() {
    reviewDialog.close();
    placeForm.requestSubmit();
  }


</script>

<div
  id="place-editor-popover"
  bind:this={popover}
  popover="manual"
  class="editor-popover"
>
  {#if dev}
    {#key editingPlace}
      <form
        bind:this={placeForm}
        method="POST"
        action={editingPlace ? "?/updatePlace" : "?/createPlace"}
        enctype="multipart/form-data"
        use:enhance={() => {
          actionMessage = "";
          return async ({ result, update }) => {
            if (result.type === "success") {
              popover?.hidePopover();
              await update();
              revokeUploads();
              uploads = [];
              imageItems = [];
              editingPlace = null;
            } else {
              actionMessage =
                result.type === "failure"
                  ? String(result.data?.message ?? "Could not save place.")
                  : "Could not save place.";
              await update();
            }
          };
        }}
      >
        <div class="popover-header">
          <h2>{editingPlace ? "Edit Place" : "Create New Place"}</h2>

          <button type="button" onclick={closeEditor} aria-label="Close">
            ✕
          </button>
        </div>

        {#if actionMessage}<p role="alert">{actionMessage}</p>{/if}

        <label>
          Place UUID
          <input
            type="text"
            name="placeId"
            value={editingPlace?.id || placeId}
            readonly
          />
        </label>

        {#if editingPlace}
          <input type="hidden" name="originalSlug" value={editingPlace.slug} />
        {/if}
        <div class="row">
          <label>
            Name <input
              type="text"
              name="name"
              value={editingPlace?.name ?? ""}
              required
            />
          </label>
          <label>
            Kind
            <select
              required
              defaultValue="event"
              name="kind"
              value={editingPlace?.kind ?? "travel"}
            >
              <option value="event">Event</option>
              <option value="travel">Travel</option>
              <option value="lived">Lived</option>
              <option value="want-to-go">Want to go</option>
              <option value="third-place">Third place</option>
              <option value="concert">Concert</option>
            </select>
          </label>
          <label>
            Location Text <input
              name="location"
              value={editingPlace?.location ?? ""}
            />
          </label>
        </div>
        <div class="row">
          <label>
            Latitude <input
              bind:this={latitudeInput}
              name="latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              value={editingPlace?.coords?.[0] ?? ""}
            />
          </label>
          <label>
            Longitude <input
              bind:this={longitudeInput}
              name="longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              value={editingPlace?.coords?.[1] ?? ""}
            />
          </label>
          <label>
            Start date
            <input
              type="date"
              name="date"
              value={editingPlace?.date
                ? formatDateForInput(editingPlace.date)
                : ""}
            />
          </label>
          <label>
            End date (optional)
            <input
              type="date"
              name="endDate"
              value={editingPlace?.endDate ? formatDateForInput(editingPlace.endDate) : ""}
            />
          </label>
        </div>

        <div class="place-lookup">
          <label for="place-search">Find coordinates</label>
          <div class="lookup-controls">
            <input id="place-search" type="search" bind:value={lookupQuery} placeholder="Place name or address" onkeydown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (!lookingUp) void lookupCoordinates(); } }} />
            <button type="button" onclick={lookupCoordinates} disabled={lookingUp}>
              {lookingUp ? "Searching…" : "Search"}
            </button>
          </div>
          <small>Leave blank to search the location or name above. Search data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>.</small>
          {#if lookupMessage}<p role="status">{lookupMessage}</p>{/if}
          {#if lookupResults.length}
            <ul class="lookup-results" aria-label="Place search results">
              {#each lookupResults as result, index (`${result.latitude},${result.longitude},${index}`)}
                <li><button type="button" onclick={() => selectLocation(result)}>{result.label}<small>{result.latitude}, {result.longitude}</small></button></li>
              {/each}
            </ul>
          {/if}
        </div>

        <label>
          Detail <input
            type="text"
            name="detail"
            value={editingPlace?.detail ?? ""}
          />
        </label>
        <label>
          Add slideshow images
          <input bind:this={imageInput} type="file" name="images" accept=".png,.jpg,.jpeg,.webp,.avif" multiple onchange={addImages} />
        </label>
        <input type="hidden" name="imageOrder" value={JSON.stringify(imageOrder)} />
        {#if imageItems.length}
          <fieldset class="image-order">
            <legend>Slideshow image order</legend>
            <p class="image-hint">Drag the handle to reorder, or use the move buttons. The first image is shown first.</p>
            <ol>
              {#each imageItems as image, index (image.key)}
                <li class:dragging={draggedKey === image.key} data-image-key={image.key}>
                  <button type="button" class="drag-handle" aria-label={`Drag ${image.name} to reorder`} title="Drag to reorder" onpointerdown={(event) => startImageDrag(event, image.key)} onpointermove={dragImage} onpointerup={endImageDrag} onpointercancel={endImageDrag}>⠿</button>
                  <img src={image.url} alt="" />
                  <span class="image-name">{image.name}</span>
                  <div class="image-buttons">
                    <button type="button" aria-label={`Move ${image.name} earlier`} disabled={index === 0} onclick={() => moveImage(image.key, index - 1)}>↑</button>
                    <button type="button" aria-label={`Move ${image.name} later`} disabled={index === imageItems.length - 1} onclick={() => moveImage(image.key, index + 1)}>↓</button>
                    {#if image.kind === "existing"}
                      <label><input type="checkbox" name="removeImage" value={image.key} /> Remove</label>
                    {:else}
                      <button type="button" aria-label={`Remove ${image.name}`} onclick={() => removeUpload(image.key)}>Remove</button>
                    {/if}
                  </div>
                </li>
              {/each}
            </ol>
            <p class="sr-only" role="status" aria-live="polite">{imageAnnouncement}</p>
          </fieldset>
        {/if}
        <label>
          Notes (written to md file) <textarea
            placeholder="my trip to arizona was pretty great. i saw some..."
            name="body"
            rows="12"
            >{editingPlace?.body ?? ""}</textarea
          >
        </label>

        <div class="popover-actions">
          <button type="button" onclick={closeEditor}>Cancel</button>

          {#if editingPlace}
            <button type="button" class="primary" onclick={reviewChanges}>
              Review Changes
            </button>

            <button
              type="submit"
              formaction="?/deletePlace"
              formnovalidate
              aria-label="Delete place"
              onclick={(event) => {
                if (!confirm("Delete this place and its images?")) event.preventDefault();
              }}
            >
              <Trash />
            </button>
          {:else}
            <button type="submit" class="primary">Save Place</button>
          {/if}
        </div>

        <dialog bind:this={reviewDialog}>
          <h2>Review place</h2>

          {#each reviewFields as field}
            <p><strong>{field.name}:</strong> {field.value || "(empty)"}</p>
          {/each}

          <div class="popover-actions">
            <button type="button" onclick={() => reviewDialog.close()}>
              Keep editing
            </button>

            <button type="button" class="primary" onclick={confirmUpdate}>
              Update Place
            </button>
          </div>
        </dialog>
      </form>
    {/key}
  {/if}
</div>

<style>
  .editor-popover {
    width: min(650px, 92vw);
    max-height: 90vh;
    padding: 1.5rem;
    border: 1px solid var(--color-hairline);
    border-radius: 8px;
    background: var(--color-bg-elevated);
    color: var(--color-text);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.2);
  }

  .popover-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .popover-header h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  .editor-popover::backdrop,
  dialog::backdrop {
    background: rgba(0, 0, 0, 0.5);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .popover-header,
  .popover-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  input[type="text"],
  input[type="date"],
  textarea {
    flex: 1;
    min-width: 0;
    padding: 0.55rem;
    border: 1px solid var(--color-hairline);
    border-radius: 4px;
    background: var(--color-bg);
    color: var(--color-text);
    font-family: inherit;
    font-size: 0.95rem;
  }

  textarea {
    font-family:
      ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    resize: vertical;
    line-height: 1.5;
  }
  .popover-header h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  .popover-actions {
    justify-content: flex-end;
  }

  button {
    padding: 0.5rem 1rem;
    border: 1px solid var(--color-hairline);
    border-radius: 4px;
    background: var(--color-bg-inset);
    color: var(--color-text);
    cursor: pointer;
  }

  button.primary {
    background: var(--color-accent-bright);
    color: var(--color-bg);
    border-color: var(--color-accent-bright);
  }
  button:hover {
    border-color: var(--color-accent-bright);
  }

  dialog {
    width: min(1000px, 95vw);
    max-height: 85vh;
    overflow: auto;
    background: var(--color-bg-elevated);
    color: var(--color-text);
    border: 1px solid var(--color-hairline);
    border-radius: 8px;
  }

  .image-order { min-width: 0; border: 1px solid var(--color-hairline); border-radius: 4px; }
  .image-hint { margin: 0 0 0.75rem; color: var(--color-text-dim); font-size: 0.85rem; }
  .image-order ol { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  .image-order li { display: flex; align-items: center; gap: 0.5rem; min-width: 0; padding: 0.35rem; border: 1px solid var(--color-hairline); border-radius: 4px; }
  .image-order li.dragging { opacity: 0.6; border-color: var(--color-accent-bright); }
  .image-order img { width: 64px; height: 48px; object-fit: contain; background: var(--color-bg); }
  .image-name { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 0.85rem; }
  .image-buttons { display: flex; align-items: center; flex-wrap: wrap; gap: 0.25rem; }
  .image-buttons button, .drag-handle { min-width: 2rem; min-height: 2rem; padding: 0.25rem; }
  .image-buttons label { font-size: 0.8rem; white-space: nowrap; }
  .drag-handle { cursor: grab; touch-action: none; font-size: 1.2rem; }
  .drag-handle:active { cursor: grabbing; }
  .image-buttons button:disabled { opacity: 0.4; cursor: default; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

  .place-lookup { display: grid; gap: 0.5rem; }
  .lookup-controls { display: flex; gap: 0.5rem; }
  .lookup-controls input { flex: 1; min-width: 0; padding: 0.55rem; border: 1px solid var(--color-hairline); border-radius: 4px; background: var(--color-bg); color: var(--color-text); font: inherit; }
  .place-lookup small { color: var(--color-text-dim); }
  .lookup-results { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.4rem; }
  .lookup-results button { width: 100%; text-align: left; }
  .lookup-results small { display: block; margin-top: 0.25rem; }

  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }
</style>
