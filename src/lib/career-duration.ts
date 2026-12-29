export function formatCareerDuration(start: Date, end: Date): string | null {
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
    return null;
  }

  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12
    + end.getUTCMonth() - start.getUTCMonth();
  if (end.getUTCDate() < start.getUTCDate()) months--;
  if (months < 1) return "less than a month";

  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  return [
    years ? `${years} ${years === 1 ? "year" : "years"}` : "",
    remainingMonths ? `${remainingMonths} ${remainingMonths === 1 ? "month" : "months"}` : "",
  ].filter(Boolean).join(" ");
}
