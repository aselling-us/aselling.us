export const prerender = true;
import { version } from "#lib/server/fetchVersion.js";

export const load = () => ({ version });
