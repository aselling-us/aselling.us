import { createTwoFilesPatch } from "diff";

// The textarea normalizes line endings, and saving trims blank lines at the
// body edges. Compare what will actually be saved without changing the input.
function normalizeForReview(body: string): string {
  return body.replace(/\r\n?/g, "\n").replace(/^\n+|\n+$/g, "");
}

export function createBodyReviewPatch(
  oldFilename: string,
  newFilename: string,
  before: string,
  after: string,
): string | null {
  const oldBody = normalizeForReview(before);
  const newBody = normalizeForReview(after);
  if (oldBody === newBody) return null;

  return createTwoFilesPatch(oldFilename, newFilename, oldBody, newBody, undefined, undefined, {
    context: 0,
  });
}
