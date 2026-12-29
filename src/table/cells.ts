import { styled } from '../element.ts';
import { keyed } from './element.ts';

const css = `
.won { background: var(--klados-cell-win, light-dark(#cfeeda, #1d4a30)) }
.lost { background: var(--klados-cell-loss, light-dark(#f9dcdc, #54272a)) }
.drawn { background: var(--klados-cell-draw, light-dark(#f3ecc8, #494120)) }
.open::before {
    content: "";
    justify-self: center;
    inline-size: .5rem;
    block-size: .5rem;
    border: 1px solid color-mix(in srgb, CanvasText 45%, transparent);
    border-radius: 50%;
}
`;

/** The colours of a result, and the ring of a match to play. */
export const cellSheet: CSSStyleSheet = globalThis.CSSStyleSheet && styled(css);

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
