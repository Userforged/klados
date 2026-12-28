import { type Competition, readCompetition, type WrittenMatch, type WrittenRound } from './competition.ts';
import { report } from './faults.ts';

/** One player of a match. */
export interface Side {
    readonly element: HTMLElement;
    lost: boolean;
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

export interface Reading {
    readonly matches: readonly Match[];
    readonly rounds: readonly Round[];
    /** How many columns each side of the bracket has, by its section. */
    readonly sides: ReadonlyMap<string | undefined, number>;
    /** Those of the longest one. */
    readonly columns: number;
}

/** Third place, fifth place…: both sides lost, or come from such a match. */
export function forPlaces({ sides, round }: Match): boolean {
    return round.section === undefined && sides.length === 2 && sides.every(({ from, lost }) => lost || (from && forPlaces(from)));
}

/** Reads the page as it is written. What it cannot use, it leaves out and reports. */
export function read(root: HTMLElement, sections: readonly string[], warned: Set<string>): Reading {
    const faults = new Set<string>();
    const reading = tree(readCompetition(root), sections, faults);
    report(root, faults, warned);
    return reading;
}

/** The bracket a competition makes, without touching the page. */
export function tree(competition: Competition, sections: readonly string[], faults: Set<string>): Reading {
    const byWritten = readRounds(competition.rounds, sections, faults);
    const rounds = [...byWritten.values()];
    const sides = new Map<string | undefined, number>();
    for (const [section, own] of Map.groupBy(rounds, ({ section: name }) => name)) {
        const ranks = [...new Set(own.map(({ rank }) => rank))].sort((a, b) => a - b);
        for (const round of own) round.column = ranks.indexOf(round.rank);
        sides.set(section, ranks.length);
    }
    const matches = readMatches(competition.matches, byWritten, faults);
    link(matches, faults);
    return { matches: [...matches.keys()], rounds, sides, columns: Math.max(0, ...sides.values()) };
}

function readRounds(written: readonly WrittenRound[], sections: readonly string[], faults: Set<string>): Map<WrittenRound, Round> {
    const rounds = new Map<WrittenRound, Round>();
    for (const own of written) {
        const { rank, section, title } = own;
        const known = section !== undefined && sections.includes(section);
        if (section !== undefined && !known) faults.add(`data-section="${section}" on round "${rank}" means nothing here, it is ignored`);
        if (!/^[1-9]\d*$/.test(rank)) faults.add(`data-round="${rank}" is not a whole number from 1, the round is left below the view`);
        else rounds.set(own, { rank: Number(rank), section: known ? section : undefined, title, matches: [], column: 0 });
    }
    return rounds;
}

/** Each match of the tree, with what the page wrote of it. */
function readMatches(written: readonly WrittenMatch[], rounds: ReadonlyMap<WrittenRound, Round>, faults: Set<string>): Map<Match, WrittenMatch> {
    const matches = new Map<Match, WrittenMatch>();
    for (const own of written) {
        if (!own.round) faults.add(`match "${own.id}" stands outside a round, it is left below the view`);
        const round = own.round && rounds.get(own.round);
        if (!round) continue;
        if (own.sides.length !== 2) {
            faults.add(`match "${own.id}" does not have two sides, it is left below the view`);
            continue;
        }
        const sides = own.sides.map(({ element, origin }): Side => ({ element, lost: origin?.lost ?? false }));
        const match: Match = { element: own.element, round, column: round.column, sides, feeders: [] };
        round.matches.push(match);
        matches.set(match, own);
    }
    return matches;
}

/** The way from a match to a side of another. */
interface Way {
    readonly match: Match;
    readonly side: Side;
    readonly from: Match;
    readonly lost: boolean;
}

/** The origins the page writes, then those the players and results give. */
function link(matches: ReadonlyMap<Match, WrittenMatch>, faults: Set<string>): void {
    const byId = new Map<string, Match>();
    const unique = new Map<Match, WrittenMatch>();
    for (const [match, own] of matches) {
        if (byId.has(own.id)) {
            faults.add(`match "${own.id}" is there twice, the second one gets no line`);
            continue;
        }
        byId.set(own.id, match);
        unique.set(match, own);
    }
    const losers = new Set<Match>();
    /** Joins them, or says what stands against it. */
    const join = ({ match, side, from, lost }: Way): string | undefined => {
        const crosses = from.round.section !== match.round.section;
        if (crosses && !lost && match.round.section) return 'plays on the other side, the link is ignored';
        if (!crosses && from.column >= match.column) return 'plays in the same round or an earlier one, the link is ignored';
        if (lost ? losers.has(from) : from.next) return 'is named twice, the second link is ignored';
        side.from = from;
        side.lost = lost;
        if (lost) losers.add(from);
        else from.next = match;
        return undefined;
    };
    for (const [match, { id: name, sides }] of unique) {
        for (const [index, { origin }] of sides.entries()) {
            const from = origin && byId.get(origin.match);
            if (!from) continue;
            const fault = join({ match, side: match.sides[index] as Side, from, lost: origin.lost });
            if (fault) faults.add(`in match "${name}", the ${origin.lost ? 'loser' : 'winner'} of match "${origin.match}" ${fault}`);
        }
    }
    for (const way of origins(unique)) join(way); // one that breaks a rule is dropped in silence
    for (const match of unique.keys()) match.feeders.push(...match.sides.flatMap(({ from, lost }) => (from && !lost ? [from] : [])));
}

/** A player in one of their matches. */
interface Appearance {
    readonly player: string;
    readonly opponent: string | undefined;
    readonly match: Match;
    readonly side: Side;
    readonly isWritten: boolean;
    /** Undefined until the match has a winner. */
    readonly won: boolean | undefined;
}

/** The winners' side above, the losers' below. */
function bySide(appearances: readonly Appearance[]): Partial<Record<'upper' | 'lower', Appearance[]>> {
    return Object.groupBy(appearances, ({ match }) => (match.round.section ? 'lower' : 'upper'));
}

/** Where each known player comes from: the match before, in the order they play them. */
function origins(matches: ReadonlyMap<Match, WrittenMatch>): readonly Way[] {
    const appearances = [...matches].flatMap(([match, { sides }]) => {
        const decided = sides.some(({ won }) => won);
        return sides.flatMap(({ player, origin, won }, index): Appearance[] =>
            player
                ? [{ player, opponent: sides[1 - index]?.player, match, side: match.sides[index] as Side, isWritten: origin !== undefined, won: decided ? won : undefined }]
                : [],
        );
    });
    const { upper: named = [], lower: beaten = [] } = bySide(appearances);
    const columns = (side: readonly Appearance[]): number[] => [...new Set(side.map(({ match }) => match.column))].sort((a, b) => a - b);
    const finals = columns(named);
    const lowerLast = columns(beaten).at(-1);

    /** The winner of the losers' side, in the grand final: once, or twice against the same opponent. */
    const comesFromLosers = (upper: readonly Appearance[], lower: readonly Appearance[]): boolean => {
        const [first] = upper;
        const last = finals.slice(-upper.length);
        return (
            first !== undefined &&
            upper.length <= 2 &&
            lower.some(({ match, won }) => won && match.column === lowerLast) &&
            upper.every(({ match, opponent }, index) => match.column === last[index] && opponent === first.opponent) &&
            (upper.length === 1 || first.won === true) &&
            named.some(({ player, match }) => player === first.opponent && match.column < first.match.column)
        );
    };

    const walks = (upper: readonly Appearance[], lower: readonly Appearance[]): readonly (readonly Appearance[])[] => {
        if (comesFromLosers(upper, lower)) return [[...lower, ...upper]];
        const cut = upper.findIndex(({ won }) => won === false) + 1 || upper.length;
        // Without that result, nothing says when they left for the losers' side, nor when they came back.
        if (lower.length && upper.slice(0, Math.min(cut, upper.length - 1)).some(({ won }) => won === undefined)) return [upper.slice(0, cut), lower];
        return [[...upper.slice(0, cut), ...lower, ...upper.slice(cut)]];
    };

    return [...Map.groupBy(appearances, ({ player }) => player).values()].flatMap((own) => {
        const byColumn = own.toSorted((a, b) => a.match.column - b.match.column);
        const { upper = [], lower = [] } = bySide(byColumn);
        return walks(upper, lower).flatMap((walk) =>
            walk.flatMap(({ match, side, isWritten }, index): Way[] => {
                const before = walk[index - 1];
                return !isWritten && before?.won !== undefined ? [{ match, side, from: before.match, lost: !before.won }] : [];
            }),
        );
    });
}
