import { describe, expect, it } from "vitest";
import { createBodyReviewPatch } from "../src/lib/post-body-diff.ts";

const review = (before, after) => createBodyReviewPatch("old.md", "new.md", before, after);

describe("post body review", () => {
  it("ignores line-ending and outer blank-line differences when repasting", () => {
    expect(review("\r\nFirst paragraph.\r\n\r\nSecond paragraph.\r\n", "First paragraph.\n\nSecond paragraph.")).toBeNull();
  });

  it("shows changed lines without surrounding unchanged text", () => {
    const patch = review("First.\r\n\r\nOld paragraph.\r\n\r\nLast.", "First.\n\nNew paragraph.\n\nLast.");
    expect(patch).toContain("-Old paragraph.");
    expect(patch).toContain("+New paragraph.");
    expect(patch).not.toContain("First.");
    expect(patch).not.toContain("Last.");
  });

  it("retains meaningful whitespace and Markdown changes", () => {
    expect(review("A  \nB", "A\nB")).not.toBeNull();
    expect(review("A word", "A **word**")).not.toBeNull();
  });
});
