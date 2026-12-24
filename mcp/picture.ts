import { deflateSync } from "node:zlib";
import { requireColor } from "@/lib/color";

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
			[...String(row + 1)].forEach((digit, place) =>
				DIGITS[Number(digit)].forEach((dots, line) => {
					for (let column = 0; column < 3; column++) {
						if (dots & (4 >> column)) {
							fill((place * 4 + column) * DOT, top + (ROW_HEIGHT - 5 * DOT) / 2 + line * DOT, DOT, DOT, 1);
						}
					}
				}),
			);
		}
		colors.forEach((color, index) => {
			let entry = table.indexOf(color, 2);
			if (entry < 0) entry = table.push(color) - 1;
			const from = Math.round((index * ROWS_WIDTH) / colors.length);
			const to = Math.round(((index + 1) * ROWS_WIDTH) / colors.length);
			fill(left + from, top, to - from, ROW_HEIGHT, entry);
		});
	});

	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 3, 0, 0, 0], 8); // 8 bits per pixel, indexed.
	const palette = Buffer.from(
		table.flatMap((color) => {
			const { r, g, b } = requireColor(color);
			return [r, g, b].map((channel) => Math.round(channel * 255));
		}),
	);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("PLTE", palette),
		chunk("tRNS", Buffer.from([0])),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
