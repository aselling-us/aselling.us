import { describe, expect, it } from "vitest";
import { groupMapPlaces, ringOffset } from "../src/lib/place-map-layout.ts";

describe("place map marker layout", () => {
  it("groups shared coordinates and matching venues, but not nearby destinations", () => {
    const groups = groupMapPlaces([
      { slug: "b", mapCoords: [35, -120], location: "Fremont Theatre" },
      { slug: "a", mapCoords: [35, -120], location: "Fremont Theater" },
      { slug: "c", mapCoords: [35.0001, -120], location: "  fremont   theatre " },
      { slug: "other", mapCoords: [35.0001, -120.0001], location: "Other venue" },
      { slug: "missing" },
    ]);
    expect(groups.map((group) => group.map((place) => place.slug))).toEqual([
      ["a", "b", "c"],
      ["other"],
    ]);
  });

  it("places a single marker at its destination and spaces groups evenly", () => {
    expect(ringOffset(0, 1)).toEqual([0, 0]);
    for (const count of [2, 3, 4, 12]) {
      const offsets = Array.from({ length: count }, (_, i) => ringOffset(i, count));
      const radii = offsets.map(([x, y]) => Math.hypot(x, y));
      expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(1e-9);
      for (let i = 0; i < count; i++) {
        const [x, y] = offsets[i];
        const [nextX, nextY] = offsets[(i + 1) % count];
        expect(Math.hypot(x - nextX, y - nextY)).toBeGreaterThanOrEqual(15.99);
      }
    }
  });
});
