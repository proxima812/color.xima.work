import { toHex } from "@/lib/color";

/**
 * Lets people type or paste a color next to a native picker. A finished color goes to the picker as if it
 * was picked there; leaving the field with anything else brings the last color back.
 * Returns a function that shows the picker's color again after a script changed it.
 */
export function linkColorText(text: HTMLInputElement, picker: HTMLInputElement): () => void {
	const show = () => {
		text.value = picker.value;
		text.setAttribute("aria-invalid", "false");
	};
	const sync = () => {
		// Never rewrite what a person is typing.
		if (document.activeElement !== text) show();
	};
	text.addEventListener("input", () => {
		const hex = toHex(text.value);
		text.setAttribute("aria-invalid", String(!hex));
		if (!hex || hex === picker.value) return;
		picker.value = hex;
		picker.dispatchEvent(new Event("input", { bubbles: true }));
	});
	text.addEventListener("change", show);
	text.addEventListener("blur", show);
	picker.addEventListener("input", sync);
	show();
	return sync;
}
