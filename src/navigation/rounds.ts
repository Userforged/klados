import type { Way } from '../components/controls.ts';
import { marks, type Parts } from '../components/parts.ts';
import { SLACK } from '../components/sheet.ts';
import { Scroll } from './scroll.ts';
import { NOTHING, type Screen } from './zoom.ts';

interface Answers {
    readonly screen: () => Screen;
    /** A finger or a wheel is under way. */
    readonly held: () => boolean;
    /** A movement is under way. */
    readonly moving: () => boolean;
    /** Another round has come: the screen must begin on this column. */
    readonly arrives: (column: number, match?: string) => void;
    /** Whether the scroll stands still has changed: lines stop at the edge of the frame, or go past it. */
    readonly turns: () => void;
}

/** The share of a round left to scroll from which the view no longer waits. */
const NEAR = 0.15;
/** How far from its round or its group a scroll may rest, in pixels: browsers round. */
export const CLOSE = 2;

/** The scroll from round to round. It holds the only three positions a gesture may reach: the round before, this one, the next. */
export class Rounds {
    readonly #parts: Parts;
    readonly #answers: Answers;
    readonly #scroll: Scroll;
    #scale = 1;
    /** The first column the scroll holds. */
    #before = 0;
    /** The last pixels of a scroll run out while its round is already laid out: the stops stay as they are. */
    #landing = false;
    /** The share of a round left to scroll. */
    #remaining = 1;
    #still = true;
    /** The width of the scroll, as last laid out. */
    #room = 0;

    constructor(parts: Parts, answers: Answers) {
        this.#parts = parts;
        this.#answers = answers;
        this.#scroll = new Scroll(parts.across, 'left', {
            held: answers.held,
            moves: () => this.#scrolled(),
            rests: (way) => {
                if (!this.#isOutdated && !this.#arrive()) this.slide(way);
            },
        });
    }

    /** The scroll rests on the first round on screen. */
    get still(): boolean {
        return this.#still;
    }

    /** Wider, the browser moved the scroll back, and nobody asked for it: a redraw is coming. */
    get #isOutdated(): boolean {
        return this.#parts.across.clientWidth !== this.#room;
    }

    hasMore(way: Way): boolean {
        const { first, count, columns } = this.#answers.screen();
        return (way === 'left' && first > 0) || (way === 'right' && first + count < columns);
    }

    /** Asked before the next screen is laid out, which moves the scroll: how far from its round it is, or is going. */
    leave(sameRound: boolean): number {
        const screen = this.#answers.screen();
        const moved = sameRound && screen !== NOTHING && !this.#isOutdated ? this.#scroll.goal - this.#stop(screen.first) : 0;
        if (!this.#landing) this.#scroll.loosen();
        return moved;
    }

    /** The screen is laid out at this scale. */
    show(scale: number, moved: number): void {
        const { first } = this.#answers.screen();
        if (scale !== this.#scale) this.#landing = false;
        this.#scale = scale;
        this.#place();
        this.#room = this.#parts.across.clientWidth;
        if (!this.#landing) this.#scroll.jump(this.#stop(first) + moved);
        this.#still = this.#column() === first;
    }

    /** Nothing is drawn any more. */
    clear(): void {
        this.#landing = false;
        this.#still = true;
    }

    /** At once, whatever scroll is under way. */
    turnTo(column: number, match?: string): void {
        this.#landing = false;
        this.#answers.arrives(column, match);
    }

    /** Ends a slide on the round that way, when there is one. */
    slide(way: number): void {
        const { first } = this.#answers.screen();
        const column = way * (this.#scroll.position - this.#stop(first)) >= 0 ? first + way : first;
        this.#scroll.glide(this.#stop(this.hasMore(way > 0 ? 'right' : 'left') ? column : first));
    }

    /** The finger is up, or the wheel has stopped. */
    release(): void {
        if (this.#scroll.resting) this.#arrive();
    }

    tighten(): void {
        this.#scroll.tighten();
    }

    /** The scroll and the movement are both over: the three positions are set around the round that came. */
    recentre(): void {
        if (!this.#landing || !this.#scroll.resting || this.#answers.moving()) return;
        this.#landing = false;
        this.#scroll.loosen();
        this.#place();
        this.#scroll.jump(this.#stop(this.#answers.screen().first));
        this.#still = true;
        this.#answers.turns();
    }

    #place(): void {
        const { first, count, columns, end } = this.#answers.screen();
        const { across, down, board } = this.#parts;
        const { width, gap } = this.#parts.columns;
        const left = (column: number): number => column * (width + gap) * this.#scale;
        if (!this.#landing) this.#before = Math.max(0, first - 1);
        const start = left(this.#before);
        down.style.inlineSize = `${left(end - 1) + width * this.#scale - start}px`;
        board.style.marginInlineStart = `${-start / this.#scale}px`;

        if (this.#landing) return;
        const places = [first - 1, first, first + 1].filter((column) => column >= 0 && column <= columns - count).map((column) => ({ left: `${left(column) - start}px` }));
        marks(across, 'stop', places);
    }

    get #stops(): readonly HTMLElement[] {
        return [...this.#parts.across.querySelectorAll<HTMLElement>('.stop')];
    }

    /** Where the scroll rests with this column first. */
    #stop(column: number): number {
        return this.#stops[column - this.#before]?.offsetLeft ?? 0;
    }

    /** The column the scroll is on, unless it is between two. */
    #column(position = this.#scroll.position): number | undefined {
        const index = this.#stops.findIndex(({ offsetLeft }) => Math.abs(offsetLeft - position) < SLACK + CLOSE);
        return index < 0 ? undefined : this.#before + index;
    }

    #scrolled(): void {
        this.#nears();
        const still = this.#column() === this.#answers.screen().first;
        if (still === this.#still) return;
        this.#still = still;
        this.#answers.turns();
    }

    /** Close to its stop and still nearing it, the scroll is as good as over: its last pixels are its slowest. */
    #nears(): void {
        const far = this.#stops.map(({ offsetLeft }) => Math.abs(offsetLeft - this.#scroll.position));
        const least = Math.min(...far);
        const remaining = least / (this.#parts.columns.width * this.#scale);
        const nearing = remaining < this.#remaining;
        this.#remaining = remaining;
        const column = this.#before + far.indexOf(least);
        if (this.#landing || this.#answers.held() || !nearing || remaining > NEAR || column === this.#answers.screen().first) return;
        this.#landing = true;
        this.#answers.arrives(column);
    }

    /** At rest on another round, that round becomes the first. Not before: what is left of the movement would carry the new view further. */
    #arrive(): boolean {
        const column = this.#column();
        if (column === undefined) return false;
        if (column === this.#answers.screen().first) this.recentre();
        else this.turnTo(column);
        return true;
    }
}
