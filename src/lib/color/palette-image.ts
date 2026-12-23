import { bestTextColor } from "./contrast";
import { nearestColorName, rgbToHex, requireColor } from "./convert";

export const PALETTE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** A palette as a standalone SVG: one column per color with its hex and name, sized for link previews. */
export function paletteSvg(colors: readonly string[]): string {
	const { width, height } = PALETTE_IMAGE_SIZE;
	const column = width / colors.length;
	// Ten columns of 120px still fit "#7c3aed".
	const fontSize = Math.min(32, Math.round(column / 5.5));
	const nameSize = Math.round(fontSize * 0.62);
	const columns = colors.map((color, index) => {
		const hex = rgbToHex(requireColor(color));
		const name = nearestColorName(hex);
		// "mediumspringgreen" would run into its neighbors in a narrow column.
		const fittedNameSize = Math.min(nameSize, Math.floor((column * 0.9) / (name.length * 0.56)));
		const middle = Math.round(column * (index + 0.5) * 100) / 100;
		const text = (y: number, size: number, weight: number, value: string) =>
			`<text x="${middle}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${bestTextColor(hex)}">${value}</text>`;
		// Half a pixel of overlap hides the seams that antialiasing leaves between columns.
		return [
			`  <rect x="${Math.round(column * index * 100) / 100}" width="${Math.ceil(column) + 0.5}" height="${height}" fill="${hex}"/>`,
			`  ${text(height - 80, fontSize, 600, hex)}`,
			`  ${text(height - 80 + Math.round(nameSize * 1.6), fittedNameSize, 400, name)}`,
		].join("\n");
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" text-anchor="middle">\n${columns.join("\n")}\n</svg>\n`;
}
