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
    readonly title: HTMLElement | undefined;
    readonly matches: Match[];
    column: number;
}

export interface Reading {
    readonly matches: readonly Match[];
    readonly rounds: readonly Round[];
    readonly columns: number;
}

export const HEADINGS = 'h1, h2, h3, h4, h5, h6';
const ORIGIN = ':is([data-winner-of], [data-loser-of])';
/** In a box of its own, a page writes what it wants: only an origin tells a player there. */
const PLAYER = `${ORIGIN}, :not([box="own"] *, [data-place], :has(${ORIGIN})):is([data-match] > *)`;
const TITLE = `:is(${HEADINGS}):not([data-match], [data-match] *)`;

/** Reads the page as it is written. What it cannot use, it leaves out and adds to `faults`. */
export function read(root: HTMLElement, sections: readonly string[], faults: Set<string>): Reading {
    const rounds = readRounds(root, sections, faults);
    const ranks = [...new Set([...rounds.values()].map(({ rank }) => rank))].sort((a, b) => a - b);
    for (const round of rounds.values()) round.column = ranks.indexOf(round.rank);
    const matches = readMatches(root, rounds, faults);
    link(matches, faults);
    return { matches, rounds: [...rounds.values()], columns: ranks.length };
}

function readRounds(root: HTMLElement, sections: readonly string[], faults: Set<string>): Map<Element, Round> {
    const rounds = new Map<Element, Round>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-round]')) {
        const { round: rank = '', section } = element.dataset;
        if (section !== undefined && !sections.includes(section)) faults.add(`data-section="${section}" on round "${rank}" means nothing here, it is ignored`);
        if (!/^[1-9]\d*$/.test(rank)) {
            faults.add(`data-round="${rank}" is not a whole number from 1, the round is left below the drawing`);
            continue;
        }
        const title = element.querySelector<HTMLElement>(TITLE) ?? undefined;
        rounds.set(element, { rank: Number(rank), title, matches: [], column: 0 });
    }
    return rounds;
}

function readMatches(root: HTMLElement, rounds: ReadonlyMap<Element, Round>, faults: Set<string>): Match[] {
    const matches: Match[] = [];
    for (const element of root.querySelectorAll<HTMLElement>('[data-match]')) {
        const holder = element.closest('[data-round]');
        if (!holder) faults.add(`match "${element.dataset.match}" stands outside a round, it is left below the drawing`);
        const round = holder && rounds.get(holder);
        if (!round) continue;
        const sides = [...element.querySelectorAll(PLAYER)].map((side) => ({ element: side, lost: !side.hasAttribute('data-winner-of') && side.hasAttribute('data-loser-of') }));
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
            if (from.column >= match.column) faults.add(`${result} plays in the same round or an earlier one, the link is ignored`);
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
