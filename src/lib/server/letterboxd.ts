import * as cheerio from "cheerio";
import fs from "node:fs/promises";
import { XMLParser } from "fast-xml-parser";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const LETTERBOXD_USER = "aselling";
const OUTPUT_PATH = path.resolve("src/data/letterboxd.json");

const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});

export function getMonthLabel(watchedDate?: string): string {
  return watchedDate ? monthFormatter.format(new Date(watchedDate)) : "";
}

export interface DiaryFilm {
  title: string;
  year: number;
  link: string;
  poster: string;
  liked: boolean;
  rewatch: boolean;
  watchedDate: string;
  id: number | null;
  directors: string[] | null;
}

export interface FavoriteFilm {
  fullName: string;
  title: string;
  year: number;
  link: string;
  posterUrl: string;
  slug: string | null;
  id: number | null;
  directors: string[] | null;
}

export interface LetterboxdData {
  fetchedAt: string;
  username: string;
  films: DiaryFilm[];
  favorites: FavoriteFilm[];
}

// Detect deliberate changes to checked-in favorites without discarding a
// newer automated snapshot when the checked-in data has not changed.
export function selectCachedFavorites(
  saved: FavoriteFilm[],
  cached: FavoriteFilm[],
  savedBaseline: FavoriteFilm[] | null,
): FavoriteFilm[] {
  if (!savedBaseline || JSON.stringify(saved) !== JSON.stringify(savedBaseline)) {
    return saved.length ? saved : cached;
  }
  return cached.length ? cached : saved;
}

// Run with: node --env-file-if-exists=.env --import tsx src/lib/server/letterboxd.ts --enrich-tmdb
// TMDB_ACCESS_TOKEN is the API Read Access Token, not a Letterboxd credential.
type TmdbMovie = {
  id: number;
  title: string;
  original_title: string;
  release_date?: string;
  poster_path: string | null;
  vote_count?: number;
};

type TmdbCredits = { crew: { job: string; name: string }[] };
type TmdbMetadata = { id: number; poster: string; directors: string[] };

function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// For same-title, same-year entries, use a large vote-count gap only when
// the leading film has substantial data. Otherwise leave it for review.
function selectClearMatch(candidates: TmdbMovie[]): TmdbMovie | undefined {
  const unique = [
    ...new Map(candidates.map((film) => [film.id, film])).values(),
  ];
  if (unique.length === 1) return unique[0];
  const ranked = unique.sort(
    (a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0),
  );
  if (
    ranked.length > 1 &&
    (ranked[0].vote_count ?? 0) >= 100 &&
    (ranked[0].vote_count ?? 0) >= 20 * Math.max(1, ranked[1].vote_count ?? 0)
  )
    return ranked[0];
  return undefined;
}

async function tmdbGet<T>(
  pathname: string,
  token: string,
  query?: Record<string, string>,
): Promise<T> {
  const url = new URL(`https://api.themoviedb.org/3/${pathname}`);
  for (const [key, value] of Object.entries(query ?? {}))
    url.searchParams.set(key, value);
  for (let attempt = 0; attempt < 3; attempt++) {
    // Keep bulk enrichment below TMDB's published upper rate limits.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (response.ok) return (await response.json()) as T;
    if (response.status === 401 || response.status === 403)
      throw new Error(
        `TMDB authentication failed (${response.status}); check TMDB_ACCESS_TOKEN.`,
      );
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      const retry = Number(response.headers.get("retry-after"));
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          Math.min(
            10000,
            Number.isFinite(retry) && retry > 0
              ? retry * 1000
              : 1000 * (attempt + 1),
          ),
        ),
      );
      continue;
    }
    throw new Error(
      `TMDB request failed (${response.status}) for ${pathname}.`,
    );
  }
  throw new Error(`TMDB request failed for ${pathname}.`);
}

export async function enrichTmdb(
  films: DiaryFilm[],
  token: string,
): Promise<{ films: DiaryFilm[]; unmatched: string[] }> {
  if (!token.trim())
    throw new Error(
      "Set TMDB_ACCESS_TOKEN to your TMDB API Read Access Token.",
    );
  const updated = films.map((film) => ({ ...film }));
  const cache = new Map<string, TmdbMetadata | null>();
  const unmatched: string[] = [];
  for (const film of updated) {
    if (film.poster && film.directors?.length) continue;
    const key = film.id
      ? `id:${film.id}`
      : `title:${normalizeTitle(film.title)}:${film.year}`;
    let metadata = cache.get(key);
    if (metadata === undefined) {
      let movie: TmdbMovie | undefined;
      if (film.id) {
        movie = await tmdbGet<TmdbMovie>(`movie/${film.id}`, token);
      } else if (film.year && normalizeTitle(film.title)) {
        // Narrow common titles by the diary year first. This avoids discarding
        // good matches just because an unfiltered search spans many pages.
        const exactYearResults: TmdbMovie[] = [];
        let exactPage = 1;
        let exactPages = 1;
        do {
          const search = await tmdbGet<{
            results: TmdbMovie[];
            total_pages: number;
          }>("search/movie", token, {
            query: film.title,
            year: String(film.year),
            include_adult: "true",
            page: String(exactPage),
          });
          if (
            !Array.isArray(search.results) ||
            !Number.isInteger(search.total_pages) ||
            search.total_pages < 0
          )
            throw new Error("Invalid TMDB search response.");
          exactPages = search.total_pages;
          exactYearResults.push(...search.results);
          exactPage++;
        } while (exactPage <= exactPages && exactPage <= 5);
        if (exactPages <= 5) {
          const wanted = normalizeTitle(film.title);
          const matches = exactYearResults.filter(
            (result) =>
              result.release_date?.slice(0, 4) === String(film.year) &&
              [result.title, result.original_title].some(
                (title) =>
                  typeof title === "string" && normalizeTitle(title) === wanted,
              ),
          );
          movie = selectClearMatch(matches);
        }
        if (!movie) {
          // Search without a year filter: the diary and TMDB can use different
          // festival and theatrical release years. Inspect all result pages
          // before selecting a unique candidate.
          const results: TmdbMovie[] = [];
          let page = 1;
          let pages = 1;
          do {
            const search = await tmdbGet<{
              results: TmdbMovie[];
              total_pages: number;
            }>("search/movie", token, {
              query: film.title,
              include_adult: "true",
              page: String(page),
            });
            if (
              !Array.isArray(search.results) ||
              !Number.isInteger(search.total_pages) ||
              search.total_pages < 0
            )
              throw new Error("Invalid TMDB search response.");
            pages = search.total_pages;
            results.push(...search.results);
            page++;
          } while (page <= pages && page <= 5);

          // Very broad searches require manual review rather than guessing from
          // the first few pages. Never choose between equally plausible titles.
          if (pages <= 5) {
            const wanted = normalizeTitle(film.title);
            const candidates = results.filter((result) => {
              const year = Number(result.release_date?.slice(0, 4));
              return Number.isInteger(year) && Math.abs(year - film.year) <= 1;
            });
            const exact = candidates.filter((result) =>
              [result.title, result.original_title].some(
                (title) =>
                  typeof title === "string" && normalizeTitle(title) === wanted,
              ),
            );
            const sameYear = exact.filter(
              (result) =>
                result.release_date?.slice(0, 4) === String(film.year),
            );
            if (sameYear.length) movie = selectClearMatch(sameYear);
            else movie = selectClearMatch(exact);
            if (!movie && exact.length === 0 && wanted.length >= 12) {
              // A longer alternate title may add a subtitle; only use it when
              // the year agrees and precisely one title starts with the original.
              const extended = candidates.filter(
                (result) =>
                  result.release_date?.slice(0, 4) === String(film.year) &&
                  [result.title, result.original_title].some(
                    (title) =>
                      typeof title === "string" &&
                      normalizeTitle(title).startsWith(`${wanted} `),
                  ),
              );
              if (extended.length === 1) movie = extended[0];
            }
          }
        }
      }
      if (!movie || !Number.isSafeInteger(movie.id) || movie.id <= 0) {
        cache.set(key, null);
        unmatched.push(`${film.title} (${film.year})`);
        continue;
      }
      const credits = await tmdbGet<TmdbCredits>(
        `movie/${movie.id}/credits`,
        token,
      );
      if (!Array.isArray(credits.crew))
        throw new Error(`Invalid TMDB credits for ${movie.id}.`);
      metadata = {
        id: movie.id,
        poster: movie.poster_path
          ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
          : "",
        directors: [
          ...new Set(
            credits.crew
              .filter((person) => person.job === "Director" && person.name)
              .map((person) => person.name),
          ),
        ],
      };
      cache.set(key, metadata);
    }
    if (!metadata) continue;
    film.id ??= metadata.id;
    if (!film.poster) film.poster = metadata.poster;
    if (!film.directors?.length && metadata.directors.length)
      film.directors = metadata.directors;
  }
  return { films: updated, unmatched };
}

export async function enrichStoredTmdb(): Promise<void> {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim();
  if (!token)
    throw new Error(
      "Set TMDB_ACCESS_TOKEN to your TMDB API Read Access Token.",
    );
  const previous = JSON.parse(
    await fs.readFile(OUTPUT_PATH, "utf8"),
  ) as LetterboxdData;
  if (!Array.isArray(previous.films))
    throw new Error("Invalid Letterboxd JSON: films must be an array.");
  const { films, unmatched } = await enrichTmdb(previous.films, token);
  if (JSON.stringify(films) !== JSON.stringify(previous.films)) {
    await fs.writeFile(
      OUTPUT_PATH,
      JSON.stringify({ ...previous, films }, null, 2) + "\n",
      "utf8",
    );
  }
  console.log(
    `TMDB enrichment finished; ${unmatched.length} films need a manual match.`,
  );
  for (const title of unmatched)
    console.warn(`Unmatched or ambiguous: ${title}`);
}

// Headed by default (Cloudflare blocks headless). HEADLESS=1 opts in.
async function launchBrowser() {
  const opts = {
    headless: process.env.HEADLESS ? true : false,
    ignoreDefaultArgs: ["--enable-automation"],
    args: ["--disable-blink-features=AutomationControlled"],
  };
  try {
    return await chromium.launch({ channel: "chrome", ...opts });
  } catch {
    return await chromium.launch(opts);
  }
}

// CSV fields may contain quoted commas, quotes, and newlines.
export function parseDiaryCsv(csv: string): DiaryFilm[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char === '"' && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && csv[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Invalid diary CSV: unterminated quoted field.");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const headers =
    rows.shift()?.map((header) => header.replace(/^\uFEFF/, "").trim()) ?? [];
  for (const name of ["Name", "Year", "Letterboxd URI", "Watched Date"]) {
    if (!headers.includes(name))
      throw new Error(`Diary CSV is missing the ${name} column.`);
  }
  const column = (values: string[], name: string) =>
    values[headers.indexOf(name)]?.trim() ?? "";
  return rows
    .filter((values) => values.some((value) => value.trim()))
    .map((values, index) => {
      const title = column(values, "Name");
      const link = column(values, "Letterboxd URI");
      const watchedDate = column(values, "Watched Date");
      if (!title || !link || !/^\d{4}-\d{2}-\d{2}$/.test(watchedDate)) {
        throw new Error(`Diary CSV has an invalid entry on row ${index + 2}.`);
      }
      return {
        title,
        year: Number(column(values, "Year")) || 0,
        link,
        poster: "",
        liked: false,
        rewatch: column(values, "Rewatch").toLowerCase() === "yes",
        watchedDate,
        id: null,
        directors: null,
      };
    });
}

// Match each incoming viewing at most once so repeated watches are retained.
export function mergeDiary(
  existing: DiaryFilm[],
  incoming: DiaryFilm[],
): DiaryFilm[] {
  const result = [...existing];
  const matched = new Set<number>();
  for (const film of incoming) {
    let index = result.findIndex(
      (item, i) =>
        !matched.has(i) &&
        item.link === film.link &&
        item.watchedDate === film.watchedDate,
    );
    if (index < 0)
      index = result.findIndex(
        (item, i) =>
          !matched.has(i) &&
          item.watchedDate === film.watchedDate &&
          item.year === film.year &&
          item.title.trim().toLocaleLowerCase() ===
            film.title.trim().toLocaleLowerCase(),
      );
    if (index < 0) {
      result.push(film);
      index = result.length - 1;
    } else {
      const old = result[index];
      result[index] = {
        ...old,
        ...film,
        poster: old.poster || film.poster,
        id: film.id ?? old.id,
        directors: film.directors?.length ? film.directors : old.directors,
        // A CSV export doesn't contain a like flag; avoid erasing an RSS value.
        liked: film.liked || old.liked,
      };
    }
    matched.add(index);
  }
  return result.sort((a, b) => b.watchedDate.localeCompare(a.watchedDate));
}

export async function fetchDiary(
  previous: LetterboxdData | null,
): Promise<DiaryFilm[]> {
  const response = await fetch(
    `https://letterboxd.com/${LETTERBOXD_USER}/rss/`,
    {
      headers: {
        "User-Agent": `aselling.us media snapshot (${process.env.EMAIL ?? ""})`,
      },
    },
  );
  if (!response.ok)
    throw new Error(`${response.status} ${response.statusText} for RSS`);
  const parser = new XMLParser({
    ignoreAttributes: false,
    isArray: (name) => name === "item",
  });
  const parsed = parser.parse(await response.text());
  if (!parsed?.rss?.channel || !Array.isArray(parsed.rss.channel.item))
    throw new Error("Invalid Letterboxd RSS response.");
  const cachedDirectors = new Map(
    (previous?.films ?? [])
      .filter((film) => film.id && film.directors?.length)
      .map((film) => [film.id!, film.directors!]),
  );
  const films = (parsed.rss.channel.item as Record<string, unknown>[])
    .filter((item) => item["letterboxd:watchedDate"])
    .map((item) => {
      const id = item["tmdb:movieId"] ? Number(item["tmdb:movieId"]) : null;
      return {
        title: String(item["letterboxd:filmTitle"] ?? ""),
        year: Number(item["letterboxd:filmYear"] ?? 0),
        link: String(item.link ?? ""),
        poster:
          typeof item.description === "string"
            ? (item.description.match(/<img src="([^"]+)"/)?.[1] ?? "")
            : "",
        liked: item["letterboxd:memberLike"] === "Yes",
        rewatch: item["letterboxd:rewatch"] === "Yes",
        watchedDate: String(item["letterboxd:watchedDate"]),
        id,
        directors: (id && cachedDirectors.get(id)) || [],
      };
    });
  for (const film of films) {
    if (film.id && !film.directors.length) {
      try {
        const res = await fetch(`https://www.themoviedb.org/movie/${film.id}`);
        if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
        const $ = cheerio.load(await res.text());
        film.directors = $("#featured_crew li.profile")
          .filter((_, el) =>
            $(el)
              .find(".character")
              .text()
              .split(",")
              .some((role) => role.trim() === "Director"),
          )
          .map((_, el) => $(el).find("a").first().text().trim())
          .get()
          .filter(Boolean);
        if (film.directors.length) cachedDirectors.set(film.id, film.directors);
      } catch (err) {
        console.warn(
          `Directors lookup failed for ${film.id}:`,
          (err as Error).message,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  return films;
}

// Each scrape starts from a cache-disabled reload and waits for the load event.
async function navigateFresh(page: import("playwright").Page, url: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.goto(url, { waitUntil: "load" });
  await page.reload({ waitUntil: "load" });
}

type PosterDescriptor = {
  slug: string;
  posterId: string | number | null;
  cacheKey: string;
};

async function resolvePosterUrls(
  page: import("playwright").Page,
  items: PosterDescriptor[],
): Promise<(string | null)[]> {
  return await page.evaluate(async (items) => {
    const output: (string | null)[] = new Array(items.length).fill(null);
    let index = 0;
    await Promise.all(
      Array.from({ length: Math.min(2, items.length) }, async () => {
        while (index < items.length) {
          const i = index++;
          const item = items[i];
          if (!item.slug || !item.cacheKey) continue;
          const part = item.posterId
            ? `${encodeURIComponent(String(item.posterId))}/`
            : "";
          const url = `/film/${encodeURIComponent(item.slug)}/poster/std/${part}600/?k=${encodeURIComponent(item.cacheKey)}`;
          try {
            const response = await fetch(url, {
              headers: { Accept: "application/json" },
            });
            if (!response.ok) continue;
            const data = await response.json();
            if (typeof data.url === "string" && data.url.startsWith("https://"))
              output[i] = data.url;
          } catch {
            /* Keep the previously saved poster. */
          }
        }
      }),
    );
    return output;
  }, items);
}

export async function fetchFavorites(): Promise<FavoriteFilm[]> {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await navigateFresh(page, `https://letterboxd.com/${LETTERBOXD_USER}/`);

    console.log("Page URL:", page.url());
    console.log("Page title:", await page.title());
    console.log(
      "Page text:",
      (await page.locator("body").innerText()).slice(0, 500),
    );
    const items = page.locator("#favourites [data-item-link]");
    await items.first().waitFor({ state: "attached", timeout: 15_000 });
    // Best-effort: give posters a few seconds, never throw
    await page
      .waitForFunction(
        () => {
          const imgs = [
            ...document.querySelectorAll<HTMLImageElement>("#favourites img"),
          ];
          return (
            imgs.length > 0 && imgs.every((i) => i.src.includes("/resized/"))
          );
        },
        undefined,
        { timeout: 8_000 },
      )
      .catch(() => {});
    const entries = await items.evaluateAll((nodes) =>
      nodes.map((el) => {
        let details: {
          preferredAlternativePosterId?: string | number;
          cacheBustingKey?: string;
        } = {};
        try {
          details = JSON.parse(
            el.getAttribute("data-resolvable-poster-path") ?? "{}",
          );
        } catch {
          /* Keep existing artwork. */
        }
        const fullName = el.getAttribute("data-item-full-display-name") ?? "";
        const year = Number(
          el.getAttribute("data-item-release-year") ||
            fullName.match(/\((\d{4})\)$/)?.[1] ||
            0,
        );
        return {
          fullName,
          title: (el.getAttribute("data-item-name") || fullName).replace(
            /\s*\(\d{4}\)$/,
            "",
          ),
          year,
          link: `https://letterboxd.com${
            el.getAttribute("data-item-link") ?? ""
          }`,
          posterUrl: (() => {
            const img = el.querySelector("img");
            const srcset = img?.getAttribute("srcset");
            const high = srcset?.split(",").pop()?.trim().split(" ")[0];
            const src = img?.currentSrc || img?.getAttribute("src") || "";
            return high || (src.includes("/resized/") ? src : "");
          })(),
          slug: el.getAttribute("data-item-slug"),
          posterId: details.preferredAlternativePosterId ?? null,
          cacheKey: details.cacheBustingKey ?? "",
          id: null,
          directors: null,
        };
      }),
    );
    const posters = await resolvePosterUrls(
      page,
      entries.map((entry) => ({
        slug: entry.slug ?? "",
        posterId: entry.posterId,
        cacheKey: entry.cacheKey,
      })),
    );
    return entries.map(
      ({ posterId: _posterId, cacheKey: _cacheKey, ...entry }, index) => ({
        ...entry,
        posterUrl: posters[index] || entry.posterUrl,
      }),
    );
  } finally {
    await browser.close();
  }
}

// Keys identify a specific viewing, including imported boxd.it links.
function posterDateKey(title: string, year: number, date: string): string {
  return `date:${date}:${year}:${title.normalize("NFKC").trim().toLocaleLowerCase()}`;
}

function posterLinkKey(link: string): string {
  try {
    const url = new URL(link);
    return `link:${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

// A key is usable only when it identifies one entry on each side. In
// particular, do not guess which same-day rewatch owns a custom poster.
function uniqueIndexes<T>(items: T[], keyFor: (item: T) => string): Map<string, number> {
  const indexes = new Map<string, number>();
  const duplicates = new Set<string>();
  items.forEach((item, index) => {
    const key = keyFor(item);
    if (!key || duplicates.has(key)) return;
    if (indexes.has(key)) {
      indexes.delete(key);
      duplicates.add(key);
    } else {
      indexes.set(key, index);
    }
  });
  return indexes;
}

function preservePosterFields<T>(
  incoming: T[],
  saved: T[],
  keys: ((item: T) => string)[],
  getPoster: (item: T) => string,
  setPoster: (item: T, poster: string) => T,
  onlyIfMissing = false,
): T[] {
  const result = [...incoming];
  const matched = new Set<number>();
  const usedSaved = new Set<number>();
  for (const keyFor of keys) {
    const currentIndexes = uniqueIndexes(incoming, keyFor);
    const savedIndexes = uniqueIndexes(saved, keyFor);
    for (const [key, currentIndex] of currentIndexes) {
      const savedIndex = savedIndexes.get(key);
      if (savedIndex === undefined || matched.has(currentIndex) || usedSaved.has(savedIndex)) continue;
      if (onlyIfMissing && getPoster(result[currentIndex])) continue;
      const poster = getPoster(saved[savedIndex]);
      if (!poster) continue;
      result[currentIndex] = setPoster(result[currentIndex], poster);
      matched.add(currentIndex);
      usedSaved.add(savedIndex);
    }
  }
  return result;
}

export function preferSavedPosters(
  films: DiaryFilm[],
  favorites: FavoriteFilm[],
  saved: LetterboxdData | null,
  { preferFreshFavorites = false }: { preferFreshFavorites?: boolean } = {},
): { films: DiaryFilm[]; favorites: FavoriteFilm[] } {
  if (!saved) return { films, favorites };
  return {
    films: preservePosterFields(
      films,
      saved.films ?? [],
      [
        (film) => film.watchedDate && posterLinkKey(film.link)
          ? `${film.watchedDate}:${posterLinkKey(film.link)}` : "",
        (film) => film.title && film.year && film.watchedDate
          ? posterDateKey(film.title, film.year, film.watchedDate) : "",
      ],
      (film) => film.poster,
      (film, poster) => ({ ...film, poster }),
    ),
    favorites: preservePosterFields(
      favorites,
      saved.favorites ?? [],
      [
        (film) => posterLinkKey(film.link),
        (film) => film.slug ? `slug:${film.slug.toLowerCase()}` : "",
        (film) => film.title && film.year
          ? posterDateKey(film.title, film.year, "favorite") : "",
      ],
      (film) => film.posterUrl,
      (film, posterUrl) => ({ ...film, posterUrl }),
      preferFreshFavorites,
    ),
  };
}

export async function fetchDiaryPosters(): Promise<Map<string, string>> {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await navigateFresh(
      page,
      `https://letterboxd.com/${LETTERBOXD_USER}/diary/`,
    );
    const posters = new Map<string, string>();
    const ambiguousDates = new Set<string>();
    const visited = new Set<string>();
    let pages = 0;
    while (true) {
      if (visited.has(page.url()))
        throw new Error("Repeated diary pagination URL.");
      visited.add(page.url());
      await page
        .locator(
          "tr.diary-entry-row [data-item-slug], tr.diary-entry-row [data-film-slug]",
        )
        .first()
        .waitFor({ state: "attached", timeout: 15_000 });
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      });
      await page
        .waitForFunction(
          () => {
            const images = [
              ...document.querySelectorAll<HTMLImageElement>(
                "tr.diary-entry-row [data-item-slug] img, tr.diary-entry-row [data-film-slug] img",
              ),
            ];
            return (
              images.length > 0 &&
              images.every((img) => img.currentSrc.includes("/resized/"))
            );
          },
          undefined,
          { timeout: 1500 },
        )
        .catch(() => {});
      const rows = await page
        .locator("tr.diary-entry-row")
        .evaluateAll((nodes) =>
          nodes.map((row) => {
            const item = row.querySelector<HTMLElement>(
              "[data-item-slug], [data-film-slug]",
            );
            const img = item?.querySelector<HTMLImageElement>("img");
            const date = row
              .querySelector(".daydate")
              ?.getAttribute("href")
              ?.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
            let details: {
              preferredAlternativePosterId?: string | number;
              cacheBustingKey?: string;
            } = {};
            try {
              details = JSON.parse(
                item?.getAttribute("data-resolvable-poster-path") ?? "{}",
              );
            } catch {
              /* Leave this poster unresolved. */
            }
            return {
              slug:
                item?.getAttribute("data-item-slug") ??
                item?.getAttribute("data-film-slug") ??
                "",
              posterId: details.preferredAlternativePosterId ?? null,
              cacheKey: details.cacheBustingKey ?? "",
              title:
                row.querySelector(".primaryname a")?.textContent?.trim() ?? "",
              year: Number(
                row.querySelector(".col-releaseyear")?.textContent?.trim(),
              ),
              date: date ? `${date[1]}-${date[2]}-${date[3]}` : "",
              link: item?.getAttribute("data-target-link") ?? "",
              src: img?.currentSrc || img?.getAttribute("src") || "",
            };
          }),
        );
      // Use the page's same-origin poster endpoint when its LazyPoster
      // component has not populated the image yet. Failures retain old data.
      const resolved = await resolvePosterUrls(page, rows);
      for (const [index, row] of rows.entries()) {
        const src = resolved[index] || row.src;
        if (!src.includes("/resized/") || src.includes("empty-poster"))
          continue;
        const poster = src.replace(/-0-\d+-0-\d+-crop/, "-0-600-0-900-crop");
        if (row.link) {
          const key = posterLinkKey(
            new URL(row.link, "https://letterboxd.com").href,
          );
          if (key) posters.set(key, poster);
        }
        if (row.title && row.year && row.date) {
          const key = posterDateKey(row.title, row.year, row.date);
          if (posters.has(key)) {
            posters.delete(key);
            ambiguousDates.add(key);
          } else if (!ambiguousDates.has(key)) posters.set(key, poster);
        }
      }
      pages++;
      console.log(
        `Checked diary page ${pages}: ${resolved.filter(Boolean).length}/${rows.length} posters resolved.`,
      );
      const nextLink = page.locator(".pagination a.next");
      const next = (await nextLink.count())
        ? await nextLink.first().getAttribute("href")
        : null;
      if (!next) break;
      const nextUrl = new URL(next, page.url());
      if (
        nextUrl.origin !== "https://letterboxd.com" ||
        !nextUrl.pathname.startsWith(`/${LETTERBOXD_USER}/diary/`)
      )
        throw new Error("Unexpected diary pagination URL.");
      await page.goto(nextUrl.href, { waitUntil: "load" });
    }
    console.log(`Checked custom posters across ${pages} diary pages.`);
    return posters;
  } finally {
    await browser.close();
  }
}

/**
 * Combines diary, favorites and custom posters into src/lib/data/letterboxd.json
 */
export async function writeLetterboxdJson() {
  const timeNow = new Date().toLocaleTimeString();
  console.log(timeNow);
  const start: number = performance.now();

  let previous: LetterboxdData | null = null;
  try {
    previous = JSON.parse(await fs.readFile(OUTPUT_PATH, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  // Keep the last automated snapshot, while retaining corrections in the repo.
  let history = previous?.films ?? [];
  let cachedSnapshot: LetterboxdData | null = null;
  const snapshotPath = process.env.LETTERBOXD_SNAPSHOT_PATH?.trim();
  if (snapshotPath) {
    try {
      cachedSnapshot = JSON.parse(
        await fs.readFile(snapshotPath, "utf8"),
      ) as LetterboxdData;
      if (!Array.isArray(cachedSnapshot.films))
        throw new Error("Invalid cached Letterboxd snapshot.");
      history = mergeDiary(cachedSnapshot.films, history);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
  // The export remains read only.

  const exportPath = process.env.LETTERBOXD_DIARY_CSV?.trim();
  if (exportPath) {
    const imported = parseDiaryCsv(await fs.readFile(exportPath, "utf8"));
    history = mergeDiary(imported, history);
  }
  let recent: DiaryFilm[] = [];
  try {
    recent = await fetchDiary(previous);
  } catch (err) {
    if (!history.length) throw err;
    console.warn(
      "Letterboxd RSS unavailable; keeping saved diary:",
      (err as Error).message,
    );
  }
  const films = mergeDiary(history, recent);

  let favoriteBaseline: FavoriteFilm[] | null = null;
  const baselinePath = process.env.LETTERBOXD_FAVORITES_BASELINE_PATH?.trim();
  if (baselinePath) {
    try {
      const baseline = JSON.parse(await fs.readFile(baselinePath, "utf8"));
      if (Array.isArray(baseline)) favoriteBaseline = baseline;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
  let favorites = selectCachedFavorites(
    previous?.favorites ?? [], cachedSnapshot?.favorites ?? [], favoriteBaseline,
  );
  let fetchedFavorites = false;
  try {
    const fetched = await fetchFavorites();
    if (fetched.length > 0) {
      fetchedFavorites = true;
      const cached = new Map(favorites.map((film) => [film.link, film]));
      favorites = fetched.map((film) => ({
        ...film,
        posterUrl: film.posterUrl || cached.get(film.link)?.posterUrl || "",
        id: cached.get(film.link)?.id ?? film.id,
        directors: cached.get(film.link)?.directors ?? film.directors,
      }));
    }
  } catch (err) {
    console.warn(
      "fetchFavorites failed, keeping previous:",
      (err as Error).message,
    );
  }

  let posters = new Map<string, string>();
  try {
    posters = await fetchDiaryPosters();
  } catch (e) {
    console.warn(
      "fetchDiaryPosters failed, using RSS posters:",
      (e as Error).message,
    );
  }
  console.log("Diary poster lookup keys:", posters.size);

  // A title and date fallback is safe only when the saved snapshot also has
  // one matching viewing. Prefer the exact diary entry URL whenever possible.
  const dateCounts = new Map<string, number>();
  for (const film of films) {
    const key = posterDateKey(film.title, film.year, film.watchedDate);
    dateCounts.set(key, (dateCounts.get(key) ?? 0) + 1);
  }
  for (const film of films) {
    const key = posterDateKey(film.title, film.year, film.watchedDate);
    const custom =
      posters.get(posterLinkKey(film.link)) ??
      (dateCounts.get(key) === 1 ? posters.get(key) : undefined);
    film.poster = custom || film.poster;
  }
  // Preserve checked-in diary artwork, while allowing a successful favorites
  // scrape to update the custom posters chosen on Letterboxd.
  const output = process.env.LETTERBOXD_PREFER_SAVED_POSTERS === "1"
    ? preferSavedPosters(films, favorites, previous, { preferFreshFavorites: fetchedFavorites })
    : { films, favorites };
  const nextData: LetterboxdData = {
    fetchedAt: timeNow,
    username: LETTERBOXD_USER,
    films: output.films,
    // Keep previous favorites if a scrape came back empty
    favorites: output.favorites.length > 0 ? output.favorites : (previous?.favorites ?? []),
  };

  const unchanged =
    previous &&
    JSON.stringify({ ...previous, fetchedAt: null }) ===
      JSON.stringify({ ...nextData, fetchedAt: null });

  if (unchanged) {
    console.log(
      `letterboxd.json: unchanged (last update ${previous?.fetchedAt})`,
    );
    return;
  }

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(nextData, null, 2) + "\n",
    "utf8",
  );
  const elapsedSeconds = (performance.now() - start) / 1000;
  console.log(new Date().toLocaleTimeString());
  console.log(`Elapsed time : ${elapsedSeconds}`);
  console.log(`letterboxd.json: updated (${nextData.fetchedAt})`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.includes("--enrich-tmdb")) await enrichStoredTmdb();
  else await writeLetterboxdJson();
}
