import { readCompetition, TITLES, type WrittenMatch, type WrittenRound } from './competition.ts';

export type Figure = 'played' | 'won' | 'drawn' | 'lost' | 'points';

export interface Player {
    readonly id: string;
    /** Those outside the matches: they leave the page's list once the player has a row. */
    readonly elements: readonly HTMLElement[];
    /** What describes the player: name, image, link and short name. */
    readonly source: HTMLElement;
    readonly short: string | undefined;
    /** Who goes through, by the name of their group: '' when the page gives it none. */
    readonly group: string | undefined;
    readonly isOut: boolean;
}

export interface Meeting {
    readonly element: HTMLElement;
    /** In the order of the page: the first one is at home. */
    readonly players: readonly [Player, Player];
    readonly scores: readonly [string, string];
    /** What each of them says they played. */
    readonly played: readonly [string | undefined, string | undefined];
    readonly winner: Player | undefined;
    readonly isDraw: boolean;
}

export interface Column {
    /** A word of ours; without it, the heading is the page's own. */
    readonly figure?: Figure;
    readonly heading: string;
    /** What the site's CSS calls it: our word, or the first `part` the page wrote on one of its figures. */
    readonly part: string;
}

/** A count of ours, or what the page wrote. */
export type Value = string | HTMLElement;

export interface Standing {
    readonly player: Player;
    readonly rank: number | undefined;
    /** One per column. */
    readonly figures: readonly Value[];
}

export interface Pool {
    /** In the order of the cross table. */
    readonly players: readonly Player[];
    readonly meetings: readonly Meeting[];
    readonly columns: readonly Column[];
    /** First to last. */
    readonly standings: readonly Standing[];
}

export interface Tally {
    readonly played: number;
    readonly won: number;
    readonly drawn: number;
    readonly lost: number;
    readonly points: number;
}

/** Rounds of one rank are one. */
export interface RankedRound {
    readonly rank: number;
    readonly elements: readonly HTMLElement[];
    /** The page's own title. */
    readonly heading: HTMLElement | undefined;
    readonly matches: readonly WrittenMatch[];
}

export interface Standings extends Pick<Pool, 'players' | 'columns' | 'standings'> {
    readonly rounds: readonly RankedRound[];
    /** Those that count, outside the rounds too. */
    readonly matches: readonly WrittenMatch[];
}

export interface Swiss extends Standings {
    readonly tallies: ReadonlyMap<string, Tally>;
}

/** The players of the site's ranking, then those of the other lists, by identifier. */
interface Lists {
    readonly ranked: ReadonlyMap<string, HTMLElement>;
    readonly listed: ReadonlyMap<string, HTMLElement>;
}

/** Reads a round robin as it is written. What it cannot use, it leaves out, and says so in `faults`. */
export function readPool(root: HTMLElement, faults: Set<string>): Pool {
    const { counted, players, ranking } = readRanking(root, readCompetition(root).matches, faults);
    return { players, meetings: readMeetings(counted, players), ...ranking };
}

/** Reads a ranking and the rounds behind it. */
export function readStandings(root: HTMLElement, faults: Set<string>): Standings {
    const { rounds, matches } = readCompetition(root);
    const { counted, players, ranking } = readRanking(root, matches, faults);
    return { players, rounds: readRounds(rounds, counted, faults), matches: counted, ...ranking };
}

/** Reads a Swiss system, where a match outside the rounds is a fault. */
export function readSwiss(root: HTMLElement, faults: Set<string>): Swiss {
    const standings = readStandings(root, faults);
    const { players, matches } = standings;
    for (const { id, round } of matches) if (!round) faults.add(`match "${id}" is outside the rounds, it has no cell`);
    return { ...standings, tallies: count(players, matches, undefined) };
}

/** What both formats share: the players, the matches that count, and the ranking, the site's or ours. */
function readRanking(root: HTMLElement, matches: readonly WrittenMatch[], faults: Set<string>) {
    const lists = readLists(root, faults);
    const players = readPlayers(lists, matches);
    const counted = usable(matches, faults);
    const worth = readWorth(root, faults);
    return { counted, players, ranking: lists.ranked.size ? asWritten(players, lists.ranked) : rank(players, counted, worth) };
}

function readRounds(written: readonly WrittenRound[], matches: readonly WrittenMatch[], faults: Set<string>): readonly RankedRound[] {
    const isRank = (rank: string): boolean => /^\d+$/.test(rank) && Number(rank) > 0;
    for (const { rank } of written) if (!isRank(rank)) faults.add(`data-round="${rank}" is not a rank, that round has neither column nor tab`);
    const ranked = Map.groupBy(
        written.filter(({ rank }) => isRank(rank)),
        ({ rank }) => Number(rank),
    );
    return [...ranked]
        .sort(([one], [other]) => one - other)
        .map(([rank, own]) => ({
            rank,
            elements: own.map(({ element }) => element),
            heading: own.map(headingOf).find((heading) => heading?.textContent.trim()),
            matches: matches.filter(({ round }) => round && own.includes(round)),
        }));
}

/** A round without a match is its own title as a whole: it holds the heading, or is one. */
function headingOf({ element, title }: WrittenRound): HTMLElement | undefined {
    return title === element && !element.matches(TITLES) ? (element.querySelector<HTMLElement>(TITLES) ?? undefined) : title;
}

function readLists(root: HTMLElement, faults: Set<string>): Lists {
    const [standings, second] = root.querySelectorAll('[data-standings]:not([data-match], [data-match] *)');
    if (second) faults.add('two lists carry data-standings, the second one is a list of players');
    const ranked = new Map<string, HTMLElement>();
    const listed = new Map<string, HTMLElement>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-player]:not([data-match], [data-match] *)')) {
        const id = element.dataset.player;
        if (!id) continue;
        const list = standings?.contains(element) ? ranked : listed;
        if (list.has(id)) faults.add(`player "${id}" is there twice, the second one is left below the table`);
        else list.set(id, element);
    }
    return { ranked, listed };
}

function readPlayers({ ranked, listed }: Lists, matches: readonly WrittenMatch[]): readonly Player[] {
    const named = new Map<string, HTMLElement>();
    for (const { player, element } of matches.flatMap(({ sides }) => sides)) {
        if (player && !named.has(player)) named.set(player, element);
    }
    return [...new Set([...ranked.keys(), ...listed.keys(), ...named.keys()])].map((id) => {
        const entry = ranked.get(id);
        const elements = [entry, listed.get(id)].filter((element) => element !== undefined);
        const source = elements[0] ?? (named.get(id) as HTMLElement);
        return { id, elements, source, short: source.dataset.short || undefined, group: entry?.dataset.qualified, isOut: entry?.dataset.eliminated !== undefined };
    });
}

/** The matches that count. */
function usable(matches: readonly WrittenMatch[], faults: Set<string>): readonly WrittenMatch[] {
    const seen = new Set<string>();
    return matches.filter(({ id, sides }) => {
        if (seen.has(id)) faults.add(`match "${id}" is there twice, both are kept`);
        seen.add(id);
        const [home, away] = sides;
        let fault: string | undefined;
        if (sides.length !== 2) fault = 'does not have two sides';
        else if (home?.player && home.player === away?.player) fault = 'has the same player twice';
        if (fault) faults.add(`match "${id}" ${fault}, it is left below the table`);
        return !fault;
    });
}

/** Those with a cell: both sides name a player. */
function readMeetings(matches: readonly WrittenMatch[], players: readonly Player[]): readonly Meeting[] {
    const byId = new Map(players.map((player) => [player.id, player]));
    return matches.flatMap(({ element, sides, isDraw }): Meeting[] => {
        const [first, second] = sides;
        const home = byId.get(first?.player ?? '');
        const away = byId.get(second?.player ?? '');
        if (!first || !second || !home || !away) return [];
        const winner = first.won ? home : second.won ? away : undefined;
        const played = [first.element.dataset.played, second.element.dataset.played] as const;
        return [{ element, players: [home, away], scores: [first.score, second.score], played, winner, isDraw }];
    });
}

function readWorth(root: HTMLElement, faults: Set<string>): readonly [number, number, number] | undefined {
    const written = root.getAttribute('points');
    if (written === null) return undefined;
    const worth = written.trim().split(/\s+/).map(Number);
    if (worth.length === 3 && worth.every(Number.isFinite)) return worth as [number, number, number];
    faults.add(`points="${written}" does not hold three numbers, it is ignored`);
    return undefined;
}

/** What each player has from the matches that are over. */
function count(players: readonly Player[], matches: readonly WrittenMatch[], worth: readonly [number, number, number] | undefined): ReadonlyMap<string, Tally> {
    const tallies = new Map(players.map(({ id }) => [id, { played: 0, won: 0, drawn: 0, lost: 0, points: 0 }]));
    for (const { sides, isDraw } of matches) {
        if (!isDraw && !sides.some(({ won }) => won)) continue;
        for (const { player = '', won } of sides) {
            const tally = tallies.get(player);
            if (!tally) continue;
            tally.played++;
            if (isDraw) tally.drawn++;
            else if (won) tally.won++;
            else tally.lost++;
        }
    }
    // Rounded, or 0.1 three times would not equal 0.3.
    if (worth) for (const tally of tallies.values()) tally.points = Math.round((tally.won * worth[0] + tally.drawn * worth[1] + tally.lost * worth[2]) * 1e6) / 1e6;
    return tallies;
}

/** The ranking the results give: by points when they are worth some, else by wins, then losses. */
export function rank(players: readonly Player[], matches: readonly WrittenMatch[], worth: readonly [number, number, number] | undefined): Pick<Pool, 'columns' | 'standings'> {
    const counted = count(players, matches, worth);
    const tallies = players.map((player) => ({ player, ...(counted.get(player.id) as Tally) }));
    type Entry = (typeof tallies)[number];
    const compare = (a: Entry, b: Entry): number => (worth ? b.points - a.points : b.won - a.won || a.lost - b.lost);
    const figures: readonly Figure[] = worth ? ['played', 'won', 'drawn', 'lost', 'points'] : ['played', 'won', 'drawn', 'lost'];
    const ordered = tallies.toSorted(compare);
    return {
        columns: figures.map((figure) => ({ figure, heading: figure, part: figure })),
        standings: ordered.map((tally) => ({
            player: tally.player,
            rank: ordered.findIndex((other) => compare(other, tally) === 0) + 1,
            figures: figures.map((figure) => String(tally[figure])),
        })),
    };
}

/** The site's own ranking, in the order of its list; who only the matches name comes after, without rank. */
function asWritten(players: readonly Player[], ranked: Lists['ranked']): Pick<Pool, 'columns' | 'standings'> {
    const stats = new Map([...ranked].map(([id, entry]) => [id, readStats(entry)]));
    const headings = [...new Set([...stats.values()].flatMap((own) => [...own.keys()]))];
    const partOf = (heading: string): string => [...stats.values()].map((own) => own.get(heading)?.part.value).find(Boolean) ?? '';
    let place = 0;
    return {
        columns: headings.map((heading) => ({ heading, part: partOf(heading) })),
        standings: players.map((player) => {
            const value = ranked.get(player.id)?.getAttribute('value') ?? '';
            if (ranked.has(player.id)) place = /^\d+$/.test(value) ? Number(value) : place + 1;
            return {
                player,
                rank: ranked.has(player.id) ? place : undefined,
                figures: headings.map((heading) => stats.get(player.id)?.get(heading) ?? ''),
            };
        }),
    };
}

/** Never compared, never counted. */
function readStats(entry: HTMLElement): ReadonlyMap<string, HTMLElement> {
    return new Map([...entry.querySelectorAll<HTMLElement>('[data-stat]')].map((element) => [element.dataset.stat ?? '', element]));
}
