import type { DiaryFilm, LetterboxdData } from "#lib/server/letterboxd.js";
import letterboxd from "../../data/letterboxd.json";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async () => {
  const data = letterboxd as LetterboxdData;
  const filmsByMonth: Record<string, DiaryFilm[]> = {};

  for (const film of data.films) {
    const month = /^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(film.watchedDate)
      ? film.watchedDate.slice(0, 7)
      : "";
    if (!month) continue;
    (filmsByMonth[month] ??= []).push(film);
  }

  return {
    letterboxd: data,
    uniqueMonths: Object.keys(filmsByMonth).sort().reverse(),
    filmsByMonth,
  };
};
