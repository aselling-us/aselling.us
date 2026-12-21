import { slugify } from "#lib/slugify.js";
import type { Place } from "#lib/types.ts";
import { dev } from "$app/env";
import { error, fail, type Action } from "@sveltejs/kit";
import matter from "gray-matter";
import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  rmdir,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

const placeDir = "src/content/places";
const kinds: Place["kind"][] = [
  "event",
  "travel",
  "lived",
  "want-to-go",
  "third-place",
  "concert",
];

function validSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

function placePath(slug: string): string {
  return path.join(placeDir, `${slug}.md`);
}

function readFields(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  const kind = String(form.get("kind") ?? "");
  const location = String(form.get("location") ?? "").trim();
  const latitudeText = String(form.get("latitude") ?? "").trim();
  const longitudeText = String(form.get("longitude") ?? "").trim();
  const date = String(form.get("date") ?? "").trim();
  const endDate = String(form.get("endDate") ?? "").trim();
  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);

  const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  };

  if (date && !validDate(date))
    return { message: "Enter a valid start date." } as const;
  if (endDate && !validDate(endDate))
    return { message: "Enter a valid end date." } as const;
  if (date && endDate && endDate < date)
    return { message: "End date cannot be before start date." } as const;
  if (!name) return { message: "Name is required." } as const;
  if (!kinds.includes(kind as Place["kind"]))
    return { message: "Choose a valid place kind." } as const;
  if (
    (latitudeText || longitudeText) &&
    (!latitudeText ||
      !longitudeText ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180)
  ) {
    return { message: "Enter valid latitude and longitude values." } as const;
  }
  if (!location && !latitudeText)
    return { message: "Enter a location or coordinates." } as const;
  return {
    fields: {
      name,
      kind,
      location,
      coords: latitudeText ? [latitude, longitude] : undefined,
      date,
      endDate: endDate || null,
      detail: String(form.get("detail") ?? "").trim(),
      body: String(form.get("body") ?? ""),
    },
  } as const;
}

function serialize(
  fields: ReturnType<typeof readFields> & { fields: object },
  original = "",
) {
  const parsed = matter(original);
  const { name, kind, location, coords, date, endDate, detail, body } =
    fields.fields as Extract<
      ReturnType<typeof readFields>,
      { fields: object }
    >["fields"];
  const data: Record<string, unknown> = { ...parsed.data, name, kind };
  for (const [key, value] of Object.entries({
    location,
    coords,
    date,
    detail,
  })) {
    if (value) data[key] = value;
    else delete data[key];
  }
  data.endDate = endDate;
  return matter.stringify(body.replace(/^\n+|\n+$/g, "") + "\n", data);
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowedExtensions = new Set(["png", "jpg", "jpeg", "webp", "avif"]);

async function prepareImages(
  form: FormData,
  original: string,
  originalSlug?: string,
) {
  const parsed = matter(original);
  const storedId = parsed.data.id;
  if (
    storedId != null &&
    (typeof storedId !== "string" || !uuidPattern.test(storedId))
  ) {
    throw new Error("The existing place has an invalid UUID.");
  }
  const requestedId = String(form.get("placeId") ?? "").trim();
  if (!storedId && requestedId && !uuidPattern.test(requestedId)) {
    throw new Error("Invalid place UUID.");
  }
  const id =
    typeof storedId === "string" ? storedId : requestedId || randomUUID();
  if (!storedId) {
    // A new UUID must not already belong to another place or image folder.
    const entries = await readdir(placeDir);
    for (const entry of entries) {
      if (!entry.endsWith(".md") || entry === `${originalSlug}.md`) continue;
      const other = matter(await readFile(path.join(placeDir, entry), "utf8"));
      if (
        typeof other.data.id === "string" &&
        other.data.id.toLowerCase() === id.toLowerCase()
      ) {
        throw Object.assign(new Error("Place UUID already exists."), {
          code: "EPLACEID",
        });
      }
    }
    const existingFolder = await lstat(path.join(placeDir, id)).catch(
      (err: NodeJS.ErrnoException) => {
        if (err.code === "ENOENT") return null;
        throw err;
      },
    );
    if (existingFolder)
      throw Object.assign(new Error("Place UUID already exists."), {
        code: "EPLACEID",
      });
  }
  const prefix = `./${id}/images/`;
  const existing: string[] = Array.isArray(parsed.data.images)
    ? parsed.data.images.filter(
        (p: unknown): p is string =>
          typeof p === "string" &&
          p.startsWith(prefix) &&
          /^[^/\\]+$/.test(p.slice(prefix.length)),
      )
    : [];
  const removed = new Set(form.getAll("removeImage").map(String));
  const images = existing.filter((p) => !removed.has(p));
  const files = form
    .getAll("images")
    .filter((f): f is File => f instanceof File && f.size > 0);
  for (const file of files) {
    const ext = path.extname(file.name).slice(1).toLowerCase();
    if (!allowedExtensions.has(ext))
      throw new Error(`Unsupported image extension: .${ext}`);
  }
  // The editor submits a permutation of visible existing images and uploads.
  // Older clients may omit it; preserve the original order in that case.
  let order: string[] | undefined;
  const submittedOrder = form.get("imageOrder");
  if (typeof submittedOrder === "string") {
    try {
      const parsedOrder: unknown = JSON.parse(submittedOrder);
      if (
        !Array.isArray(parsedOrder) ||
        !parsedOrder.every((item) => typeof item === "string")
      )
        throw new Error();
      const seen = new Set<string>();
      for (const item of parsedOrder) {
        if (seen.has(item)) throw new Error();
        seen.add(item);
        if (item.startsWith("existing:")) {
          if (!existing.includes(item.slice("existing:".length)))
            throw new Error();
        } else if (item.startsWith("upload:")) {
          const raw = item.slice("upload:".length);
          if (!/^(0|[1-9]\d*)$/.test(raw) || Number(raw) >= files.length)
            throw new Error();
        } else throw new Error();
      }
      if (files.some((_, index) => !seen.has(`upload:${index}`)))
        throw new Error();
      order = parsedOrder;
    } catch {
      throw Object.assign(new Error("Invalid image order."), {
        code: "EIMAGEORDER",
      });
    }
  }
  const written: string[] = [];
  const uploadedPaths: string[] = [];
  try {
    if (files.length)
      await mkdir(path.join(placeDir, id, "images"), { recursive: true });
    let number = existing.reduce(
      (max, p) =>
        Math.max(
          max,
          Number(p.slice(prefix.length).match(/^(\d+)-/)?.[1] ?? 0),
        ),
      0,
    );
    for (const file of files) {
      const ext = path.extname(file.name).slice(1).toLowerCase();
      const basename = slugify(
        path.basename(file.name, path.extname(file.name)),
      );
      const filename = `${String(++number).padStart(2, "0")}-${basename}.${ext}`;
      const relative = prefix + filename;
      const target = path.join(placeDir, id, "images", filename);
      await writeFile(target, Buffer.from(await file.arrayBuffer()), {
        flag: "wx",
      });
      written.push(target);
      uploadedPaths.push(relative);
    }
    if (order) {
      const orderedExisting = new Set<string>();
      const reordered = order.flatMap((item) => {
        if (item.startsWith("existing:")) {
          const image = item.slice("existing:".length);
          orderedExisting.add(image);
          return removed.has(image) ? [] : [image];
        }
        return [uploadedPaths[Number(item.slice("upload:".length))]];
      });
      // Preserve any older references that the editor couldn't display.
      images.splice(
        0,
        images.length,
        ...reordered,
        ...existing.filter(
          (image) => !removed.has(image) && !orderedExisting.has(image),
        ),
      );
    } else {
      images.push(...uploadedPaths);
    }
    return {
      id,
      images,
      written,
      deleted: existing
        .filter((p) => removed.has(p))
        .map((p) => path.join(placeDir, id, "images", p.slice(prefix.length))),
    };
  } catch (err) {
    await Promise.all(written.map((p) => unlink(p).catch(() => {})));
    throw err;
  }
}

function originalSlug(form: FormData): string {
  return String(form.get("originalSlug") ?? "");
}

export const createPlace: Action = async ({ request }) => {
  if (!dev) throw error(403, "Forbidden");
  const form = await request.formData();
  const result = readFields(form);
  if ("message" in result) return fail(400, { message: result.message });
  const slug = slugify(result.fields.name);
  try {
    await mkdir(placeDir, { recursive: true });
    // Reserve the slug before writing any uploaded files.
    await writeFile(placePath(slug), "", { encoding: "utf8", flag: "wx" });
    let uploaded: Awaited<ReturnType<typeof prepareImages>> | undefined;
    try {
      uploaded = await prepareImages(form, "");
      const markdown = matter(serialize(result));
      await writeFile(
        placePath(slug),
        matter.stringify(markdown.content, {
          ...markdown.data,
          id: uploaded.id,
          images: uploaded.images,
        }),
        "utf8",
      );
    } catch (err) {
      await Promise.all(
        (uploaded?.written ?? []).map((p) => unlink(p).catch(() => {})),
      );
      await unlink(placePath(slug)).catch(() => {});
      throw err;
    }
    return { success: true, message: `Created ${slug}.md.` };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EIMAGEORDER")
      return fail(400, {
        message: "Invalid image order. Please reopen the editor and try again.",
      });
    if ((err as NodeJS.ErrnoException).code === "EPLACEID")
      return fail(409, {
        message:
          "This place UUID is already in use. Close and reopen the editor to generate another.",
      });
    if ((err as NodeJS.ErrnoException).code === "EEXIST")
      return fail(409, { message: `A place named ${slug}.md already exists.` });
    console.error("Error creating place:", err);
    return fail(500, { message: "Could not create place." });
  }
};

export const updatePlace: Action = async ({ request }) => {
  if (!dev) throw error(403, "Forbidden");
  const form = await request.formData();
  const oldSlug = originalSlug(form);
  if (!validSlug(oldSlug))
    return fail(400, { message: "A valid original place slug is required." });
  const result = readFields(form);
  if ("message" in result) return fail(400, { message: result.message });
  try {
    const original = await readFile(placePath(oldSlug), "utf8");
    const oldName = matter(original).data.name;
    const slug =
      result.fields.name === oldName ? oldSlug : slugify(result.fields.name);
    // Reserve a renamed destination before saving uploaded files.
    if (slug !== oldSlug) await writeFile(placePath(slug), "", { flag: "wx" });
    let uploaded: Awaited<ReturnType<typeof prepareImages>> | undefined;
    try {
      uploaded = await prepareImages(form, original, oldSlug);
      const parsed = matter(serialize(result, original));
      const markdown = matter.stringify(parsed.content, {
        ...parsed.data,
        id: uploaded.id,
        images: uploaded.images,
      });
      if (slug === oldSlug) {
        await writeFile(placePath(oldSlug), markdown, "utf8");
      } else {
        await writeFile(placePath(slug), markdown, "utf8");
        try {
          await unlink(placePath(oldSlug));
        } catch (err) {
          await unlink(placePath(slug)).catch(() => {});
          throw err;
        }
      }
    } catch (err) {
      await Promise.all(
        (uploaded?.written ?? []).map((p) => unlink(p).catch(() => {})),
      );
      if (slug !== oldSlug) await unlink(placePath(slug)).catch(() => {});
      throw err;
    }
    await Promise.all(
      (uploaded?.deleted ?? []).map((p) =>
        unlink(p).catch((err) => console.error("Could not delete image:", err)),
      ),
    );
    return { success: true, message: `Updated ${slug}.md.` };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EIMAGEORDER")
      return fail(400, {
        message: "Invalid image order. Please reopen the editor and try again.",
      });
    if ((err as NodeJS.ErrnoException).code === "EPLACEID")
      return fail(409, {
        message:
          "This place UUID is already in use. Close and reopen the editor to generate another.",
      });
    if ((err as NodeJS.ErrnoException).code === "EEXIST")
      return fail(409, { message: `A place with that name already exists.` });
    if ((err as NodeJS.ErrnoException).code === "ENOENT")
      return fail(404, { message: "Place not found." });
    console.error("Error updating place:", err);
    return fail(500, { message: "Could not update place." });
  }
};

export const deletePlace: Action = async ({ request }) => {
  if (!dev) throw error(403, "Forbidden");
  const slug = originalSlug(await request.formData());
  if (!validSlug(slug))
    return fail(400, { message: "A valid original place slug is required." });
  try {
    const document = matter(await readFile(placePath(slug), "utf8"));
    const id = document.data.id;

    if (id != null) {
      if (typeof id !== "string" || !uuidPattern.test(id)) {
        return fail(400, {
          message:
            "The place has an invalid UUID; its images were not deleted.",
        });
      }

      // Do not remove images that another place still owns or references.
      const entries = await readdir(placeDir);
      for (const entry of entries) {
        if (!entry.endsWith(".md") || entry === `${slug}.md`) continue;
        const other = matter(
          await readFile(path.join(placeDir, entry), "utf8"),
        );
        if (
          (typeof other.data.id === "string" &&
            other.data.id.toLowerCase() === id.toLowerCase()) ||
          (Array.isArray(other.data.images) &&
            other.data.images.some(
              (image: unknown) =>
                typeof image === "string" &&
                image.toLowerCase().startsWith(`./${id.toLowerCase()}/images/`),
            ))
        ) {
          return fail(409, {
            message:
              "Another place uses this image folder, so it was not deleted.",
          });
        }
      }

      const folder = path.join(placeDir, id);
      const stat = await lstat(folder).catch((err: NodeJS.ErrnoException) => {
        if (err.code === "ENOENT") return null;
        throw err;
      });
      if (stat?.isSymbolicLink() || (stat && !stat.isDirectory())) {
        return fail(400, {
          message: "The place image folder is not a directory.",
        });
      }
      if (stat) {
        await rm(path.join(folder, "images"), { recursive: true, force: true });
        // Keep the UUID directory if it contains anything other than images.
        await rmdir(folder).catch((err: NodeJS.ErrnoException) => {
          if (err.code !== "ENOTEMPTY" && err.code !== "ENOENT") throw err;
        });
      }
    }

    await unlink(placePath(slug));
    return { success: true, message: `Deleted ${slug}.md and its images.` };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT")
      return fail(404, { message: "Place not found." });
    console.error("Error deleting place:", err);
    return fail(500, { message: "Could not delete place." });
  }
};
