import { deflateSync, inflateSync } from "node:zlib";
import { requireColor } from "@/lib/color";
import thumbs from "./thumbs.json";

const ROW_HEIGHT = 56;
const ROWS_WIDTH = 480;
const GAP = 8;
const GUTTER = 40;
const DOT = 4;

/** 3 × 5 dots per digit, one number per line of dots. */
const DIGITS = [
	[7, 5, 5, 5, 7],
	[2, 6, 2, 2, 7],
	[7, 1, 7, 4, 7],
	[7, 1, 3, 1, 7],
	[5, 5, 7, 1, 1],
	[7, 4, 7, 1, 7],
	[7, 4, 7, 5, 7],
	[7, 1, 2, 2, 2],
	[7, 5, 7, 5, 7],
	[7, 5, 7, 1, 7],
];

/** Own checksum: `crc32` in node:zlib is missing from the first releases of Node 20. */
function crc32(data: Uint8Array): number {
	let crc = ~0;
	for (const byte of data) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
	}
	return ~crc >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
	const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
	const result = Buffer.alloc(body.length + 8);
	result.writeUInt32BE(data.length, 0);
	body.copy(result, 4);
	result.writeUInt32BE(crc32(body), body.length + 4);
	return result;
}

type ColorType = 3 | 6; // Indexed, or red, green, blue, alpha.

/** Every line of `pixels` starts with its filter byte. */
function encodePng(width: number, height: number, type: ColorType, pixels: Uint8Array, table: Buffer[] = []): Uint8Array {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, type, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		...table,
		chunk("IDAT", deflateSync(pixels, { level: 9 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** Calls `dot` with the corner of every dot of a number, starting at its top left corner. */
function drawNumber(value: number, x: number, y: number, dot: (x: number, y: number) => void) {
	[...String(value)].forEach((digit, place) =>
		DIGITS[Number(digit)].forEach((dots, line) => {
			for (let column = 0; column < 3; column++) {
				if (dots & (4 >> column)) dot(x + (place * 4 + column) * DOT, y + line * DOT);
			}
		}),
	);
}

/**
 * A small PNG with one strip of colors per row, so people and agents can see palettes in the chat.
 * Several rows are numbered from 1, in a grey that shows on light and dark chats alike.
 */
export function palettePicture(rows: readonly (readonly string[])[]): Uint8Array {
	const numbered = rows.length > 1;
	const left = numbered ? GUTTER : 0;
	const width = left + ROWS_WIDTH;
	const height = rows.length * (ROW_HEIGHT + GAP) - GAP;

	// Indexed color: 0 is see-through, 1 is the grey of the numbers.
	const table = ["#000000", "#7a7a85"];
	const pixels = Buffer.alloc((width + 1) * height);
	const fill = (x: number, y: number, w: number, h: number, index: number) => {
		for (let line = y; line < y + h; line++) {
			const start = line * (width + 1) + 1 + x; // Each line starts with a filter byte.
			pixels.fill(index, start, start + w);
		}
	};

	rows.forEach((colors, row) => {
		const top = row * (ROW_HEIGHT + GAP);
		if (numbered) {
			drawNumber(row + 1, 0, top + (ROW_HEIGHT - 5 * DOT) / 2, (x, y) => fill(x, y, DOT, DOT, 1));
		}
		colors.forEach((color, index) => {
			let entry = table.indexOf(color, 2);
			if (entry < 0) entry = table.push(color) - 1;
			const from = Math.round((index * ROWS_WIDTH) / colors.length);
			const to = Math.round(((index + 1) * ROWS_WIDTH) / colors.length);
			fill(left + from, top, to - from, ROW_HEIGHT, entry);
		});
	});

	const palette = Buffer.from(
		table.flatMap((color) => {
			const { r, g, b } = requireColor(color);
			return [r, g, b].map((channel) => Math.round(channel * 255));
		}),
	);
	return encodePng(width, height, 3, pixels, [chunk("PLTE", palette), chunk("tRNS", Buffer.from([0]))]);
}

const TILE_WIDTH = 112;
const TILE_HEIGHT = 70;
const TILE_COLUMNS = 4;
const NUMBER_GREY = [0x7a, 0x7a, 0x85, 0xff];

let thumbPixels: Uint8Array | undefined;
/** The tiny pictures from `thumbs.json`, unpacked on first use. */
function readThumbs(): Uint8Array {
	if (thumbPixels) return thumbPixels;
	thumbPixels = new Uint8Array(inflateSync(Buffer.from(thumbs.data, "base64")));
	const line = thumbs.width * 3;
	for (let at = 0; at < thumbPixels.length; at++) if (at % line >= 3) thumbPixels[at] += thumbPixels[at - 3];
	return thumbPixels;
}

/** A PNG with gradients of the catalog side by side, numbered from 1 in reading order. */
export function gradientPicture(classNames: readonly string[]): Uint8Array {
	const small = readThumbs();
	const columns = Math.min(TILE_COLUMNS, classNames.length);
	const left = classNames.length > 1 ? GUTTER : 0;
	const width = columns * (left + TILE_WIDTH + GAP) - GAP;
	const height = Math.ceil(classNames.length / columns) * (TILE_HEIGHT + GAP) - GAP;
	const stride = width * 4 + 1;
	const pixels = Buffer.alloc(stride * height);

	classNames.forEach((className, index) => {
		const x = (index % columns) * (left + TILE_WIDTH + GAP);
		const y = Math.floor(index / columns) * (TILE_HEIGHT + GAP);
		if (left) {
			drawNumber(index + 1, x + 4, y + (TILE_HEIGHT - 5 * DOT) / 2, (dotX, dotY) => {
				for (let line = dotY; line < dotY + DOT; line++) {
					for (let column = dotX; column < dotX + DOT; column++) pixels.set(NUMBER_GREY, line * stride + 1 + column * 4);
				}
			});
		}
		const start = thumbs.classNames.indexOf(className) * thumbs.width * thumbs.height * 3;
		for (let line = 0; line < TILE_HEIGHT; line++) {
			const fromY = Math.min(Math.max(((line + 0.5) * thumbs.height) / TILE_HEIGHT - 0.5, 0), thumbs.height - 1);
			const row = Math.min(Math.floor(fromY), thumbs.height - 2);
			for (let column = 0; column < TILE_WIDTH; column++) {
				const fromX = Math.min(Math.max(((column + 0.5) * thumbs.width) / TILE_WIDTH - 0.5, 0), thumbs.width - 1);
				const cell = Math.min(Math.floor(fromX), thumbs.width - 2);
				const [right, down] = [fromX - cell, fromY - row];
				const at = start + (row * thumbs.width + cell) * 3;
				const to = (y + line) * stride + 1 + (x + left + column) * 4;
				for (let channel = 0; channel < 3; channel++) {
					const above = small[at + channel] * (1 - right) + small[at + channel + 3] * right;
					const next = at + channel + thumbs.width * 3;
					const below = small[next] * (1 - right) + small[next + 3] * right;
					pixels[to + channel] = Math.round(above * (1 - down) + below * down);
				}
				pixels[to + 3] = 255;
			}
		}
	});

	// Filter 2: every line holds the difference to the line above, which makes smooth pictures much smaller.
	for (let line = height - 1; line >= 0; line--) {
		pixels[line * stride] = 2;
		if (line === 0) break;
		for (let at = 1; at < stride; at++) pixels[line * stride + at] -= pixels[(line - 1) * stride + at];
	}
	return encodePng(width, height, 6, pixels);
}
