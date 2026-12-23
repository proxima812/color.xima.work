export interface Background {
	backgroundImage: string;
	backgroundColor?: string;
}

/** Any CSS background as an image a canvas can draw. The browser renders it, so it looks like the preview. */
export async function renderBackground(
	{ backgroundImage, backgroundColor = "transparent" }: Background,
	width: number,
	height: number,
): Promise<HTMLImageElement> {
	const box = document.createElement("div");
	Object.assign(box.style, { width: `${width}px`, height: `${height}px`, backgroundImage, backgroundColor });
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`;
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	await image.decode();
	return image;
}

export async function toPng(image: HTMLImageElement, width: number, height: number): Promise<Blob> {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
	const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
	if (!png) throw new Error("The canvas gave no image");
	return png;
}

export function saveFile(blob: Blob, name: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	// Some browsers read the file only after the click handler ends.
	window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
