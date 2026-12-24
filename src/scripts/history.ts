/** Undo and redo for a generator, with its two buttons and Cmd/Ctrl+Z. */
const LIMIT = 100;

interface HistoryOptions<T> {
	root: HTMLElement;
	/** The current state. It is compared and stored as JSON. */
	read: () => T;
	/** Puts a stored state back and renders it. */
	apply: (state: T) => void;
}

/** Call the returned function after every render. Changes that follow each other, like a drag, make one step. */
export function linkHistory<T>({ root, read, apply }: HistoryOptions<T>): () => void {
	const undoButton = root.querySelector<HTMLButtonElement>("[data-undo]")!;
	const redoButton = root.querySelector<HTMLButtonElement>("[data-redo]")!;
	const past: string[] = [];
	let future: string[] = [];
	let settled = JSON.stringify(read());
	let timer: number | undefined;

	function settle() {
		window.clearTimeout(timer);
		const current = JSON.stringify(read());
		if (current === settled) return;
		past.push(settled);
		if (past.length > LIMIT) past.shift();
		future = [];
		settled = current;
	}

	function changed() {
		const pending = JSON.stringify(read()) !== settled;
		undoButton.disabled = past.length === 0 && !pending;
		redoButton.disabled = future.length === 0 || pending;
		window.clearTimeout(timer);
		if (pending) timer = window.setTimeout(settle, 400);
	}

	function move(from: string[], to: string[]) {
		const next = from.pop();
		if (next === undefined) return;
		to.push(settled);
		settled = next;
		apply(JSON.parse(next) as T);
	}

	function undo() {
		settle();
		move(past, future);
	}

	function redo() {
		settle();
		move(future, past);
	}

	// Whatever a press starts is a new step, however soon it follows the last one.
	root.addEventListener("pointerdown", settle, true);
	root.addEventListener("click", settle, true);
	undoButton.addEventListener("click", undo);
	redoButton.addEventListener("click", redo);
	document.addEventListener(
		"keydown",
		(event) => {
			const target = event.target instanceof Element ? event.target : null;
			// Text fields keep their own undo, and a dialog is not part of the generator.
			if (target?.closest("textarea, [role=dialog], input:not([type=range], [type=color], [type=checkbox])")) return;
			if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") {
				if (!event.repeat) settle();
				return;
			}
			event.preventDefault();
			if (event.shiftKey) redo();
			else undo();
		},
		true,
	);

	return changed;
}
