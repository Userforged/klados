import { named } from '../accessibility/names.ts';
import type { Parts } from './frame.ts';

export type Way = 'left' | 'right' | 'up' | 'down';

export type Zoom = 'in' | 'out' | 'min' | 'max';

const BLOCKS = ['hide-zoom-buttons', 'hide-move-buttons', 'hide-arrows'] as const;
type Block = (typeof BLOCKS)[number];

/** The attributes by which a page hides blocks. */
export const HIDING: readonly string[] = [...BLOCKS, 'hide-controls'];

/** Whether the page hides this block, alone or with all the others. */
export const isHidden = (host: Element, block: Block): boolean => host.hasAttribute(block) || host.hasAttribute('hide-controls');

// `:is(button)`, not `button`: minify.js knows a sheet by a first line that opens with a dot or a colon.
export const css: string = `
:is(button) {
    padding: 0;
    border: 0;
    font: inherit;
    color: inherit;
    background: none;
    cursor: pointer;
}
[aria-disabled=true] { cursor: default }
[hidden], [part=zoom]:not(:has(> :not([hidden]))) { display: none !important }
`;

/** What a look adds before the frame, and after it. */
export interface Around {
    readonly above?: string;
    readonly below?: string;
}

interface Answer<W> {
    readonly take: (way: W) => void;
    readonly leadsNowhere: (way: W) => boolean;
}

interface Answers {
    readonly zoom: Answer<Zoom>;
    readonly move: Answer<Way>;
}

interface Button {
    readonly button: HTMLElement;
    readonly way: string;
    readonly block: Block;
    readonly name: string | null;
    readonly leadsNowhere: () => boolean;
}

/** Where buttons stand: around the frame of the view that wears them. */
type Room = Pick<Parts, 'host' | 'frame' | 'down'>;

/** Wires the buttons a look brings: their action, their name in the language of the page, and whether they lead somewhere. */
export class Buttons {
    readonly #parts: Room;
    readonly #buttons: readonly Button[];
    /** The words a look shows on its buttons, `<span data-label="losers">Losers</span>`, and the attribute by which a page puts its own. */
    readonly #words: readonly { readonly word: HTMLElement; readonly name: string; readonly own: string | null }[];

    constructor(parts: Room, { above = '', below = '' }: Around, answers: Answers) {
        this.#parts = parts;
        const { frame } = parts;
        frame.insertAdjacentHTML('beforebegin', above);
        frame.insertAdjacentHTML('afterend', below);
        const buttons = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-zoom], [data-move]');
        this.#buttons = [...buttons].map((button) => {
            const { zoom, move } = button.dataset;
            return zoom ? wire(button, 'hide-zoom-buttons', zoom as Zoom, answers.zoom) : wire(button, 'hide-move-buttons', move as Way, answers.move);
        });
        const words = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-label]');
        this.#words = [...words].map((word) => ({ word, name: word.dataset.label ?? '', own: word.textContent }));
    }

    /** The names of the words a look shows. */
    get words(): readonly string[] {
        return this.#words.map(({ name }) => name);
    }

    /** Hides the blocks the page asks to. Before the view is measured: the room they leave goes to the frame. */
    offer(): void {
        for (const { button, block } of this.#buttons) {
            const hidden = isHidden(this.#parts.host, block);
            if (button.hidden === hidden) continue;
            if (hidden && button.matches(':focus')) this.#parts.down.focus({ preventScroll: true });
            button.hidden = hidden;
        }
    }

    /** Whether each way leads nowhere. Not `disabled`, which would drop the keyboard's focus in the middle of a series. */
    update(): void {
        for (const { button, leadsNowhere } of this.#buttons) {
            const nowhere = leadsNowhere();
            button.ariaDisabled = `${nowhere}`;
            button.part.toggle('disabled', nowhere); // `::part()` takes no attribute selector
        }
    }

    rename(): void {
        for (const { button, way, name } of this.#buttons) button.ariaLabel = named(this.#parts.host, way, name);
        for (const { word, name, own } of this.#words) word.textContent = named(this.#parts.host, name, own);
    }
}

function wire<W extends string>(button: HTMLElement, block: Block, way: W, { take, leadsNowhere }: Answer<W>): Button {
    button.part.add('button', way);
    button.addEventListener('click', () => take(way));
    return { button, way, block, name: button.ariaLabel, leadsNowhere: () => leadsNowhere(way) };
}
