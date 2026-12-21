import { dev } from "$app/env";
import { lookupPlace } from "#lib/server/place-search.js";
import { getPlaces } from "#lib/server/places.js";
import type { Actions, PageServerLoad } from "./$types";

import {
  createPlace,
  deletePlace,
  updatePlace,
} from "#lib/server/place-actions.ts";

export const prerender = !dev;

export const load: PageServerLoad = () => ({ places: getPlaces() });

export const actions = dev
  ? ({ createPlace, updatePlace, deletePlace, lookupPlace } satisfies Actions)
  : undefined;
