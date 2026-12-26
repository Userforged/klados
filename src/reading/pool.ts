const FIGURES = ['place', 'played', 'won', 'drawn', 'lost', 'for', 'against', 'difference', 'points'] as const;

export type Figure = (typeof FIGURES)[number];

export interface Player {
    readonly element: HTMLElement;
    readonly id: string;
    readonly name: HTMLElement;
    readonly short: string | undefined;
    /** As the page writes them, in its order. */
    readonly figures: ReadonlyMap<Figure, string>;
    /** Who goes through, by the name of their group: '' when the page gives it none. */
    readonly group: string | undefined;
}

export interface Meeting {
    readonly element: HTMLElement;
    /** In the order of the page: the first one is at home. */
    readonly players: readonly [Player, Player];
    readonly scores: readonly [string, string];
    readonly winner: Player | undefined;
    readonly isDraw: boolean;
}

export interface Pool {
    readonly players: readonly Player[];
    readonly meetings: readonly Meeting[];
}

/** Reads a round robin as it is written. What it cannot use, it leaves out, and says so in `faults`. */
export function readPool(root: HTMLElement, faults: Set<string>): Pool {
    const players = readPlayers(root, faults);
    const meetings = readMeetings(root, players, faults);
    return { players: [...players.values()], meetings };
}

function readPlayers(root: HTMLElement, faults: Set<string>): ReadonlyMap<string, Player> {
    const players = new Map<string, Player>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-player]:not([data-match], [data-match] *)')) {
        const { player: id = '', qualified: group } = element.dataset;
        if (players.has(id)) {
            faults.add(`player "${id}" is there twice, the second one is left below the table`);
            continue;
        }
        const name = element.querySelector<HTMLElement>('[data-name]') ?? element;
        players.set(id, { element, id, name, short: name.dataset.short || undefined, figures: readFigures(element), group });
    }
    return players;
}

function readFigures(player: HTMLElement): ReadonlyMap<Figure, string> {
    const figures = new Map<Figure, string>();
    for (const element of player.querySelectorAll<HTMLElement>('[data-figure]')) {
        const figure = FIGURES.find((known) => known === element.dataset.figure);
        const value = element.textContent.trim();
        if (figure && value) figures.set(figure, value);
    }
    return figures;
}

function readMeetings(root: HTMLElement, players: ReadonlyMap<string, Player>, faults: Set<string>): Meeting[] {
    const meetings: Meeting[] = [];
    const seen = new Set<string>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-match]')) {
        const { match = '' } = element.dataset;
        if (seen.has(match)) faults.add(`match "${match}" is there twice, both are kept`);
        seen.add(match);
        const meeting = readMeeting(element, players);
        if (typeof meeting === 'string') faults.add(`match "${match}" ${meeting}, it is left below the table`);
        else meetings.push(meeting);
    }
    return meetings;
}

/** The match, or what is wrong with it. */
function readMeeting(element: HTMLElement, players: ReadonlyMap<string, Player>): Meeting | string {
    const [first, second, ...others] = element.querySelectorAll<HTMLElement>('[data-player]');
    if (!first || !second || others.length) return 'does not have two sides that name a player';
    const home = players.get(first.dataset.player ?? '');
    const away = players.get(second.dataset.player ?? '');
    if (!home || !away) return 'names a player who is not in the list';
    if (home === away) return 'has the same player twice';
    const isDraw = 'draw' in element.dataset;
    const winner = 'winner' in first.dataset ? home : 'winner' in second.dataset ? away : undefined;
    return { element, players: [home, away], scores: [score(first), score(second)], winner: isDraw ? undefined : winner, isDraw };
}

/** Read as text: never compared, never counted. */
function score(side: Element): string {
    return side.querySelector('[data-place="right"]')?.textContent.trim() ?? '';
}
