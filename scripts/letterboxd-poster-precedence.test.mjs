import { describe, expect, it } from "vitest";
import { mergeDiary, preferSavedPosters, selectCachedFavorites } from "../src/lib/server/letterboxd.ts";

const film = (overrides = {}) => ({
  title: "Example", year: 2020, link: "https://letterboxd.com/film/example/",
  poster: "local-poster", liked: false, rewatch: false,
  watchedDate: "2026-01-01", id: 7, directors: ["Director"], ...overrides,
});
const favorite = (overrides = {}) => ({
  fullName: "Example", title: "Example", year: 2020,
  link: "https://letterboxd.com/film/example/", slug: "example",
  posterUrl: "local-favorite", id: 7, directors: ["Director"], ...overrides,
});
const snapshot = (films, favorites = []) => ({ fetchedAt: "", username: "aselling", films, favorites });

describe("favorite snapshot selection", () => {
  const saved = [favorite({ title: "Smile 2" })];
  const cached = [favorite({ title: "The Lost Boys" })];

  it("uses checked-in favorites when migrating an older snapshot without a baseline", () => {
    expect(selectCachedFavorites(saved, cached, null)).toEqual(saved);
  });

  it("uses checked-in favorites after an intentional change", () => {
    expect(selectCachedFavorites(saved, cached, [favorite({ title: "Older" })])).toEqual(saved);
  });

  it("retains fetched favorites when checked-in favorites are unchanged", () => {
    expect(selectCachedFavorites(saved, cached, structuredClone(saved))).toEqual(cached);
  });

  it("uses the available list if the other list is empty", () => {
    expect(selectCachedFavorites(saved, [], saved)).toEqual(saved);
    expect(selectCachedFavorites([], cached, null)).toEqual(cached);
  });
});

describe("deployment poster precedence", () => {
  it("uses saved posters but keeps fetched entries and updated metadata", () => {
    const saved = snapshot([film()], [favorite()]);
    const cached = [film({ poster: "cached-poster", liked: true })];
    const newEntry = film({ title: "New", link: "https://letterboxd.com/film/new/", watchedDate: "2026-02-01", poster: "new-poster" });
    const merged = mergeDiary(mergeDiary(cached, saved.films), [newEntry]);
    const fetched = merged.map((item) => item.title === "Example" ? { ...item, poster: "scraped-poster" } : item);
    const result = preferSavedPosters(fetched, [favorite({ posterUrl: "scraped-favorite" })], saved);
    expect(result.films.find((item) => item.title === "Example").poster).toBe("local-poster");
    expect(result.films.find((item) => item.title === "New").poster).toBe("new-poster");
    expect(result.films).toHaveLength(2);
    expect(result.favorites[0].posterUrl).toBe("local-favorite");
    expect(fetched.find((item) => item.title === "Example").poster).toBe("scraped-poster");
  });

  it("matches changed diary URLs by unique title, year, and watched date", () => {
    const saved = snapshot([film({ link: "https://boxd.it/abc" })]);
    const actual = film({ link: "https://letterboxd.com/aselling/film/example/", poster: "other", liked: true });
    const [result] = preferSavedPosters([actual], [], saved).films;
    expect(result.poster).toBe("local-poster");
    expect(result.link).toBe(actual.link);
    expect(result.liked).toBe(true);
  });

  it("does not guess between ambiguous same-day rewatches", () => {
    const saved = snapshot([
      film({ link: "https://boxd.it/one", poster: "poster-one" }),
      film({ link: "https://boxd.it/two", poster: "poster-two" }),
    ]);
    const incoming = [film({ link: "https://letterboxd.com/entry/new", poster: "fetched" })];
    expect(preferSavedPosters(incoming, [], saved).films[0].poster).toBe("fetched");
  });

  it("fills missing saved posters from fetched data", () => {
    const saved = snapshot([film({ poster: "" })], [favorite({ posterUrl: "" })]);
    const result = preferSavedPosters([film({ poster: "fetched" })], [favorite({ posterUrl: "fetched-favorite" })], saved);
    expect(result.films[0].poster).toBe("fetched");
    expect(result.favorites[0].posterUrl).toBe("fetched-favorite");
  });

  it("uses updated favorite posters after a successful scrape while preserving diary posters", () => {
    const saved = snapshot([film()], [favorite()]);
    const result = preferSavedPosters(
      [film({ poster: "fresh-diary" })],
      [favorite({ posterUrl: "fresh-favorite" })],
      saved,
      { preferFreshFavorites: true },
    );
    expect(result.films[0].poster).toBe("local-poster");
    expect(result.favorites[0].posterUrl).toBe("fresh-favorite");
  });

  it("keeps the saved favorite poster if the fresh favorite has no artwork", () => {
    const result = preferSavedPosters(
      [], [favorite({ posterUrl: "" })], snapshot([], [favorite()]),
      { preferFreshFavorites: true },
    );
    expect(result.favorites[0].posterUrl).toBe("local-favorite");
  });

  it("keeps the saved favorite poster when the scrape fails", () => {
    const result = preferSavedPosters(
      [], [favorite({ posterUrl: "cached-favorite" })], snapshot([], [favorite()]),
      { preferFreshFavorites: false },
    );
    expect(result.favorites[0].posterUrl).toBe("local-favorite");
  });
});
