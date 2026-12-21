import { describe, expect, it } from "vitest";
import { parsePlaceDate, sortPlacesByDate } from "../src/lib/place-date.ts";

describe("place date order", () => {
  it("parses calendar dates and rejects invalid ones", () => {
    expect(parsePlaceDate("2027-06-15")).toBe(Date.UTC(2027, 5, 15));
    expect(parsePlaceDate("2027-02-30")).toBeNull();
    expect(parsePlaceDate("22 Sept 2022")).toBe(Date.UTC(2022, 8, 22));
  });

  it("orders newest first, keeps undated entries last, and does not mutate the input", () => {
    const places = [
      { name: "Past", date: "2023-07-01" },
      { name: "Missing", date: "" },
      { name: "Near", date: "2027-01-20" },
      { name: "Far", date: "2028-06-15" },
      { name: "Invalid", date: "2027-02-30" },
      { name: "Earlier same year", date: "2027-01-01" },
    ];
    expect(sortPlacesByDate(places).map((place) => place.name)).toEqual([
      "Far",
      "Near",
      "Earlier same year",
      "Past",
      "Invalid",
      "Missing",
    ]);
    expect(places[0].name).toBe("Past");
  });
});
