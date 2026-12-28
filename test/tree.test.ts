import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Competition, WrittenMatch, WrittenRound } from '../src/reading/competition.ts';
import { tree } from '../src/reading/tree.ts';

type Next = (below: number) => number;

/** The same brackets at each run. */
function random(seed: number): Next {
    let state = seed;
    return (below) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state / 2 ** 32) * below);
    };
}

const shuffled = <T>(next: Next, items: readonly T[]): T[] =>
    items
        .map((item) => [next(1e9), item] as const)
        .sort(([a], [b]) => a - b)
        .map(([, item]) => item);

const NAMES = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario', 'Link', 'Samus', 'Kirby'];

/** A side as it was played: who sat there, and the match they really came from. */
interface Seat {
    readonly player: string;
    readonly from: Played | undefined;
}

interface Played {
    readonly id: string;
    readonly section: 'losers' | undefined;
    readonly rank: number;
    readonly seats: readonly Seat[];
    readonly winner: string;
}

/** A player on the way to their next match. */
type Entrant = Seat;

interface History {
    /** In the order they are played: a match comes after those it is fed by. */
    readonly matches: Played[];
    readonly next: Next;
}

function play({ matches, next }: History, section: Played['section'], rank: number, seats: readonly Seat[]): { match: Played; winner: Entrant; loser: Entrant } {
    const won = next(2);
    const match: Played = { id: `${matches.length + 1}`, section, rank, seats: shuffled(next, seats), winner: (seats[won] as Seat).player };
    matches.push(match);
    return { match, winner: { player: match.winner, from: match }, loser: { player: (seats[1 - won] as Seat).player, from: match } };
}

interface Side {
    /** The last one standing. */
    readonly champion: Entrant;
    readonly losers: readonly Entrant[];
    readonly rounds: number;
}

/** One side of a bracket: at each round some meet, the others have a bye, and more players arrive. */
function side(history: History, section: Played['section'], arrivals: Entrant[]): Side {
    const { next } = history;
    const alive: Entrant[] = [];
    const losers: Entrant[] = [];
    let rank = 0;
    while (arrivals.length || alive.length > 1) {
        rank++;
        alive.push(...arrivals.splice(0, alive.length ? next(3) : 2 + next(3)));
        if (alive.length < 2) continue;
        const waiting = shuffled(next, alive.splice(0));
        for (let pairs = 1 + next(Math.floor(waiting.length / 2)); pairs > 0; pairs--) {
            const { winner, loser } = play(history, section, rank, waiting.splice(0, 2));
            alive.push(winner);
            losers.push(loser);
        }
        alive.push(...waiting);
    }
    return { champion: alive[0] as Entrant, losers, rounds: rank };
}

const entrants = (from: number, count: number): Entrant[] =>
    Array.from({ length: count }, (_, index) => ({ player: `${NAMES[index % NAMES.length]} ${from + index}`, from: undefined }));

/** Third place, fifth place…: losers meet, and their winners may meet again. */
function places(history: History, losers: readonly Entrant[], last: number): void {
    const { next } = history;
    const waiting = shuffled(next, losers);
    while (waiting.length > 1 && next(3)) {
        const pair = waiting.splice(0, 2);
        const rank = 1 + Math.max(...pair.map(({ from }) => from?.rank ?? 0));
        if (rank > last) continue;
        waiting.push(play(history, undefined, rank, pair).winner);
    }
}

function single(next: Next): Played[] {
    const history: History = { matches: [], next };
    const { losers, rounds } = side(history, undefined, entrants(1, 2 + next(30)));
    places(history, losers, rounds);
    return history.matches;
}

function double(next: Next): Played[] {
    const history: History = { matches: [], next };
    const count = 2 + next(30);
    const winners = side(history, undefined, entrants(1, count));
    const late = next(3) ? 0 : next(4);
    // Whoever loses on the winners' side drops in the order of the rounds; some enter straight here.
    const arrivals = [...winners.losers];
    for (const entrant of entrants(count + 1, late)) arrivals.splice(next(arrivals.length + 1), 0, entrant);
    const { champion } = side(history, 'losers', arrivals);
    const final = play(history, undefined, winners.rounds + 1, [winners.champion, champion]);
    if (final.winner.player === champion.player && next(4)) play(history, undefined, winners.rounds + 2, [final.winner, final.loser]);
    return history.matches;
}

/** What the page writes once the first `played` matches are over. A side is written by its origin when `hides` says so. */
function written(next: Next, history: readonly Played[], played: number, hides: (seat: Seat) => boolean, marks: () => boolean): Competition {
    const over = new Set(history.slice(0, played));
    const rounds = new Map<string, WrittenRound>();
    const matches = history.map((match): WrittenMatch => {
        const key = `${match.section ?? ''} ${match.rank}`;
        const round = rounds.get(key) ?? { rank: `${match.rank}`, section: match.section, title: undefined };
        rounds.set(key, round);
        // A match that still waits for a player is not over.
        const isMarked = over.has(match) && marks() && !match.seats.some((seat) => seat.from !== undefined && hides(seat));
        const sides = match.seats.map((seat) => {
            const { player, from } = seat;
            const unknown = from !== undefined && hides(seat);
            return {
                element: {} as HTMLElement,
                player: unknown ? undefined : player,
                origin: unknown ? { match: from.id, lost: from.winner !== player } : undefined,
                score: '',
                won: isMarked && match.winner === player,
            };
        });
        return { element: { dataset: { match: match.id } } as unknown as HTMLElement, id: match.id, round, sides, isDraw: false };
    });
    return { rounds: shuffled(next, [...rounds.values()]), matches: shuffled(next, matches) };
}

/** « match, side: from which match, as winner or loser », for each side that has one. */
function truth(history: readonly Played[]): string[] {
    return history
        .flatMap(({ id, seats }) => seats.flatMap(({ player, from }, index) => (from ? [`${id}.${index}: ${from.winner === player ? 'winner' : 'loser'} of ${from.id}`] : [])))
        .sort();
}

function found(competition: Competition): string[] {
    const faults = new Set<string>();
    const { matches } = tree(competition, ['losers'], faults);
    assert.deepEqual([...faults], []);
    return matches
        .flatMap((match) =>
            match.sides.flatMap(({ from, lost }, index) =>
                from ? [`${match.element.dataset.match}.${index}: ${lost ? 'loser' : 'winner'} of ${from.element.dataset.match}`] : [],
            ),
        )
        .sort();
}

test('B1: players and marks give every true link and never a wrong one, and a name that takes the place of its origin moves none', (t) => {
    const next = random(30);
    const runs = 3000;
    const lies: string[] = [];
    let pages = 0;
    for (let run = 0; run < runs; run++) {
        const history = (run % 2 ? double : single)(next);
        const links = truth(history);
        const where = `run ${run}, ${run % 2 ? 'double' : 'single'}, ${history.length} matches`;
        const all = history.length;

        const whole = written(
            next,
            history,
            all,
            () => false,
            () => true,
        );
        assert.deepEqual(found(whole), links, `${where}, names and marks`);

        // Match after match: an origin gives way to its player once the match it names is over.
        for (let played = 0; played <= all; played += 1 + next(3)) {
            const over = new Set(history.slice(0, played));
            const page = written(
                next,
                history,
                played,
                ({ from }) => !over.has(from as Played),
                () => true,
            );
            assert.deepEqual(found(page), links, `${where}, ${played} played`);
            pages++;
        }

        // A player unknown in one match is unknown in all those after it.
        const unknownFrom = new Map<string, number>();
        for (const [index, { seats }] of history.entries())
            for (const { player, from } of seats) if (from && !unknownFrom.has(player) && next(4) === 0) unknownFrom.set(player, index);
        const hidden = new Set(history.flatMap(({ seats }, index) => seats.filter(({ player }) => index >= (unknownFrom.get(player) ?? all))));
        const holed = written(
            next,
            history,
            all,
            (seat) => hidden.has(seat),
            () => next(4) > 0,
        );
        // A drop to the losers' side draws no line; with its result missing, a last match there reads as well before the final as after it.
        const drops = new Set(history.filter(({ section }) => section).map(({ id }) => id));
        lies.push(
            ...found(holed)
                .filter((link) => !links.includes(link) && !(link.includes('loser') && drops.has(link.split('.')[0] ?? '')))
                .map((link) => `${where}: ${link}`),
        );
    }
    t.diagnostic(`${runs} brackets, ${pages} states of them as they are played`);
    assert.deepEqual(lies.slice(0, 5), [], `marks missing and unknown sides: ${lies.length} lines that lie`);
});
