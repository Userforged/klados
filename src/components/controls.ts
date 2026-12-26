import type { Parts } from './parts.ts';

export type Way = 'left' | 'right' | 'up' | 'down';

/** What the view can do for whoever asks: a button of the look, or the page. */
export type Go = 'in' | 'out' | Way;

export interface Chrome {
    readonly above?: string;
    readonly below?: string;
    readonly arrows?: { readonly back: string; readonly forward: string };
}

const NAMED = ['in', 'out', 'left', 'right', 'up', 'down', 'back', 'forward'] as const;
const label = (name: string): string => `label-${name}`;

/** An arrow beside a match, towards one off screen. */
export interface Arrow {
    readonly way: 'back' | 'forward';
    /** The match it stands beside, and the number of the player, or the place reached in that match. */
    readonly match: string;
    readonly number: number;
    /** That player, or that match: a screen reader says it after the name of the arrow. */
    readonly beside: Element;
    /** Where that match is, and how far from its middle the arrow stands. */
    readonly area: string;
    readonly shift: number;
}

interface Answers {
    readonly go: (way: Go) => void;
    readonly follow: (arrow: Arrow) => void;
    readonly arrows: () => readonly Arrow[];
}

/** Wires the buttons a look brings: their action, their name in the language of the page, and whether they lead somewhere. */
export class Controls {
    readonly #parts: Parts;
    readonly #html: Chrome['arrows'];
    readonly #answers: Answers;
    readonly #buttons: readonly { readonly button: HTMLElement; readonly way: string; readonly name: string | null }[];
    #arrows: readonly { readonly button: HTMLElement; readonly arrow: Arrow }[] = [];
    /** A large bracket has dozens of arrows: the Tab key stops on those in sight only. */
    readonly #sight: IntersectionObserver;
    /** The words a look shows on its buttons, `<span data-label="losers">Losers</span>`, and the attribute by which a page puts its own. */
    readonly #words: readonly { readonly word: HTMLElement; readonly name: string; readonly own: string | null }[];

    constructor(parts: Parts, { above = '', below = '', arrows }: Chrome, answers: Answers) {
        this.#parts = parts;
        this.#html = arrows;
        this.#answers = answers;
        const { frame, down } = parts;
        frame.insertAdjacentHTML('beforebegin', above);
        frame.insertAdjacentHTML('afterend', below);
        const buttons = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-go]');
        this.#buttons = [...buttons].map((button) => ({ button, way: button.dataset.go ?? '', name: button.ariaLabel }));
        for (const { button, way } of this.#buttons) button.addEventListener('click', () => answers.go(way as Go));
        const words = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-label]');
        this.#words = [...words].map((word) => ({ word, name: word.dataset.label ?? '', own: word.textContent }));
        this.#sight = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) (target as HTMLElement).tabIndex = isIntersecting ? 0 : -1;
            },
            { root: down },
        );
    }

    /** The attributes by which a page names the buttons. */
    get labels(): readonly string[] {
        return [...NAMED, ...this.#words.map(({ name }) => name)].map(label);
    }

    /** Whether each way leads nowhere. Not `disabled`, which would drop the keyboard's focus in the middle of a series. */
    update(leadsNowhere: (way: Go) => boolean): void {
        for (const { button, way } of this.#buttons) button.ariaDisabled = `${leadsNowhere(way as Go)}`;
    }

    /** In the language of the page. */
    rename(): void {
        for (const { button, way, name } of this.#buttons) button.ariaLabel = this.#name(way, name);
        for (const { word, name, own } of this.#words) word.textContent = this.#name(name, own);
    }

    /** One per player on the left, with their number: two players not known yet read the same. One per match on the right. The keyboard stays on its arrow, or goes on to that of the match just reached. */
    point(reached: string | undefined): void {
        if (!this.#html) return;
        const html = this.#html;
        const { board, down } = this.#parts;
        const old = this.#arrows;
        this.#sight.disconnect();
        this.#arrows = this.#answers.arrows().map((arrow) => {
            const { way, number, beside, area, shift } = arrow;
            board.insertAdjacentHTML('beforeend', html[way]);
            const button = board.lastElementChild as HTMLElement;
            button.classList.add(way);
            button.style.cssText = `grid-area: ${area}; translate: 0 ${shift}px`;
            button.addEventListener('click', () => this.#answers.follow(arrow));
            button.ariaLabel = `${this.#name(way, button.ariaLabel)}${way === 'back' ? ` ${number}` : ''}`;
            button.ariaLabelledByElements = [button, beside];
            this.#sight.observe(button);
            return { button, arrow };
        });
        const held = old.find(({ button }) => button.matches(':focus'))?.arrow;
        if (held) {
            const same = this.#arrows.filter(({ arrow }) => arrow.way === held.way);
            const next = same.find(({ arrow }) => arrow.match === held.match && arrow.number === held.number) ?? same.find(({ arrow }) => arrow.match === reached);
            (next?.button ?? down).focus({ preventScroll: true });
        }
        for (const { button } of old) button.remove();
    }

    #name(name: string, own: string | null): string | null {
        return this.#parts.host.getAttribute(label(name)) ?? own;
    }
}
