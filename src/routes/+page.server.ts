import { getCareerCollection } from "#lib/server/career.js";
import { dataReading } from "#lib/server/hardcover.js";
import type { PostWithMinutes } from "#lib/types.ts";
import type { PageServerLoad } from "./$types";
import { load as loadBlog } from "./blog/+page.server";

import films from "../data/letterboxd.json";
import artists from "../data/spotify-artists.json";

// Inside load:
const currentlyWorking = getCareerCollection().filter((role) => !role.endDate);

export const load: PageServerLoad = async (event) => {
  const result = await loadBlog(event as any);
  const { posts } = result as { posts: PostWithMinutes[] };
  return {
    posts: posts.slice(0, 3).map(({ body, ...rest }) => rest),
    reading: await dataReading(),
    recentArtists: artists.topArtists.slice(0, 5),
    recentFilms: films.films.slice(0, 3),
    roles: currentlyWorking,
  };
};
