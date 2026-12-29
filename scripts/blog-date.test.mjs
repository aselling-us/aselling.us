import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("blog date formatting", () => {
  for (const timezone of ["America/Los_Angeles", "UTC", "Pacific/Kiritimati"]) {
    it(`preserves date-only values in ${timezone}`, () => {
      const script = `
        import { formatBlogDate, formatDateForInput } from './src/lib/date-helper.ts';
        const date = new Date('2026-12-30');
        console.log(JSON.stringify([
          formatDateForInput(date), formatBlogDate(date),
          formatBlogDate('2026-01-01'), formatBlogDate('not-a-date')
        ]));
      `;
      const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
        encoding: "utf8",
        env: { ...process.env, TZ: timezone },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual([
        "2026-12-30", "Dec 30, 2026", "Jan 1, 2026", "",
      ]);
    });
  }
});
