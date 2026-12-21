import { dev } from "$app/env";
import { error, fail, type Action } from "@sveltejs/kit";

export type PlaceSearchResult = {
  label: string;
  latitude: number;
  longitude: number;
};

// Nominatim permits at most one request per second for the application.
// Cache results for the lifetime of the development server, including misses.
const cache = new Map<string, PlaceSearchResult[]>();
let nextRequestTime = 0;
let queue: Promise<void> = Promise.resolve();

async function searchPlaces(query: string): Promise<PlaceSearchResult[]> {
  const cached = cache.get(query);
  if (cached) return cached;

  const task = queue.then(async () => {
    const existing = cache.get(query);
    if (existing) return existing;

    const delay = Math.max(0, nextRequestTime - Date.now());
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    nextRequestTime = Date.now() + 1100;

    // The service can be switched without a code change if needed.
    const url = new URL(
      process.env.PLACE_GEOCODER_URL ||
        "https://nominatim.openstreetmap.org/search",
    );
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    const response = await fetch(url, {
      headers: {
        "User-Agent": "aselling.us-place-editor/1.0 (https://aselling.us)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new Error(`Geocoding service returned ${response.status}.`);
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error("Invalid geocoding response.");
    const results = data.flatMap((item: unknown): PlaceSearchResult[] => {
      if (!item || typeof item !== "object") return [];
      const entry = item as Record<string, unknown>;
      const latitude = Number(entry.lat);
      const longitude = Number(entry.lon);
      if (
        typeof entry.display_name !== "string" ||
        !entry.display_name ||
        entry.lat == null ||
        entry.lon == null ||
        (typeof entry.lat === "string" && !entry.lat.trim()) ||
        (typeof entry.lon === "string" && !entry.lon.trim()) ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      )
        return [];
      return [{ label: entry.display_name, latitude, longitude }];
    });
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(query, results);
    return results;
  });
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}

export const lookupPlace: Action = async ({ request }) => {
  if (!dev) throw error(403, "Forbidden");
  const query = String((await request.formData()).get("query") ?? "").trim();
  if (query.length < 3 || query.length > 200) {
    return fail(400, {
      message: "Enter a place name or address between 3 and 200 characters.",
    });
  }
  try {
    return { results: await searchPlaces(query) };
  } catch (err) {
    console.error("Place lookup failed:", err);
    return fail(502, {
      message:
        "Place lookup is unavailable. Try again or enter coordinates manually.",
    });
  }
};
