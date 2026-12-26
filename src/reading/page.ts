import { report } from './faults.ts';

/** One player of a match. */
export interface Side {
    readonly element: Element;
    readonly lost: boolean;
    from?: Match;
}

export interface Match {
    readonly element: HTMLElement;
    readonly round: Round;
    readonly column: number;
    /** In the order of the page, those without an origin included. */
    readonly sides: readonly Side[];
    /** In the order of its sides: the first side comes from the upper match. */
    readonly feeders: Match[];
    next?: Match;
}

export interface Round {
    readonly rank: number;
    /** The side of the bracket it belongs to; none for the winners' side, or for the only one. */
    readonly section: string | undefined;
    readonly title: HTMLElement | undefined;
    readonly matches: Match[];
    column: number;
}

/** Third place, fifth place…: both sides lost, or come from such a match. */
export function forPlaces({ sides, round }: Match): boolean {
    return round.section === undefined && sides.length === 2 && sides.every(({ from, lost }) => lost || (from && forPlaces(from)));
}

export interface Reading {
    readonly matches: readonly Match[];
    readonly rounds: readonly Round[];
    /** How many columns each side of the bracket has, by its section. */
    readonly sides: ReadonlyMap<string | undefined, number>;
    /** Those of the longest one. */
    readonly columns: number;
}

export const HEADINGS = 'h1, h2, h3, h4, h5, h6';
/** The attributes `read()` depends on. */
export const READ: readonly string[] = ['data-round', 'data-section', 'data-match', 'data-winner-of', 'data-loser-of', 'data-place'];
const ORIGIN = ':is([data-winner-of], [data-loser-of])';
const PLAYER = `${ORIGIN}, :not([data-place], :has(${ORIGIN})):is([data-match] > *)`;
const TITLE = `:is(${HEADINGS}):not([data-match], [data-match] *)`;

/** Reads the page as it is written. What it cannot use, it leaves out and reports. */
export function read(root: HTMLElement, sections: readonly string[], warned: Set<string>): Reading {
    const faults = new Set<string>();
    const byElement = readRounds(root, sections, faults);
    const rounds = [...byElement.values()];
    const sides = new Map<string | undefined, number>();
    for (const [section, own] of Map.groupBy(rounds, ({ section: name }) => name)) {
        const ranks = [...new Set(own.map(({ rank }) => rank))].sort((a, b) => a - b);
        for (const round of own) round.column = ranks.indexOf(round.rank);
        sides.set(section, ranks.length);
    }
    const matches = readMatches(root, byElement, faults);
    link(matches, faults);
    report(root, faults, warned);
    return { matches, rounds, sides, columns: Math.max(0, ...sides.values()) };
}

function readRounds(root: HTMLElement, sections: readonly string[], faults: Set<string>): Map<Element, Round> {
    const rounds = new Map<Element, Round>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-round]')) {
        const { round: rank = '', section } = element.dataset;
        const known = section !== undefined && sections.includes(section);
        if (section !== undefined && !known) faults.add(`data-section="${section}" on round "${rank}" means nothing here, it is ignored`);
        if (!/^[1-9]\d*$/.test(rank)) {
            faults.add(`data-round="${rank}" is not a whole number from 1, the round is left below the view`);
            continue;
        }
        const title = element.querySelector<HTMLElement>(TITLE) ?? undefined;
        rounds.set(element, { rank: Number(rank), section: known ? section : undefined, title, matches: [], column: 0 });
    }
    return rounds;
}

function readMatches(root: HTMLElement, rounds: ReadonlyMap<Element, Round>, faults: Set<string>): Match[] {
    const matches: Match[] = [];
    for (const element of root.querySelectorAll<HTMLElement>('[data-match]')) {
        const holder = element.closest('[data-round]');
        if (!holder) faults.add(`match "${element.dataset.match}" stands outside a round, it is left below the view`);
        const round = holder && rounds.get(holder);
        if (!round) continue;
        const sides = [...element.querySelectorAll(PLAYER)].map((side) => ({ element: side, lost: side.matches('[data-loser-of]:not([data-winner-of])') }));
        const match: Match = { element, round, column: round.column, sides, feeders: [] };
        round.matches.push(match);
        matches.push(match);
    }
    return matches;
}

function link(matches: readonly Match[], faults: Set<string>): void {
    const byId = new Map<string, Match>();
    for (const match of matches) {
        const { match: id = '' } = match.element.dataset;
        if (byId.has(id)) faults.add(`match "${id}" is there twice, the second one gets no line`);
        else byId.set(id, match);
    }
    const losers = new Set<Match>();
    for (const [name, match] of byId) {
        for (const side of match.sides) {
            const id = side.element.getAttribute(side.lost ? 'data-loser-of' : 'data-winner-of') ?? '';
            const from = byId.get(id);
            if (!from) continue;
            const result = `in match "${name}", the ${side.lost ? 'loser' : 'winner'} of match "${id}"`;
            const crosses = from.round.section !== match.round.section;
            if (crosses && !side.lost && match.round.section) faults.add(`${result} plays on the other side, the link is ignored`);
            else if (!crosses && from.column >= match.column) faults.add(`${result} plays in the same round or an earlier one, the link is ignored`);
            else if (side.lost ? losers.has(from) : from.next) faults.add(`${result} is named twice, the second link is ignored`);
            else {
                side.from = from;
                if (side.lost) losers.add(from);
                else {
                    from.next = match;
                    match.feeders.push(from);
                }
            }
        }
    }
}
