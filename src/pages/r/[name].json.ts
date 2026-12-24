import type { APIRoute, GetStaticPaths } from "astro";
import { paletteTitle, readyPalettes, type ReadyPalette } from "@/data/palettes";
import { createTheme, pickBrand, shadcnItem } from "@/lib/color";

/** Every ready palette as a shadcn/ui theme: `npx shadcn@latest add https://color.xima.work/r/bakery-morning.json` */
export const getStaticPaths = (() =>
	readyPalettes.map((palette) => ({ params: { name: palette.name }, props: { palette } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
	const { name, colors } = props.palette as ReadyPalette;
	return Response.json(shadcnItem(createTheme(pickBrand(colors), "tinted", colors), { name, title: paletteTitle(name) }));
};
