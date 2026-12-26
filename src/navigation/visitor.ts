import { away, type Parts } from '../components/frame.ts';
import type { Match } from '../reading/page.ts';
import type { Groups } from './groups.ts';
import type { GroupOf, Screen } from './screen.ts';
import { CLOSE } from './scroll.ts';

/** Where the visitor is. */
interface Anchor {
    /** The first match on screen once the scroll has arrived, by its identifier: a page may replace every element at once. */
    readonly id: string | undefined;
    /** Its place from top to bottom, for the day that match leaves the page. */
    readonly index: number;
    /** How far the scroll is from its group: a gesture is under way, or the visitor reads below the view. */
    readonly offset: number;
    /** The side of the bracket: it may have no match yet. */
    readonly section: string | undefined;
    /** The first round on screen on that side: a page may add or remove the rounds before it. */
    readonly rank: number;
}

interface Answers {
    readonly screen: () => Screen;
    readonly groupOf: GroupOf;
    readonly sides: () => readonly { readonly section: string | undefined }[];
    /** Both sides show. */
    readonly together: () => boolean;
    readonly moving: () => boolean;
}

/** Keeps where the visitor is, through redraws, and finds the matches around that place. */
export class Visitor {
    readonly #parts: Parts;
    readonly #groups: Groups;
    readonly #answers: Answers;
    #anchor: Anchor = { id: undefined, index: 0, offset: 0, section: undefined, rank: 0 };

    constructor(parts: Parts, groups: Groups, answers: Answers) {
        this.#parts = parts;
        this.#groups = groups;
        this.#answers = answers;
    }

    get id(): string | undefined {
        return this.#anchor.id;
    }

    get section(): string | undefined {
        return this.#anchor.section;
    }

    get rank(): number {
        return this.#anchor.rank;
    }

    get offset(): number {
        return this.#anchor.offset;
    }

    turnTo(section: string | undefined): void {
        this.#anchor = { ...this.#anchor, section };
    }

    /** Their side has left the page, or was never there. */
    reset(section: string | undefined): void {
        this.#anchor = { ...this.#anchor, section, rank: 0 };
    }

    remember(): void {
        if (this.#answers.moving()) return;
        const { goal, position } = this.#groups.scroll;
        const here = this.#answers.sides()[this.#groups.sideAt(goal)];
        const side = here ? here.section : this.#anchor.section; // with both on screen, the one the visitor came from
        const matches = this.#onScreen((section) => section === side);
        if (matches[0]?.isConnected === false || !this.#parts.host.clientWidth) return; // replaced or closed, they no longer say where the visitor is
        if (this.#groups.isOutdated()) return;
        const { rounds, first } = this.#answers.screen();
        const rank = rounds.find(({ column, section }) => column === first && section === side)?.rank ?? this.#anchor.rank;
        if (!matches[0]) {
            this.#anchor = { ...this.#anchor, offset: 0, section: side, rank };
            return;
        }
        const { bottom } = this.#parts.head.getBoundingClientRect();
        const index = Math.max(
            0,
            matches.findIndex((element) => element.getBoundingClientRect().top + position - goal > bottom - CLOSE),
        );
        const element = matches[index];
        const id = element?.dataset.match;
        this.#anchor = { id, index, offset: goal - this.stepOf(element), section: side, rank };
    }

    /** The match the visitor was on; the one its winner plays when its round has passed; the one now in its place when it has left the page. */
    find(id: string | undefined): HTMLElement | undefined {
        const { first } = this.#answers.screen();
        let match = this.named(id);
        while (match && match.column < first) match = match.next;
        const isHere = (section: string | undefined): boolean => this.#answers.together() || section === this.#anchor.section;
        if (match && !match.element.hidden && isHere(match.round.section)) return match.element;
        const others = this.#onScreen(isHere);
        return others[Math.min(this.#anchor.index, others.length - 1)];
    }

    /** The matches of the rounds on screen, from top to bottom. */
    #onScreen(isHere: (section: string | undefined) => boolean = () => true): HTMLElement[] {
        const { matches, first, count } = this.#answers.screen();
        return matches
            .filter(({ column, element, round }) => column >= first && column < first + count && !element.hidden && isHere(round.section))
            .map(({ element }) => ({ element, top: element.getBoundingClientRect().top }))
            .sort((a, b) => a.top - b.top)
            .map(({ element }) => element);
    }

    named(id: string | undefined): Match | undefined {
        return this.#answers.screen().matches.find(({ element }) => element.dataset.match === id);
    }

    sideOf(element: HTMLElement | undefined): string | undefined {
        return this.named(element?.dataset.match)?.round.section;
    }

    nearest(x: number, y: number): HTMLElement | undefined {
        return this.#onScreen().sort((a, b) => away(a, { x, y }) - away(b, { x, y }))[0];
    }

    /** Where the scroll rests on the group of this match; on the first one of the visitor's side when it has none. */
    stepOf(element: HTMLElement | undefined): number {
        const [side, group] = element ? this.#answers.groupOf(element) : [this.#answers.sides().findIndex(({ section }) => section === this.#anchor.section), 0];
        return this.#groups.stepOf(side, group);
    }
}
