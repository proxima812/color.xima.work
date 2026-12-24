import type { APIRoute } from "astro";
import { SITE_URL } from "@/config";
import { buildRegistryIndex } from "@/lib/registry";

/** The list of everything in `/r/`, for the namespace `@xima`: https://ui.shadcn.com/docs/registry/registry-json */
export const GET: APIRoute = () => Response.json(buildRegistryIndex(SITE_URL));
