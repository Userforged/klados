import type { Way } from './gestures.ts';
import type { Parts } from './parts.ts';
import type { Theme } from './theme.ts';

/** What the drawing can do for whoever asks: a button of the theme, or the page. */
export type Go = 'in' | 'out' | Way;

const NAMED = ['in', 'out', 'left', 'right', 'up', 'down', 'back', 'forward'] as const;
const label = (way: (typeof NAMED)[number]): string => `label-${way}`;
/** The attributes by which a page names the buttons. */
export const LABELS: readonly string[] = NAMED.map(label);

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
    /** Whether that way leads somewhere. */
    readonly can: (way: Go) => boolean;
    readonly follow: (arrow: Arrow) => void;
    readonly arrows: () => readonly Arrow[];
}

/** Wires the buttons a theme brings: their action, their name in the language of the page, and whether they lead somewhere. */
export class Controls {
    readonly #parts: Parts;
    readonly #html: Theme['arrows'];
    readonly #answers: Answers;
    readonly #buttons: ReadonlyMap<HTMLElement, { readonly way: Go; readonly name: string | null }>;
    #arrows: ReadonlyMap<HTMLElement, Arrow> = new Map();
    /** A large bracket has dozens of arrows: the Tab key stops on those in sight only. */
    readonly #sight: IntersectionObserver;

    constructor(parts: Parts, { above = '', below = '', arrows }: Theme, answers: Answers) {
        this.#parts = parts;
        this.#html = arrows;
        this.#answers = answers;
        const { frame, down } = parts;
        frame.insertAdjacentHTML('beforebegin', above);
        frame.insertAdjacentHTML('afterend', below);
        const buttons = (frame.parentNode as ParentNode).querySelectorAll<HTMLElement>('[data-go]');
        this.#buttons = new Map([...buttons].map((button) => [button, { way: button.dataset.go as Go, name: button.ariaLabel }]));
        for (const [button, { way }] of this.#buttons) button.addEventListener('click', () => answers.go(way));
        this.#sight = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) (target as HTMLElement).tabIndex = isIntersecting ? 0 : -1;
            },
            { root: down },
        );
    }

    /** Not `disabled`, which would drop the keyboard's focus in the middle of a series. */
    update(): void {
        for (const [button, { way, name }] of this.#buttons) {
            button.ariaDisabled = `${!this.#answers.can(way)}`;
            button.ariaLabel = this.#name(way, name);
        }
    }

    /** One per player on the left, with their number: two players not known yet read the same. One per match on the right. The keyboard stays on its arrow, or goes on to that of the match just reached. */
    point(reached: string | undefined): void {
        if (!this.#html) return;
        const html = this.#html;
        const { board, down } = this.#parts;
        const old = this.#arrows;
        this.#sight.disconnect();
        this.#arrows = new Map(
            this.#answers.arrows().map((arrow) => {
                const { way, number, beside, area, shift } = arrow;
                board.insertAdjacentHTML('beforeend', html[way]);
                const button = board.lastElementChild as HTMLElement;
                button.classList.add(way);
                button.style.cssText = `grid-area: ${area}; translate: 0 ${shift}px`;
                button.addEventListener('click', () => this.#answers.follow(arrow));
                button.ariaLabel = `${this.#name(way, button.ariaLabel)}${way === 'back' ? ` ${number}` : ''}`;
                button.ariaLabelledByElements = [button, beside];
                this.#sight.observe(button);
                return [button, arrow];
            }),
        );
        const held = [...old].find(([button]) => button.matches(':focus'))?.[1];
        if (held) {
            const same = [...this.#arrows].filter(([, { way }]) => way === held.way);
            const [button = down] = same.find(([, { match, number }]) => match === held.match && number === held.number) ?? same.find(([, { match }]) => match === reached) ?? [];
            button.focus({ preventScroll: true });
        }
        for (const button of old.keys()) button.remove();
    }

    #name(way: Go | Arrow['way'], own: string | null): string | null {
        return this.#parts.host.getAttribute(label(way)) ?? own;
    }
}
