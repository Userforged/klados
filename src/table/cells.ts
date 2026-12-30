import { styled } from '../element.ts';
import { element, keyed } from './element.ts';

const css = `
.won { background: var(--_site-won-cell-background, light-dark(#cfeeda, #1d4a30)) }
.lost { background: var(--_site-lost-cell-background, light-dark(#f9dcdc, #54272a)) }
.drawn { background: var(--_site-drawn-cell-background, light-dark(#f3ecc8, #494120)) }
.open::before {
    content: "";
    justify-self: center;
    inline-size: .5rem;
    block-size: .5rem;
    border: 1px solid color-mix(in srgb, CanvasText 45%, transparent);
    border-radius: 50%;
}
`;

/** The settings that this sheet reads. */
export const CELLS: readonly string[] = ['won-cell-background', 'drawn-cell-background', 'lost-cell-background'];

/** The colours of a result, and the ring of a match to play. */
export const cellSheet: CSSStyleSheet = globalThis.CSSStyleSheet && styled(css);

export type Result = 'won' | 'drawn' | 'lost';

/** Said to screen readers only. */
export const said = (words: string): HTMLElement => element('span', 'sr', ` ${words}`);

/** What stands between the two scores of a match: a dash, unless the site writes otherwise. */
export const separatorOf = (table: Element): string => table.getAttribute('score-separator') ?? '–';

/** The score of a side, open to the site's CSS when it won. */
export function scoreOf(score: string, hasWon: boolean): HTMLElement {
    const own = element('span', '', score);
    if (hasWon) own.part.add('winner');
    return own;
}

/** The result in a cell, open to the site's CSS, under the word of what its player played too: a colour, a character, a deck. */
export function showing(own: HTMLElement, result: Result | undefined, played: string | undefined): HTMLElement {
    own.setAttribute('part', ['result', result, played && `played ${played}`].filter(Boolean).join(' '));
    if (played) own.dataset.played = played;
    return own;
}

/** A match that is a link gives it to its cells. */
export function matchBox(match: HTMLElement, row: string): HTMLElement {
    if (!match.matches('a[href]')) return document.createElement('span');
    const link = match.cloneNode(false) as HTMLElement;
    link.removeAttribute('style'); // meant for the page's list
    keyed(link, 'match', match.dataset.match, row);
    return link;
}

export function filled(box: HTMLElement, className: string, ...content: readonly (Node | string)[]): HTMLElement {
    box.className = className;
    box.append(...content);
    return box;
}
