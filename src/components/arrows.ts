import { named } from '../accessibility/names.ts';
import type { Parts } from './frame.ts';

export const css: string = `
.back, .forward { position: relative; align-self: center; margin-block: -99px } /* no row grows for them, wherever the last view left them */
.back { justify-self: start }
.forward { justify-self: end }
.moving :is(.back, .forward) { opacity: 0; pointer-events: none }
`;

export interface Drawn {
    readonly back: string;
    readonly forward: string;
}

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
    readonly shown: () => readonly Arrow[];
    readonly follow: (arrow: Arrow) => void;
}

/** The arrows of a look beside the matches: where they stand, their name, which one the keyboard is on. */
export class Arrows {
    readonly #parts: Parts;
    readonly #html: Drawn | undefined;
    readonly #answers: Answers;
    #arrows: readonly { readonly button: HTMLElement; readonly arrow: Arrow }[] = [];
    /** A large bracket has dozens of arrows: the Tab key stops on those in sight only. */
    readonly #sight: IntersectionObserver;

    constructor(parts: Parts, html: Drawn | undefined, answers: Answers) {
        this.#parts = parts;
        this.#html = html;
        this.#answers = answers;
        this.#sight = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) (target as HTMLElement).tabIndex = isIntersecting ? 0 : -1;
            },
            { root: parts.down },
        );
    }

    /** One per player on the left, with their number: two players not known yet read the same. One per match on the right. The keyboard stays on its arrow, or goes on to that of the match just reached. */
    point(reached: string | undefined): void {
        if (!this.#html) return;
        const html = this.#html;
        const { board, down } = this.#parts;
        const old = this.#arrows;
        this.#sight.disconnect();
        this.#arrows = this.#answers.shown().map((arrow) => {
            const { way, number, beside, area, shift } = arrow;
            board.insertAdjacentHTML('beforeend', html[way]);
            const button = board.lastElementChild as HTMLElement;
            button.classList.add(way);
            button.style.cssText = `grid-area: ${area}; translate: 0 ${shift}px`;
            button.addEventListener('click', () => this.#answers.follow(arrow));
            button.ariaLabel = `${named(this.#parts.host, way, button.ariaLabel)}${way === 'back' ? ` ${number}` : ''}`;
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
}
