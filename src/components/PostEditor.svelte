<script lang="ts">
  import type { Post } from "#lib/types.ts";
  import { dev } from "$app/env";
  import { enhance } from "$app/forms";
  import { goto, refreshAll } from "$app/navigation";
  import {
    FileImage,
    FileXCorner,
    Italic,
    LetterB,
    LinkIcon,
    Quote,
    Trash
  } from "@lucide/svelte";
  import { tick } from "svelte";

  import { formatDateForInput } from "#lib/date-helper.ts";
  import { createBodyReviewPatch } from "#lib/post-body-diff.ts";
  import { slugify } from "#lib/slugify.ts";
  import { html } from "diff2html";
  import "diff2html/bundles/css/diff2html.min.css";

  let postForm = $state<HTMLFormElement>(undefined!);
  let diffDialog = $state<HTMLDialogElement>(undefined!);
  let bodyInput = $state<HTMLTextAreaElement>(undefined!);
  let imageInput = $state<HTMLInputElement>(undefined!);
  let pendingImages = $state<File[]>([]);
  let imageError = $state("");
  let diffHtml = $state("");
  let filenameChange = $state("");
  let metadataChanges = $state<
    { field: string; before: string; after: string }[]
  >([]);
  function reviewChanges() {
    if (!editingPost) return;
    const form = new FormData(postForm);
    const value = (name: string) => String(form.get(name) ?? "");

    metadataChanges = [
      { field: "Title", before: editingPost.title, after: value("title") },
      {
        field: "Date",
        before: formatDateForInput(editingPost.date),
        after: value("date"),
      },
      {
        field: "Description",
        before: editingPost.description ?? "",
        after: value("description"),
      },
      {
        field: "Tags",
        before: editingPost.tags.join(", "),
        after: value("tags")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean)
          .join(", "),
      },
      {
        field: "Cover caption",
        before: editingPost.coverCaption ?? "",
        after: value("covercaption"),
      },
      {
        field: "Draft",
        before: editingPost.draft ? "Yes" : "No",
        after: form.get("draft") === "on" ? "Yes" : "No",
      },
    ].filter((change) => change.before !== change.after);

    const cover = form.get("cover");

    if (cover instanceof File && cover.size > 0) {
      metadataChanges.push({
        field: "Cover",
        before: editingPost.cover ? "Current cover" : "None",
        after: cover.name,
      });
    }
    const title = String(new FormData(postForm).get("title") ?? "");
    const oldFilename = `${editingPost.slug}.md`;
    const newFilename = `${slugify(title)}.md`;

    filenameChange =
      oldFilename !== newFilename ? `${oldFilename} → ${newFilename}` : "";

    const patch = createBodyReviewPatch(oldFilename, newFilename, editingPost.body, content);
    diffHtml = patch
      ? html(patch, {
        outputFormat: "side-by-side",
        drawFileList: false,
        matching: "lines",
      })
      : "";

    diffDialog.showModal();
  }
  function confirmUpdate() {
    diffDialog.close();
    postForm.requestSubmit();
  }

  let {
    popover = $bindable<HTMLElement | null>(null),
    editingPost = $bindable<Post | null>(null),
  } = $props();

 

  let content = $state("");
  let removeCover = $state(false);

  $effect(() => {
    editingPost;
    removeCover = false;
    content = editingPost?.body ?? "";
    pendingImages = [];
    imageError = "";
  });

  async function makeBold() {
    const start = bodyInput.selectionStart;
    const end = bodyInput.selectionEnd;
    const selected = content.slice(start, end);

    content = content.slice(0, start) + `**${selected}**` + content.slice(end);

    await tick();
    bodyInput.focus();
    bodyInput.setSelectionRange(start + 2, end + 2);
  }

  async function makeLink() {
    const start = bodyInput.selectionStart;
    const end = bodyInput.selectionEnd;
    const selected = content.slice(start, end);

    content = content.slice(0, start) + `[${selected}]()` + content.slice(end);

    await tick();
    bodyInput.focus();
    bodyInput.setSelectionRange(end + 3, end + 3);
  }

  async function makeItalics() {
    const start = bodyInput.selectionStart;
    const end = bodyInput.selectionEnd;
    const selected = content.slice(start, end);

    content = content.slice(0, start) + `*${selected}*` + content.slice(end);

    await tick();
    bodyInput.focus();
    bodyInput.setSelectionRange(start + 1, end + 1);
  }
  async function makeQuoted() {
    const start = bodyInput.selectionStart;
    const end = bodyInput.selectionEnd;

    const lineStart =
      start === 0 ? 0 : content.lastIndexOf("\n", start - 1) + 1;

    // Don't quote the next line if the selection ends just after a newline.
    const quoteEnd = end > start && content[end - 1] === "\n" ? end - 1 : end;

    const selected = content.slice(lineStart, quoteEnd);
    const quoted = selected
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");

    content = content.slice(0, lineStart) + quoted + content.slice(quoteEnd);

    await tick();
    bodyInput.focus();
    bodyInput.setSelectionRange(
      start + 2,
      end + quoted.length - selected.length,
    );
  }
  async function handleKeydown(
    event: KeyboardEvent & { currentTarget: HTMLTextAreaElement },
  ) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      await makeBold();
    } else if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "i"
    ) {
      event.preventDefault();
      await makeItalics();
    }
  }
  
  async function insertImage() {
    const files = Array.from(imageInput.files ?? []);
    imageInput.value = "";
    if (!files.length) return;

    const selected: File[] = [];
    const duplicates: string[] = [];
    for (const file of files) {
      const existing = [...pendingImages, ...selected].find((image) => image.name === file.name);
      if (existing && (existing.size !== file.size || existing.lastModified !== file.lastModified)) {
        duplicates.push(file.name);
      } else {
        selected.push(file);
        if (!existing) pendingImages = [...pendingImages, file];
      }
    }
    imageError = duplicates.length
      ? `Different images cannot share a filename: ${duplicates.join(", ")}`
      : "";
    if (!selected.length) return;

    const start = bodyInput.selectionStart;
    const end = bodyInput.selectionEnd;
    const markdown = selected
      .map((file) => `![${file.name}](./${encodeURIComponent(file.name)})`)
      .join("\n\n");

    content = content.slice(0, start) + markdown + content.slice(end);

    await tick();
    bodyInput.focus();
    bodyInput.setSelectionRange(
      start + markdown.length,
      start + markdown.length,
    );
  }
</script>

<div
  id="new-post-popover"
  bind:this={popover}
  popover="manual"
  class="editor-popover"
>
  <!-- Keyed on slug so the form resets cleanly when switching between posts -->
  {#if dev}
    {#key editingPost?.slug ?? "new"}
      <form
        bind:this={postForm}
        id="post-form"
        method="POST"
        action={editingPost ? "?/updatePost" : "?/createPost"}
        enctype="multipart/form-data"
        use:enhance={({ formData, submitter }) => {
          for (const image of pendingImages) formData.append("bodyImage", image);
          // Capture these before editingPost is cleared.
          const wasDraft = editingPost?.draft === true;
          const originalSlug = editingPost?.slug;
          const newSlug = slugify(String(formData.get("title") ?? ""));
          const remainsDraft = formData.get("draft") === "on";
          const isDelete =
            submitter?.getAttribute("formaction") === "?/deletePost";

          return async ({ result, update }) => {
            if (result.type === "success") {
              pendingImages = [];
              imageError = "";
              popover?.hidePopover();
              editingPost = null;

              if (
                wasDraft &&
                (isDelete || !remainsDraft || newSlug !== originalSlug)
              ) {
                await goto("/blog");
              } else {
                await update();
                await refreshAll();
              }
            } else {
              console.error("Action result:", result);
              await update();
            }
          };
        }}
      >
        <div class="popover-header">
          <h2>
            {editingPost ? `Edit: ${editingPost.title}` : "Create New Post"}
          </h2>
          <button
            type="button"
            onclick={() => popover?.hidePopover()}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <!-- Pass the original slug when updating so the server knows which file to edit -->
        {#if editingPost}
          <input type="hidden" name="originalTitle" value={editingPost.title} />
          <input
            type="hidden"
            name="originalDraft"
            value={String(editingPost.draft)}
          />
          {#if !editingPost || editingPost.draft}
            <label>
              Notify subscribers when published
              <input
                type="checkbox"
                name="notify"
                checked={editingPost?.notify !== false}
              />
            </label>
          {/if}
          <input
            type="hidden"
            name="existingCover"
            value={editingPost.cover ?? ""}
          />
        {/if}

        <div class="row">
          <label class="required-label">
            Draft
            <input
              name="draft"
              type="checkbox"
              checked={editingPost ? editingPost.draft : true}
            />
          </label>
          <label class="required-label">
            Title
            <input
              type="text"
              name="title"
              value={editingPost?.title ?? ""}
              placeholder="Post title..."
              required
            />
          </label>
        </div>
        <div class="row">
          <label class="required-label">
            Date
            <input
              type="date"
              name="date"
              value={editingPost ? formatDateForInput(editingPost.date) : ""}
              required
            />
          </label>

          <div>
            <label>
              Cover Image
              {#if editingPost?.cover}
                <img
                  src={editingPost.cover}
                  alt={editingPost.coverCaption ?? "Current cover"}
                  style="max-width: 160px; border-radius: 4px;"
                />
              {/if}
              <input
                type="file"
                name="cover"
                accept=".png,.jpg,.jpeg,.webp,.avif,image/*"
              />
            </label>

            {#if editingPost?.cover}
              <button
                type="button"
                aria-label="Remove cover"
                aria-pressed={removeCover}
                onclick={() => (removeCover = !removeCover)}
              >
                <FileXCorner
                  size={28}
                  color="var(--color-accent-bright)"
                  strokeWidth={1.25}
                />
              </button>

              {#if removeCover}
                <input type="hidden" name="removeCover" value="on" />
                <span>Cover will be removed. Click again to undo.</span>
              {/if}
            {/if}
          </div>
        </div>
        <label>
          Cover Caption
          <input
            type="text"
            name="covercaption"
            value={editingPost?.coverCaption ?? ""}
            placeholder="Where does this image come from?"
          />
        </label>

        <label class="required-label">
          Post Description
          <input
            type="text"
            name="description"
            value={editingPost?.description ?? ""}
            placeholder="Short summary..."
          />
        </label>

        <label>
          Tags (comma-separated)
          <input
            type="text"
            name="tags"
            value={editingPost?.tags?.join(", ") ?? ""}
            placeholder="tag1, tag2, tag3..."
          />
        </label>

        <div class="toolkit-row">
          <button type="button" onclick={makeBold} aria-label="Bold">
            <LetterB
              size={24}
              color="var(--color-accent-bright)"
              strokeWidth={2}
            />
          </button>
          <button type="button" onclick={makeItalics} aria-label="Italics">
            <Italic
              size={24}
              color="var(--color-accent-bright)"
              strokeWidth={2}
            />
          </button>
          <button type="button" onclick={makeQuoted} aria-label="Quote">
            <Quote
              size={24}
              color="var(--color-accent-bright)"
              strokeWidth={2}
            />
          </button>
          <button type="button" onclick={makeLink} aria-label="Link">
            <LinkIcon
              size={24}
              color="var(--color-accent-bright)"
              strokeWidth={2}
            />
          </button>
          
          <button
            type="button"
            aria-label="Insert image"
            onclick={() => imageInput.click()}
          >
            <FileImage
              size={24}
              color="var(--color-accent-bright)"
              strokeWidth={2}
            />
          </button>

          <input
            bind:this={imageInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onchange={insertImage}
          />
        </div>

        {#if imageError}
          <p role="alert">{imageError}</p>
        {/if}

        <small>Set an image width in pixels with <code>![Alt text|300](./image.png)</code>.</small>

        <label class="required-label form-body">
          <textarea
            bind:this={bodyInput}
            bind:value={content}
            onkeydown={handleKeydown}
            name="body"
            rows="12"
            placeholder="Write your unformatted markdown here..."
            required></textarea>
        </label>

        <div class="popover-actions">
          <button type="button" onclick={() => popover?.hidePopover()}>
            Cancel
          </button>

          <!-- Only show the delete button when editingPost exists, and configure it to trigger ?/deletePost from page.Server.ts -->
          <!-- When  click <Trash />, the browser runs onclick before submitting the form. -->
          <!-- If you click OK, confirm(...) returns true, nothing prevents the default behavior, and the form submits to ?/deletePost. -->
          <!-- If you click Cancel, e.preventDefault() stops the form submission completely and keeps your editor open. -->

          {#if editingPost}
            <button
              type="submit"
              class="primary"
              onclick={(event) => {
                event.preventDefault();
                if (postForm.reportValidity()) reviewChanges();
              }}
            >
              Review Changes
            </button>
            <button
              type="submit"
              formaction="?/deletePost"
              formnovalidate
              aria-label="Delete Post"
              // confirm makes the cancel or okay
              onclick={(e) => {
                if (!confirm(`Delete "${editingPost?.title}"?`))
                  e.preventDefault();
              }}
            >
              <Trash />
            </button>
          {:else}
            <button type="submit" class="primary">Save Post</button>
          {/if}
        </div>
        <dialog bind:this={diffDialog}>
          <h2>Review changes</h2>

          {#if filenameChange}
            <p>Filename: {filenameChange}</p>
          {/if}
          {#if metadataChanges.length}
            <h3>Post details</h3>

            {#each metadataChanges as change}
              <p>
                <strong>{change.field}:</strong>
                {change.before || "(empty)"} → {change.after || "(empty)"}
              </p>
            {/each}
          {/if}
          {#if diffHtml}
            {@html diffHtml}
          {:else}
            <p>No changes to the post body.</p>
          {/if}

          <button type="button" onclick={() => diffDialog.close()}>
            Keep editing
          </button>

          <button type="button" onclick={confirmUpdate}> Update post </button>
        </dialog>
      </form>
    {/key}

    <!-- draft links and editor controls -->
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

  .editor-popover::backdrop,
  dialog::backdrop {
    background: rgba(0, 0, 0, 0.5);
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

  #post-form {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9rem;
    font-weight: 600;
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

  input::placeholder,
  textarea::placeholder {
    color: var(--color-text-dim);
  }

  textarea {
    font-family:
      ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    resize: vertical;
    line-height: 1.5;
  }

  .popover-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }

  button {
    padding: 0.5rem 1rem;
    border: 1px solid var(--color-hairline);
    border-radius: 4px;
    background: var(--color-bg-inset);
    color: var(--color-text);
    cursor: pointer;
  }

  button:hover {
    border-color: var(--color-accent-bright);
  }

  button.primary {
    background: var(--color-accent-bright);
    color: var(--color-bg);
    border-color: var(--color-accent-bright);
  }

  .required-label::before {
    content: " *";
    color: var(--color-highlight-bright);
  }

  .form-body {
    width: 100%;
    min-height: 150px;
    padding: 1rem;
    border: 1px solid var(--color-hairline);
    border-radius: 4px;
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

  /* diff2html supplies its own light backgrounds. */
  dialog :global(.d2h-wrapper) {
    color: #24292f;
    color-scheme: light;
  }

  dialog :global(.d2h-diff-table) {
    display: table;
    table-layout: fixed;
    width: 100%;
  }

  dialog :global(.d2h-file-side-diff) {
    overflow-x: hidden;
    vertical-align: top;
  }

  dialog :global(.d2h-code-side-linenumber) {
    position: static;
    display: table-cell;
    width: 3.5em;
    vertical-align: top;
  }

  dialog :global(.d2h-code-side-line) {
    display: block;
    box-sizing: border-box;
    width: 100%;
    padding: 0 0.5em;
    white-space: normal;
  }

  dialog :global(.d2h-code-line-ctn) {
    display: inline;
    width: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: normal;
  }

  dialog :global(.d2h-code-line ins),
  dialog :global(.d2h-code-line del),
  dialog :global(.d2h-code-side-line ins),
  dialog :global(.d2h-code-side-line del) {
    display: inline;
  }

  @media (max-width: 600px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
