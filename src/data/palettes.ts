import { gradientColorDistance } from "./gradient-colors";
import { COLOR_AND_MOOD_WORDS, rankGradients } from "./search";
import { meantWord } from "./typos";

/**
 * Curated palettes. Each has five colors from a text color to a page background, with the accents in
 * between, so it works as a site palette as it is. `tests/unit/palettes.test.ts` checks that.
 */
export const paletteMoods = ["warm", "cool", "earthy", "pastel", "vivid", "dark", "muted"] as const;
export type PaletteMood = (typeof paletteMoods)[number];

export interface ReadyPalette {
	name: string;
	/** Same field as a gradient's tag, so both use one search. */
	tag: PaletteMood;
	/** What it suits. Search looks here too. */
	picks: readonly string[];
	colors: readonly string[];
}

const palette = (tag: PaletteMood, name: string, colors: string, uses: string): ReadyPalette => ({
	name,
	tag,
	picks: uses.split(", "),
	colors: colors.split(" ").map((hex) => `#${hex}`),
});

/** Moods alternate, so the page starts with a bit of everything. */
export const readyPalettes: readonly ReadyPalette[] = [
	palette("vivid", "arcade", "14082b 6d1df2 ff2e93 ffb800 f9f5ff", "game, streaming"),
	palette("earthy", "olive-grove", "232a16 5b6b2f a3a847 ddd8a4 faf8ea", "organic, shop, food"),
	palette("cool", "nordic-fjord", "12263a 2b5d7c 5fa3b8 b8dbe0 f3f9fa", "SaaS, travel"),
	palette("pastel", "macaron", "4b3b57 f2a7bb b8a1e3 a5dccb fff7f9", "sweets, bakery, birthday"),
	palette("dark", "midnight-studio", "0a0a12 1a1b2e 5a55f4 a7a4ff eceaff", "app, portfolio, SaaS"),
	palette("warm", "bakery-morning", "3b2314 a4501f e8a24c f6d9a8 fff8ec", "bakery, cafe, food"),
	palette("muted", "paper-and-ink", "1a1a1a 55524c a39e93 ddd8cc faf8f3", "blog, books, writing"),
	palette("vivid", "citrus-pop", "23210d f25c05 f2b705 4c9f38 fffbea", "delivery, juice, food"),
	palette("earthy", "terracotta-pot", "33201a a24a30 d08c60 7d8f69 f6eee3", "interior, plants"),
	palette("cool", "deep-current", "06202f 0b5563 14a098 7fd8be effbf6", "health, water"),
	palette("pastel", "cotton-candy", "3d2c55 ff9ecf a9b8ff c9f0ff fffafd", "kids, toys"),
	palette("dark", "terminal", "07100b 10241a 22c55e 86efac e7f9ee", "developer, hosting, security"),
	palette("warm", "tomato-basil", "2b1a17 d13b2a 3f7d4e f2c14e fdf6e9", "restaurant, pizza, recipes"),
	palette("muted", "quiet-linen", "2f2c28 7c7267 b8ab9a e2d9cc faf7f2", "fashion, linen"),
	palette("vivid", "festival", "1d0f3a e4007c ff7a00 00b8a9 fff8f0", "event, festival, music"),
	palette("earthy", "forest-floor", "182319 3a5a40 8a9a5b c9b38c f5f0e4", "outdoor, hiking, eco"),
	palette("cool", "blueprint", "0b1b3b 1f4fd8 5b8def bcd2fb f5f8ff", "finance, bank, SaaS"),
	palette("pastel", "spring-rain", "2e4450 9fd3c7 b5c9f0 f5d5e0 fbfdfe", "event, florist"),
	palette("dark", "velvet-lounge", "140a14 3a1230 a3265f e7a0b8 fbeef3", "bar, club, cocktails"),
	palette("warm", "desert-road", "3a1f1a b5482f e58b4a f0c38e fbf1e3", "travel, photography"),
	palette("muted", "fog", "22262b 5c6670 9aa4ad d5dade f7f8f9", "architecture, documentation"),
	palette("vivid", "primary-school", "1b1f3b 1d5bd6 e63946 ffc233 fbfaf5", "education, school"),
	palette("earthy", "clay-and-sage", "2f2a26 b26e4b 87986a cbd1b6 f7f4ed", "ceramics, craft"),
	palette("cool", "glacier", "1b2a41 324a73 6c8ebf c5d8ee f7fafd", "corporate, insurance"),
	palette("pastel", "lemon-sorbet", "4a4326 f7d969 fbe9a5 c7e3c3 fffdf2", "stationery, summer"),
	palette("dark", "obsidian-gold", "0d0c0a 26231d b98b2f e6c77a faf4e4", "luxury, jewelry, watches"),
	palette("warm", "peach-jam", "4a1e2c c8425b f58a6c ffc9a3 fff3ea", "beauty, skincare"),
	palette("muted", "dusty-rose", "33272a 8f6068 c49a9c e6d0cd faf5f3", "wedding, florist"),
	palette("vivid", "neon-mango", "1a1423 ff3d68 ff9f1c 2ec4b6 fdfffc", "music, club"),
	palette("earthy", "coffee-break", "241813 5b3a29 9c6b48 d3b08c f7efe5", "coffee, cafe"),
	palette("cool", "peacock", "0d1b2a 006d77 00a6a6 f4a259 f7f7f2", "hotel, travel"),
	palette("pastel", "lilac-letter", "3a2f4d b9a3dc dccbf2 f6d9e8 fdfbff", "wedding, invitation"),
	palette("dark", "deep-space", "070b1a 141d3c 3e5bd9 8fb3ff e9f0ff", "science, AI, app"),
	palette("warm", "campfire", "1f1410 8c2f14 e4572e f6a53c ffe9c7", "outdoor, camping"),
	palette("muted", "slate-and-sand", "1f2933 52606d c2a878 e8dcc4 faf8f4", "law, consulting"),
	palette("vivid", "electric-lime", "10140a 3d5a00 a6e22e 7b5cff f8fde8", "startup, crypto, sport"),
	palette("earthy", "moss-and-stone", "20261f 4b5d43 8c9a84 c7c9bd f4f4ef", "wellness, yoga"),
	palette("cool", "violet-hour", "1c1433 4c2fa0 8b6cf0 cbbcfb f8f6ff", "app, AI, startup"),
	palette("pastel", "baby-steps", "3b4a5a a7c7e7 f7c8c2 fbe7b2 fefcf8", "baby, kids"),
	palette("dark", "carbon-coral", "111214 2a2d32 ff6b5a ffb4a6 f4f1ef", "fitness, gym, sport"),
	palette("warm", "saffron-silk", "2e1a2b 8e2f4f e07a1f f4b942 fff5dd", "fashion, spices"),
	palette("muted", "old-postcard", "2c2a29 6d7f80 c9a66b d98f75 f5ecdc", "museum, vintage, travel"),
	palette("vivid", "tropic", "05293a 007f8c ff5a5f ffcf56 f4fffd", "travel, beach, summer"),
	palette("earthy", "wheat-field", "3a2e14 8a6a1f cfa43a ecd592 fdf8e7", "farm, bakery, beer"),
	palette("cool", "mint-clinic", "10312b 1c7c64 4fc3a1 bfeadb f5fdf9", "clinic, dentist, health"),
	palette("pastel", "rose-milk", "4d2b35 e8a0ae f3c7cd f1e3d8 fffaf8", "beauty, cosmetics"),
	palette("dark", "night-garden", "0a1512 14332b 2f8f6b d98cb3 f3eff2", "perfume, florist"),
	palette("warm", "apricot-studio", "2d2a32 d9623b f7a072 ffd6ba fff9f3", "portfolio, agency"),
	palette("muted", "nordic-cabin", "262522 5f6b62 a89f91 d8cfc0 f8f5ef", "real estate, hotel"),
	palette("vivid", "comic-book", "111322 e6262d 1f7ae0 ffd21f ffffff", "kids, comics"),
	palette("earthy", "canyon", "2c1810 7a3b1d c46a2d 4f7c82 f3e6d6", "travel, leather"),
	palette("cool", "rainy-window", "1e2a32 466272 8fa9b5 cfdce2 f6f8f9", "blog, podcast"),
	palette("pastel", "sea-glass", "24444a 8ccfc4 bde5dc f0e5cf fbfefd", "spa, wellness"),
	palette("dark", "noir-rouge", "0b0b0c 2b2b2f c1121f e9a5a0 f5f1ee", "cinema, theater, wine"),
	palette("warm", "chili-chocolate", "2a1210 5c241c c3342b e88d67 f7e4d4", "chocolate, food, restaurant"),
	palette("muted", "pressed-flowers", "2e2a33 77678a b08ea2 d9c9bd f8f4f1", "stationery, craft"),
	palette("vivid", "neon-city", "120428 ff2a7f 7a2bf0 12d6e8 f7f4ff", "cyberpunk, game, esports"),
	palette("earthy", "matcha-latte", "242e1a 6b8a3a a8bf76 dfe6c0 f9f8ee", "matcha, tea, cafe"),
	palette("cool", "mediterranean-shore", "0b2545 1763b8 58aee0 f0dfbf fdfcf8", "Mediterranean, hotel, seafood"),
	palette("pastel", "sakura", "4a2c3a f3aec2 f9d6df c8dbbe fffafa", "Japanese, spring, sushi"),
	palette("dark", "pumpkin-night", "130c16 2f1c40 f07019 f8b46c f9f1e6", "Halloween, party"),
	palette("warm", "burgundy-cellar", "2a0f16 7a1c3a bd4a4a e6b98a fbf4ea", "burgundy, winery, restaurant"),
	palette("muted", "mustard-cardigan", "2b2923 8b6f2a c9a13b a7b0a0 f7f2e4", "mustard, retro, vinyl"),
	palette("vivid", "christmas-eve", "1a1c18 b71f2e 1d6b46 dca33c fcf7ec", "Christmas, gifts"),
];

/** What people call their business or wish for, by the uses and moods above. */
const RELATED_WORDS: Record<string, readonly string[]> = {
	"barber barbershop tattoo": ["luxury", "leather", "vintage"],
	"salon hairdresser hair nails makeup manicure": ["beauty", "cosmetics"],
	"lawyer attorney legal notary firm": ["law"],
	"accountant accounting tax investment fintech broker": ["finance", "insurance"],
	"doctor medical medicine hospital pharmacy dental veterinary": ["health", "clinic"],
	"therapist therapy psychologist meditation massage pilates": ["wellness", "spa"],
	"pet pets dog cat": ["kids", "plants"],
	"photographer photo designer design artist freelancer freelance illustrator": ["portfolio", "photography"],
	"art gallery history antiques": ["museum", "vintage"],
	"studio marketing": ["agency", "portfolio"],
	"crossfit boxing running football cycling training trainer": ["fitness", "sport"],
	"clothes clothing boutique shoes jeans": ["fashion"],
	"store ecommerce marketplace": ["shop", "fashion"],
	"cake cakes dessert desserts candy cookies pastry": ["sweets", "bakery"],
	"burger grill bbq kitchen catering chef cooking sushi pasta italian": ["restaurant", "recipes"],
	"tea brunch breakfast": ["cafe"],
	"pub brewery": ["bar", "beer"],
	"winery": ["wine"],
	"garden gardening flowers flower nursery": ["plants", "florist"],
	"furniture decor home carpenter wood": ["interior", "craft"],
	"construction builder building engineering industrial factory renovation": ["architecture", "corporate"],
	"realtor apartment property housing": ["real estate"],
	"tech software api programming coding code devtools": ["developer", "SaaS"],
	"dashboard crm analytics": ["SaaS", "finance"],
	"robot robotics space astronomy": ["AI", "science"],
	"charity nonprofit environment climate": ["eco"],
	"course courses tutor teacher university kindergarten learning": ["education", "school"],
	"news magazine newspaper writer author journal": ["blog", "writing"],
	"airline airbnb tourism tour vacation": ["travel"],
	"car cars auto automotive garage motorcycle bike": ["sport", "leather"],
	"cleaning laundry pool": ["water"],
	"film movie video": ["cinema"],
	"dj radio concert": ["music"],
	"minimal minimalist minimalistic monochrome calm quiet neutral": ["muted"],
	"cozy autumn fall": ["warm"],
	"fresh winter": ["cool"],
	"bold bright fun playful colorful": ["vivid"],
	"natural rustic": ["earthy"],
	"cute gentle tender soft": ["pastel"],
	"elegant premium expensive": ["luxury"],
	"retro": ["vintage"],
	"synthwave vaporwave 80s neon": ["cyberpunk", "club"],
	"xmas holiday holidays": ["Christmas"],
	"valentine valentines love romantic": ["wedding", "florist"],
	"easter": ["spring"],
	"ice gelato": ["sweets"],
	"ski skiing snowboard mountain mountains": ["outdoor", "hiking"],
	"surf surfing surfer tropical island": ["beach"],
	"band album": ["music"],
	"theatre": ["theater"],
	"library bookstore": ["books"],
	"cloud devops": ["hosting"],
	"logistics shipping government": ["corporate"],
	"church parish": ["museum", "wedding"],
	"energy solar sustainable": ["eco"],
	"boho bohemian": ["ceramics", "vintage"],
};

/** Every word that finds a palette, for guessing at a misspelled one. */
const KNOWN_WORDS = new Set([
	"palette",
	...COLOR_AND_MOOD_WORDS,
	...[...readyPalettes.flatMap(({ name, tag, picks }) => [name, tag, ...picks]), ...Object.keys(RELATED_WORDS)].flatMap((words) => words.toLowerCase().split(/[^a-z0-9]+/)),
]);

const relatedWords = Object.entries(RELATED_WORDS).map(([words, uses]) => ({ words: words.split(" "), uses }));

/** Say nothing about the colors, as long as there is another word. Every palette has a near black and a near white. */
const FILLER = new Set(
	"a and or the with for black white cream brand business company firm landing local modern my new online our page portal shop site small startup store studio website".split(" "),
);

function withoutFiller(query: string): string {
	const words = query.split(/\s+/).filter(Boolean);
	const kept = words.filter((word) => !FILLER.has(word.toLowerCase()));
	return (kept.length ? kept : words).join(" ");
}

/** `clay-and-sage` -> `Clay and sage` */
export function paletteTitle(name: string): string {
	const words = name.replaceAll("-", " ");
	return words[0].toUpperCase() + words.slice(1);
}

export interface PaletteSearch {
	query?: string;
	colors?: readonly string[];
	mood?: PaletteMood;
}

/**
 * Best first, with the same words as the gradient search. No query returns everything in catalog order.
 * Only a query that finds nothing is read again with its typos corrected: "bakry" is "bakery".
 */
export function searchPalettes(search: PaletteSearch): ReadyPalette[] {
	const found = findPalettes(search);
	if (found.length || !search.query) return found;
	const corrected = search.query.toLowerCase().replace(/[a-z]+/g, (word) => meantWord(word, KNOWN_WORDS) ?? word);
	return corrected === search.query.toLowerCase() ? found : findPalettes({ ...search, query: corrected });
}

function findPalettes({ query = "", colors = [], mood }: PaletteSearch): ReadyPalette[] {
	// Every palette starts near black and ends near white, so words are judged by the accents in between.
	const exact = colors.length > 0 || query.includes("#");
	const direct = (source: ReadyPalette) => source.picks.some((use) => query.toLowerCase().includes(use.toLowerCase()));
	// Ranking keeps the order of equals, so a use named in the query goes before a related one.
	const ordered = readyPalettes.toSorted((a, b) => Number(direct(b)) - Number(direct(a)));
	const candidates = ordered.map((source) => ({
		...source,
		picks: [
			...source.picks,
			...relatedWords.flatMap(({ words, uses }) =>
				uses.some((use) => use === source.tag || source.picks.includes(use)) ? words : [],
			),
		],
		colors: exact ? source.colors : source.colors.slice(1, -1),
		source,
	}));
	const words = query
		.replace(/\bblack (and|&) white\b/gi, "monochrome")
		.replace(/\blight\b/gi, "pastel")
		.replace(/\b(palettes?|schemes?)\b/gi, "");
	const found = rankGradients(candidates, { query: withoutFiller(words), colors, tag: mood, everyWord: true, plainTone: true });
	return found.map(({ source }) => source);
}

/** The palettes with the closest accents. Text and background colors are alike everywhere, so they do not count. */
export function similarPalettes(palette: ReadyPalette, limit = 3): ReadyPalette[] {
	const accents = (source: ReadyPalette) => source.colors.slice(1, -1);
	const distance = (other: ReadyPalette) =>
		gradientColorDistance(accents(other), accents(palette)) + gradientColorDistance(accents(palette), accents(other));
	return readyPalettes
		.filter((other) => other.name !== palette.name)
		.toSorted((a, b) => distance(a) - distance(b))
		.slice(0, limit);
}
