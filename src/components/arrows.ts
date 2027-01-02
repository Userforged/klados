import { named } from '../accessibility/names.ts';
import { isHidden } from './buttons.ts';
import { EDGE, type Parts } from './frame.ts';

/* .previous, .next: one line high, by the look. A name that does not hold beside the arrow goes to the next line, which is cut. */
export const css: string = `
.back, .forward, .previous, .next { position: relative !important; align-self: center !important; margin: -99px 0 !important } /* no row grows for them, wherever the last view left them */
.back, .previous { inset: auto !important; inset-inline-end: 100% !important; justify-self: end !important }
.forward, .next { inset: auto !important; inset-inline-start: 100% !important; justify-self: start !important }
.frame:dir(rtl) :is(.back, .forward, .previous, .next) svg { scale: -1 1 } /* a look draws them from left to right, with transform only: this turns the whole */
.moving :is(.back, .forward, .previous, .next) { opacity: 0 !important; pointer-events: none !important }
.previous, .next {
    --_arrow: min(${EDGE}px, var(--_gap));
    display: flex;
    flex-wrap: wrap;
    align-content: start;
    inline-size: max-content;
    max-inline-size: var(--_arrow);
    overflow: hidden;
    white-space: nowrap;
    pointer-events: none; /* where its name does not hold, the link is wider than what shows */
}
.previous { flex-direction: row-reverse }
.shared { --_arrow: min(${EDGE}px, var(--_gap) / 2) }
.clear { --_arrow: ${EDGE}px; max-inline-size: calc(var(--_edge) / var(--_scale) + var(--_free) * (var(--_width) + var(--_gap))) }
.frame:not(.moving) {
    :is(.previous, .next) > * { pointer-events: auto }
    > .across:has(.previous.clear) { --_start: 0px }
    > .across:has(.next.clear) { --_end: 0px }
}
`;

export interface Drawn {
    readonly back: string;
    readonly forward: string;
    /** In a link of the page to another phase: what stands before its name, `--_arrow` wide. */
    readonly previous: string;
    readonly next: string;
    /** How far from the box a line begins or ends, in pixels, to leave them room. */
    readonly reach: number;
}

interface Beside {
    /** The match it stands beside, and the number of the player, or the place reached in that match. */
    readonly match: string;
    readonly number: number;
    /** That player, or that match: a screen reader says it after the name of the arrow. */
    readonly beside: Element;
    /** Where that match is, and how far from its middle the arrow stands. */
    readonly area: string;
    readonly shift: number;
}

/** Towards a match off screen. */
interface Move extends Beside {
    readonly way: 'back' | 'forward';
    readonly link?: undefined;
}

/** Towards another phase, by a link of the page. */
interface Exit extends Beside {
    readonly way: 'previous' | 'next';
    readonly link: HTMLElement;
    /** How many empty columns its name may cross to the edge of the view. None when matches may stand there. */
    readonly free: number | undefined;
    /** Another one stands in the same gap between two rounds, at the same height. */
    readonly isShared: boolean;
}

export type Arrow = Move | Exit;

interface Answers {
    readonly shown: () => readonly Arrow[];
    readonly follow: (arrow: Move) => void;
}

/** The arrows of a look beside the matches: where they stand, their name, which one the keyboard is on. */
export class Arrows {
    readonly #parts: Parts;
    readonly #html: Drawn | undefined;
    readonly #answers: Answers;
    #arrows: readonly { readonly button: HTMLElement; readonly arrow: Arrow }[] = [];
    /** A large bracket has dozens of arrows: the Tab key stops on those in sight only. */
    #sight: IntersectionObserver | undefined;

    constructor(parts: Parts, html: Drawn | undefined, answers: Answers) {
        this.#parts = parts;
        this.#html = html;
        this.#answers = answers;
    }

    get #hidden(): boolean {
        return isHidden(this.#parts.host, 'hide-arrows');
    }

    get reach(): number {
        return this.#hidden ? 0 : (this.#html?.reach ?? 0);
    }

    /** One per player towards the round before, with their number: two players not known yet read the same. One per match towards the next. One per link of the page, whatever the site hides. The keyboard stays on its arrow, or goes on to that of the match just reached. */
    point(reached: string | undefined): void {
        if (!this.#html) return;
        const html = this.#html;
        const { board, down } = this.#parts;
        const old = this.#arrows;
        this.#sight?.disconnect();
        const sight = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) (target as HTMLElement).tabIndex = isIntersecting ? 0 : -1;
            },
            { root: down, rootMargin: `-${down.style.scrollPaddingBlockStart} 0px 0px` }, // under the titles, an arrow is out of sight
        );
        this.#sight = sight;
        const shown = this.#answers.shown().filter(({ link }) => link || !this.#hidden);
        this.#arrows = shown.map((arrow) => {
            const { way, number, beside, area, shift } = arrow;
            if (arrow.link) board.append(copied(arrow.link, html[way]));
            else board.insertAdjacentHTML('beforeend', html[way]);
            const button = board.lastElementChild as HTMLElement;
            button.classList.add(way);
            button.part.add(way);
            button.style.cssText = `grid-area: ${area} !important; translate: 0 ${shift}px !important`; // else a `::part()` rule of the site wins
            if (!arrow.link) {
                button.part.add('arrow');
                button.addEventListener('click', () => this.#answers.follow(arrow));
                button.ariaLabel = `${named(this.#parts.host, way, button.ariaLabel)}${way === 'back' ? ` ${number}` : ''}`;
            } else if (arrow.free !== undefined) {
                button.classList.add('clear');
                button.style.setProperty('--_free', `${arrow.free}`);
            } else if (arrow.isShared) button.classList.add('shared');
            button.ariaLabelledByElements = [button, beside];
            sight.observe(button);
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

/** A link of the page, its name after the arrow. The name also goes where it is heard and pointed at, whatever shows of it. */
function copied(link: HTMLElement, arrow: string): HTMLElement {
    const copy = link.cloneNode() as HTMLElement;
    const name = link.textContent.trim();
    copy.className = '';
    copy.removeAttribute('dir'); // it stands on the side of the bracket, whatever its name reads
    copy.innerHTML = `${arrow}<span part="label" dir="auto"></span>`;
    (copy.lastElementChild as HTMLElement).textContent = name;
    copy.ariaLabel ||= name;
    copy.title ||= name;
    return copy;
}
