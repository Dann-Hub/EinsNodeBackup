// The association's position hierarchy, used to order anything keyed by a
// position title — the admin positions list and the public executives grid.
// Kept in one place so the two can't drift apart.
export const POSITION_ORDER = [
    "PRESIDENT",
    "VICE PRESIDENT",
    "GENERAL SECRETARY",
    "FINANCIAL SECRETARY",
    "WOMEN'S COMMISSIONER",
    "DEPUTY WOMEN'S COMMISSIONER",
    "ORGANIZER",
    "PUBLIC RELATIONS OFFICER",
    "MEMBER"
];

// Titles are stored free-form ("President", "Women Commissioner"), so an exact
// lookup against the all-caps list above never matches. Compare on a normalized
// form: upper-cased, possessives dropped ("WOMEN'S" -> "WOMEN") and punctuation
// flattened, so both "Women's Commissioner" and "Women Commissioner" land on
// the same rank.
export const normalizePositionTitle = (title: string) =>
    title
        .toUpperCase()
        .replace(/[’']S\b/g, '')
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();

const POSITION_RANK = new Map(
    POSITION_ORDER.map((title, index) => [normalizePositionTitle(title), index])
);

// Listed titles first, in POSITION_ORDER; anything unlisted (e.g. "Treasurer")
// follows, alphabetically.
export const comparePositionTitles = (a: string, b: string) => {
    const rankA = POSITION_RANK.get(normalizePositionTitle(a));
    const rankB = POSITION_RANK.get(normalizePositionTitle(b));

    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.localeCompare(b);
};

/**
 * Copy of `list` ordered by position hierarchy. Items sharing a title keep
 * their original relative order (Array.prototype.sort is stable).
 */
export const sortByPositionOrder = <T>(list: readonly T[], getTitle: (item: T) => string) =>
    [...list].sort((a, b) => comparePositionTitles(getTitle(a), getTitle(b)));
