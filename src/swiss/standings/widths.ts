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
    readonly points: number;
    /** One per round, with its title. */
    readonly titled: readonly number[];
    readonly cell: number;
    /** A round whose cells keep the result alone. */
    readonly result: number;
    readonly figures: readonly number[];
}

/** What gives way as the room gets short, in this order, then the rounds scroll: the browser follows the width by itself. */
export function fit({ rank, name, shortName, record, points, titled, cell, result, figures }: Widths): string {
    const sum = (widths: readonly number[]): number => widths.reduce((total, width) => total + width, 0);
    const below = (width: number, rules: string): string => `@container (inline-size < ${width}rem) { ${rules} }`;
    const kept = rank + record + points;
    const roomy = titled.map((width) => Math.max(ROOMY, width));
    const rules = [
        `thead .rank { inline-size: ${rank}rem }`,
        `thead .record { inline-size: ${record}rem }`,
        `thead .points { inline-size: ${points}rem }`,
        ...titled.map((width, index) => `thead .r${index} { inline-size: ${width}rem }`),
        ...figures.map((width, index) => `thead .f${index} { inline-size: ${width}rem }`),
        `.name { inset-inline-start: ${rank}rem }`,
        `.record { inset-inline-start: ${rank + shortName}rem }`,
        `.points { inset-inline-start: ${rank + shortName + record}rem }`,
        `table { min-inline-size: ${kept + shortName + titled.length * result}rem }`,
        `.frame { scroll-padding-inline-start: ${kept + shortName}rem }`,
        `@container (inline-size >= ${kept + name + sum(roomy) + sum(figures)}rem) { ${roomy.map((width, index) => `thead .r${index} { inline-size: ${width}rem }`).join(' ')} }`,
        below(kept + name + sum(titled) + sum(figures), `.full { ${UNSEEN} } .tiny { display: inline } .name { padding-inline: .25rem } thead .round { inline-size: ${cell}rem }`),
    ];
    let needed = kept + shortName + titled.length * cell + sum(figures);
    for (const [index, width] of [...figures.entries()].reverse()) {
        rules.push(below(needed, `.f${index} { display: none }`));
        needed -= width;
    }
    rules.push(below(needed, `.wide { ${UNSEEN} } .narrow { display: grid } thead .round { inline-size: ${result}rem }`));
    return rules.join('\n');
}
