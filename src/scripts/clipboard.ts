/** Copies text, with a fallback for browsers or contexts without the async clipboard API. */
export async function copyText(value: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(value);
		return true;
	} catch {
		const textarea = document.createElement("textarea");
		textarea.value = value;
		textarea.style.position = "fixed";
		textarea.style.left = "-9999px";
		document.body.appendChild(textarea);
		textarea.select();
		const copied = document.execCommand("copy");
		textarea.remove();
		return copied;
	}
}

const timers = new WeakMap<HTMLElement, { text: string; message: string; timer: number }>();

/** Shows `message` in place of a label for a moment, then restores the original text. */
export function flashLabel(label: HTMLElement, message = "Copied"): void {
	const running = timers.get(label);
	if (running) window.clearTimeout(running.timer);
	const text = running && label.textContent === running.message ? running.text : (label.textContent ?? "");
	label.textContent = message;
	const timer = window.setTimeout(() => {
		// The page may have put a newer text here meanwhile, which must stay.
		if (label.textContent === message) label.textContent = text;
		timers.delete(label);
	}, 1400);
	timers.set(label, { text, message, timer });
}
