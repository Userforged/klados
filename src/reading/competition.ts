/** A side of a match, as the page writes it. */
export interface WrittenSide {
    readonly element: HTMLElement;
    readonly player: string | undefined;
    readonly origin: { readonly match: string; readonly lost: boolean } | undefined;
    readonly score: string;
    readonly won: boolean;
}

export interface WrittenMatch {
    readonly element: HTMLElement;
    readonly id: string;
    readonly round: WrittenRound | undefined;
    readonly sides: readonly WrittenSide[];
    readonly isDraw: boolean;
}

export interface WrittenRound {
    readonly element: HTMLElement;
    readonly rank: string;
    readonly section: string | undefined;
    /** What stands above its matches; without a match yet, all it says. */
    readonly title: HTMLElement | undefined;
}

export interface Competition {
    readonly rounds: readonly WrittenRound[];
    readonly matches: readonly WrittenMatch[];
}

export const HEADINGS = 'h1, h2, h3, h4, h5, h6';
export const TITLES: string = `legend, ${HEADINGS}`;
/** The attributes a reading depends on. */
export const READ: readonly string[] = [
    'data-round',
    'data-section',
    'data-match',
    'data-draw',
    'data-player',
    'data-winner-of',
    'data-loser-of',
    'data-winner',
    'data-score',
    'data-place',
];
const NAMED = '[data-player], [data-winner-of], [data-loser-of]';
const TITLE = `:is(${TITLES}):not([data-match], [data-match] *)`;

/** The rounds and matches of a tag, nothing judged: each view says what it cannot use. */
export function readCompetition(root: HTMLElement): Competition {
    const rounds = new Map<Element, WrittenRound>();
    for (const element of root.querySelectorAll<HTMLElement>('[data-round]')) {
        const { round: rank = '', section } = element.dataset;
        const title = element.querySelector('[data-match]') ? element.querySelector<HTMLElement>(TITLE) : element;
        rounds.set(element, { element, rank, section, title: title ?? undefined });
    }
    const matches = [...root.querySelectorAll<HTMLElement>('[data-match]')].map((element) => readMatch(element, rounds));
    return { rounds: [...rounds.values()], matches };
}

function readMatch(element: HTMLElement, rounds: ReadonlyMap<Element, WrittenRound>): WrittenMatch {
    const list = element.querySelector(NAMED)?.parentElement ?? element.querySelector('ul, ol');
    const own = ([...(list?.children ?? [])] as HTMLElement[]).filter((side) => !side.hasAttribute('data-place'));
    const isDraw = 'draw' in element.dataset;
    const winners = own.filter((side) => 'winner' in side.dataset);
    const winner = !isDraw && winners.length === 1 ? winners[0] : undefined;
    const holder = element.closest('[data-round]');
    return {
        element,
        id: element.dataset.match ?? '',
        round: holder ? rounds.get(holder) : undefined,
        sides: own.map((side) => readSide(side, side === winner)),
        isDraw,
    };
}

function readSide(element: HTMLElement, won: boolean): WrittenSide {
    const { player, winnerOf, loserOf } = element.dataset;
    let origin: WrittenSide['origin'];
    if (winnerOf) origin = { match: winnerOf, lost: false };
    else if (loserOf) origin = { match: loserOf, lost: true };
    return { element, player: player || undefined, origin, score: element.querySelector(':scope > [data-score]')?.textContent.trim() ?? '', won };
}
