/** Out of sight, still read aloud. */
const UNSEEN = 'position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; white-space: nowrap; clip-path: inset(50%)';

/** In rem: a round when the table has room to spare, unless its title asks for more. */
const ROOMY = 8;

/** In rem: the room for the longest of these texts, within bounds; past the widest, it goes on several lines. */
export function widthOf(texts: readonly string[], least: number, more = 0.5, most = 10, each = 0.55): number {
    const characters = Math.max(0, ...texts.map((text) => [...text].length));
    return Math.min(most, Math.max(least, each * characters + more));
}

export interface Widths {
    readonly rank: number;
    readonly name: number;
    readonly shortName: number;
    readonly record: number;
    /** Whether the record stands before the name. */
    readonly isLarge: boolean;
    readonly points: number;
    /** One per round, with its title. */
    readonly titled: readonly number[];
    readonly cell: number;
    /** A round whose cells keep the result alone. */
    readonly result: number;
    readonly figures: readonly number[];
}

/** What gives way as the room gets short, in this order, then the rounds scroll: the browser follows the width by itself. */
export function fit({ rank, name, shortName, record, isLarge, points, titled, cell, result, figures }: Widths): string {
    const sum = (widths: readonly number[]): number => widths.reduce((total, width) => total + width, 0);
    const below = (width: number, rules: string): string => `@container (inline-size < ${width}rem) { ${rules} }`;
    const kept = rank + record + points;
    const roomy = titled.map((width) => Math.max(ROOMY, width));
    // The site's own width holds as long as the column shows in full: what it chose for a wide screen would hide the rounds of a phone.
    const own = (column: string, width: number): string => `var(--swiss-standings-${column}-column-width, ${width}rem)`;
    const round = (width: number): string => own('round', width);
    const first = own('rank', rank);
    const main = own('record', record);
    const named = 'var(--_player)';
    // What the columns take at each stage, or a width of the site's would be taken from the names.
    const total = (widths: readonly string[]): string => `calc(${['0px', ...widths].join(' + ')})`;
    const shown = (count: number): string => total(figures.slice(0, count).map((width) => own('stat', width)));
    const pinned = [first, named, main, ...(points ? [own('points', points)] : [])].join(' + ');
    const rules = [
        `.frame { --_player: ${own('player', shortName)}; --_rounds: ${total(titled.map(round))}; --_stats: ${shown(figures.length)} }`,
        `thead .rank { inline-size: ${first} }`,
        'thead .name { inline-size: var(--swiss-standings-player-column-width, auto) }',
        `thead .record { inline-size: ${main} }`,
        `thead .points { inline-size: ${own('points', points)} }`,
        ...titled.map((width, index) => `thead .r${index} { inline-size: ${round(width)} }`),
        ...figures.map((width, index) => `thead .f${index} { inline-size: ${own('stat', width)} }`),
        `.name { inset-inline-start: ${isLarge ? `calc(${first} + ${main})` : first} }`,
        `.record { inset-inline-start: ${isLarge ? first : `calc(${first} + ${named})`} }`,
        `.points { inset-inline-start: calc(${first} + ${named} + ${main}) }`,
        `table { min-inline-size: calc(${pinned} + var(--_rounds) + var(--_stats)) }`,
        `.frame { scroll-padding-inline-start: calc(${pinned}) }`,
        `@container (inline-size >= ${kept + name + sum(roomy) + sum(figures)}rem) { .frame { --_rounds: ${total(roomy.map(round))} } ${roomy.map((width, index) => `thead .r${index} { inline-size: ${round(width)} }`).join(' ')} }`,
        below(
            kept + name + sum(titled) + sum(figures),
            `.full { ${UNSEEN} } .tiny { display: inline } .name { padding-inline: .25rem } .frame { --_player: ${shortName}rem; --_rounds: calc(${titled.length} * ${round(cell)}) } thead .name { inline-size: auto } thead .round { inline-size: ${round(cell)} }`,
        ),
    ];
    let needed = kept + shortName + titled.length * cell + sum(figures);
    for (const [index, width] of [...figures.entries()].reverse()) {
        rules.push(below(needed, `.f${index} { display: none } .frame { --_stats: ${shown(index)} }`));
        needed -= width;
    }
    rules.push(below(needed, `.wide { ${UNSEEN} } .narrow { display: grid } .frame { --_rounds: ${titled.length * result}rem } thead .round { inline-size: ${result}rem }`));
    return rules.join('\n');
}
