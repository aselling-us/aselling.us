import type { Place } from "#lib/types.ts";
import { sortPlacesByDate } from "#lib/place-date.js";
import matter from "gray-matter";
import removeMarkdown from "remove-markdown";
import geocodeCache from "../../data/geocode-cache.json";

const files = import.meta.glob<string>("/src/content/places/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

const imageFiles = import.meta.glob<string>(
  "/src/content/places/*/images/*.{jpg,jpeg,png,webp,avif}",
  { eager: true, query: "?url", import: "default" },
);

export type LoadedPlace = Place & {
  mapCoords?: [number, number];
  notesPreview: string;
};

export function getPlaces(): LoadedPlace[] {
  return sortPlacesByDate(
    Object.entries(files).map(([file, raw]) => {
      const { data, content } = matter(raw);
      const coords =
        Array.isArray(data.coords) && data.coords.length === 2
          ? (data.coords as [number, number])
          : undefined;
      const location =
        typeof data.location === "string" ? data.location : undefined;
      const cached = location
        ? (geocodeCache as Record<string, number[] | null>)[location]
        : undefined;
      return {
        id: typeof data.id === "string" ? data.id : undefined,
        images: Array.isArray(data.images)
          ? data.images.flatMap((image: unknown) => {
              if (
                typeof image !== "string" ||
                !/^\.\/[a-f0-9-]{36}\/images\/[^/]+$/i.test(image)
              )
                return [];
              const url = imageFiles[`/src/content/places/${image.slice(2)}`];
              return url ? [{ path: image, url }] : [];
            })
          : [],
        slug: file.split("/").pop()!.replace(/\.md$/, ""),
        name: data.name as string,
        kind: data.kind as Place["kind"],
        coords,
        location,
        date:
          data.date instanceof Date && Number.isFinite(data.date.getTime())
            ? data.date.toISOString().slice(0, 10)
            : data.date == null
              ? ""
              : String(data.date),
        endDate:
          data.endDate instanceof Date &&
          Number.isFinite(data.endDate.getTime())
            ? data.endDate.toISOString().slice(0, 10)
            : typeof data.endDate === "string"
              ? data.endDate
              : null,
        detail: typeof data.detail === "string" ? data.detail : undefined,
        body: content,
        notesPreview: removeMarkdown(content).replace(/\s+/g, " ").trim(),
        mapCoords:
          coords ??
          (cached?.length === 2
            ? ([cached[0], cached[1]] as [number, number])
            : undefined),
      };
    }),
  );
}
