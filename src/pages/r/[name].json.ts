import type { APIRoute, GetStaticPaths } from "astro";
import { buildRegistryItems } from "@/lib/registry";

/** Every ready palette and every gradient for shadcn/ui: `npx shadcn@latest add https://color.xima.work/r/glow-siri-halo.json` */
export const getStaticPaths = (() =>
	buildRegistryItems().map((item) => ({ params: { name: item.name }, props: { item } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => Response.json(props.item);
