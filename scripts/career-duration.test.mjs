import { describe, expect, it } from "vitest";
import { formatCareerDuration } from "../src/lib/career-duration.ts";

const date = (value) => new Date(`${value}T00:00:00Z`);

describe("career duration", () => {
  it("formats years and completed months from career dates", () => {
    expect(formatCareerDuration(date("2021-05-01"), date("2024-09-01"))).toBe("3 years 4 months");
    expect(formatCareerDuration(date("2025-06-01"), date("2026-06-01"))).toBe("1 year");
    expect(formatCareerDuration(date("2025-06-01"), date("2025-07-01"))).toBe("1 month");
    expect(formatCareerDuration(date("2025-06-15"), date("2025-07-14"))).toBe("less than a month");
  });

  it("omits invalid or future date ranges", () => {
    expect(formatCareerDuration(date("2026-01-01"), date("2025-01-01"))).toBeNull();
    expect(formatCareerDuration(new Date("invalid"), date("2025-01-01"))).toBeNull();
  });
});
