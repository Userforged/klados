import { isHidden } from '../../components/buttons.ts';
import { element } from '../element.ts';
import type { Form, Word } from '../words.ts';

/** What of a round shows. Pages count from 0. */
export interface Paged {
    readonly page: number;
    readonly size: number;
    /** The sizes the page offers, `size` included. */
    readonly sizes: readonly number[];
    readonly total: number;
}

export interface Turns {
    readonly turn: (step: -1 | 1) => void;
    readonly resize: (size: number) => void;
}

export const look = `
.pager { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; font-size: .875rem; line-height: 1.2 }
.pager .shown { margin: 0 }
.sizes, .turns { display: flex; align-items: center }
.sizes > span { margin-inline-end: .5rem }
.sizes { margin-inline-start: auto }
.turns { gap: .5rem }
.sizes[hidden] + .turns { margin-inline-start: auto }
.pager button { min-inline-size: 44px; min-block-size: 44px; border-radius: 6px; padding: .25rem .75rem }
.pager button:not([aria-disabled=true]):hover { background: color-mix(in srgb, currentColor 7%, transparent) }
.pager button:focus-visible { outline: 2px solid; outline-offset: -2px }
.pager [aria-current] { font-weight: 700; text-decoration: underline; text-underline-offset: .3em }
.pager [aria-disabled=true] { opacity: .3 }
`;

/** The row under a round shown page by page: which matches, how many at a time, the page before and the one after. */
export class Pager {
    readonly element: HTMLElement = element('nav', 'pager');
    readonly #host: Element;
    readonly #word: (word: Word, form: Form) => string;
    readonly #resize: (size: number) => void;
    readonly #shown: HTMLElement = element('p', 'shown');
    readonly #sizes: HTMLElement = element('div', 'sizes');
    readonly #up: HTMLButtonElement;
    readonly #down: HTMLButtonElement;

    constructor(host: Element, word: (word: Word, form: Form) => string, { turn, resize }: Turns) {
        this.#host = host;
        this.#word = word;
        this.#resize = resize;
        this.#up = button('up', () => turn(-1));
        this.#down = button('down', () => turn(1));
        this.#shown.role = 'status';
        this.#shown.part.add('shown');
        this.#sizes.role = 'group';
        this.#sizes.part.add('sizes');
        this.element.part.add('pager');
        this.element.append(this.#shown, this.#sizes, element('div', 'turns', this.#up, this.#down));
    }

    /** Without anything to turn, the row leaves. */
    show(paged: Paged | undefined): void {
        this.element.hidden = !paged || this.#host.hasAttribute('hide-controls');
        if (!paged) return;
        const { page, size, sizes, total } = paged;
        this.element.ariaLabel = this.#word('pages', 'label');
        const first = page * size;
        const range = `${first + 1}–${Math.min(first + size, total)} ${this.#word('pages', 'short')} ${total}`;
        if (this.#shown.textContent !== range) this.#shown.textContent = range; // or a screen reader says it again
        this.#offer(sizes, size);
        for (const [turner, way, isEnd] of [
            [this.#up, 'up', !page],
            [this.#down, 'down', first + size >= total],
        ] as const) {
            turner.textContent = this.#word(way, 'short');
            turner.ariaLabel = this.#word(way, 'label');
            turner.hidden = isHidden(this.#host, 'hide-move-buttons');
            turner.ariaDisabled = `${isEnd}`; // not `disabled`, which drops the focus
            turner.part.toggle('disabled', isEnd);
        }
    }

    /** The buttons stay the same as long as the sizes do, or they would drop the focus. */
    #offer(sizes: readonly number[], size: number): void {
        this.#sizes.hidden = sizes.length < 2;
        this.#sizes.ariaLabel = this.#word('size', 'label');
        let buttons = [...this.#sizes.querySelectorAll('button')];
        if (buttons.map((one) => one.textContent).join() !== sizes.join()) {
            buttons = sizes.map((own) => {
                const one = button('size', () => this.#resize(own));
                one.textContent = `${own}`;
                return one;
            });
            this.#sizes.replaceChildren(element('span'), ...buttons);
        }
        const [word] = this.#sizes.children;
        if (word) word.textContent = this.#word('size', 'short');
        for (const [index, one] of buttons.entries()) {
            const isCurrent = sizes[index] === size;
            one.ariaCurrent = isCurrent ? 'true' : null;
            one.part.toggle('current', isCurrent);
        }
    }
}

export function button(part: string, press: () => void): HTMLButtonElement {
    const made = element('button');
    made.type = 'button';
    made.part.add('button', part);
    made.addEventListener('click', press);
    return made;
}
