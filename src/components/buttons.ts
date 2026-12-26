import { named } from '../accessibility/names.ts';
import type { Parts } from './frame.ts';

export type Way = 'left' | 'right' | 'up' | 'down';

/** What the view can do for whoever asks: a button of the look, or the page. */
export type Go = 'in' | 'out' | Way;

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
`;

/** What a look adds before the frame, and after it. */
export interface Around {
    readonly above?: string;
    readonly below?: string;
}

interface Answers {
    readonly go: (way: Go) => void;
    readonly leadsNowhere: (way: Go) => boolean;
}

/** Wires the buttons a look brings: their action, their name in the language of the page, and whether they lead somewhere. */
export class Buttons {
    readonly #parts: Parts;
    readonly #answers: Answers;
    readonly #buttons: readonly { readonly button: HTMLElement; readonly way: string; readonly name: string | null }[];
    /** The words a look shows on its buttons, `<span data-label="losers">Losers</span>`, and the attribute by which a page puts its own. */
    readonly #words: readonly { readonly word: HTMLElement; readonly name: string; readonly own: string | null }[];

    constructor(parts: Parts, { above = '', below = '' }: Around, answers: Answers) {
        this.#parts = parts;
        this.#answers = answers;
        const { frame } = parts;
        frame.insertAdjacentHTML('beforebegin', above);
        frame.insertAdjacentHTML('afterend', below);
        const buttons = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-go]');
        this.#buttons = [...buttons].map((button) => ({ button, way: button.dataset.go ?? '', name: button.ariaLabel }));
        for (const { button, way } of this.#buttons) button.addEventListener('click', () => answers.go(way as Go));
        const words = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-label]');
        this.#words = [...words].map((word) => ({ word, name: word.dataset.label ?? '', own: word.textContent }));
    }

    /** The names of the words a look shows. */
    get words(): readonly string[] {
        return this.#words.map(({ name }) => name);
    }

    /** Whether each way leads nowhere. Not `disabled`, which would drop the keyboard's focus in the middle of a series. */
    update(): void {
        for (const { button, way } of this.#buttons) button.ariaDisabled = `${this.#answers.leadsNowhere(way as Go)}`;
    }

    rename(): void {
        for (const { button, way, name } of this.#buttons) button.ariaLabel = named(this.#parts.host, way, name);
        for (const { word, name, own } of this.#words) word.textContent = named(this.#parts.host, name, own);
    }
}
