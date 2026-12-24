/** Shorter words are one letter away from too many others: "mist" and "mint", "care" and "cafe". */
const SHORTEST_TYPED = 5;
const SHORTEST_MEANT = 6;

/** Real words that are one slip away from a word of the search. They mean themselves. */
const REAL_WORDS = new Set(
	"bunch canon cantering charter clamping cleansing cloths coarse cooing cording cramping crooking currant curse curses cosmics dissert earthly easer eater expansive extensive fatness fiance galley garbage gentile heath hoisting lather layer layers leaning lunge medial mediation medication message mourning neural outdoer palates pants pasty planets plates presents relator screaming shaders shopping sorbent sparing splices sprig steaming streaking topic topical vantage violent vocation wadding watchers widow".split(
		" ",
	),
);

const isVowel = (letter: string) => "aeiouy".includes(letter);

/**
 * One letter missing or extra, two neighbors swapped, or one wrong letter. Another letter mostly makes another
 * word ("burner" and "burger"), so it takes a mixed-up vowel in a longer word, or a really long word.
 */
function isOneSlip(typed: string, meant: string): boolean {
	let start = 0;
	while (start < typed.length && typed[start] === meant[start]) start += 1;
	const same = (skipTyped: number, skipMeant: number) => typed.slice(start + skipTyped) === meant.slice(start + skipMeant);
	if (same(0, 1) || same(1, 0)) return true;
	if (typed[start] === meant[start + 1] && typed[start + 1] === meant[start] && same(2, 2)) return true;
	return same(1, 1) && (meant.length >= 9 || (meant.length >= 7 && isVowel(typed[start]) && isVowel(meant[start])));
}

/**
 * The known word somebody meant by a misspelled one, or null. Ask only when the word itself finds nothing.
 * The first letter has to be right, and a different ending is a different word: "checked" is not "checker".
 */
export function meantWord(typed: string, known: Iterable<string>): string | null {
	if (typed.length < SHORTEST_TYPED || REAL_WORDS.has(typed)) return null;
	for (const word of known) {
		if (word.length < SHORTEST_MEANT || word[0] !== typed[0]) continue;
		const ending = Math.min(typed.length, word.length, Math.max(typed.length, word.length) - 1);
		if (typed.slice(0, ending) !== word.slice(0, ending) && isOneSlip(typed, word)) return word;
	}
	return null;
}
