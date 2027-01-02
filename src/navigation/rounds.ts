import { marks, type Parts, SLACK } from '../components/frame.ts';
import type { Screen } from './screen.ts';
import { CLOSE, Scroll } from './scroll.ts';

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
    /** Where the scroll rests on each round it holds. */
    #stops: readonly number[] = [];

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

    /** Further on (1), or back (-1). */
    hasMore(way: number): boolean {
        const { first, count, columns } = this.#answers.screen();
        return way < 0 ? first > 0 : first + count < columns;
    }

    /** Asked before the next screen is laid out, which moves the scroll: how far from its round it is, or is going. */
    leave(sameRound: boolean): number {
        const moved = sameRound && !this.#isOutdated ? this.#scroll.goal - this.#stop(this.#answers.screen().first) : 0;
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

    /** What the scroll says is worth nothing until the next redraw. */
    clear(): void {
        this.#landing = false;
        this.#still = true;
        this.#room = 0;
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
        this.#scroll.glide(this.#stop(this.hasMore(way) ? column : first));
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
        const at = (column: number): number => column * (width + gap) * this.#scale;
        if (!this.#landing) this.#before = Math.max(0, first - 1);
        const start = at(this.#before);
        board.style.marginInlineStart = `${-start / this.#scale}px`; // each layout erases it
        if (this.#landing) return; // the browser still moves that scroll, and loses its way in one that changes width
        down.style.inlineSize = `${at(end - 1) + width * this.#scale - start}px`;
        const places = [first - 1, first, first + 1].filter((column) => column >= 0 && column <= columns - count).map((column) => at(column) - start);
        this.#stops = places.map(Math.round);
        marks(
            across,
            'stop',
            places.map((place) => ({ 'inset-inline-start': `${place}px` })),
        );
    }

    /** Where the scroll rests with this column first. */
    #stop(column: number): number {
        return this.#stops[column - this.#before] ?? 0;
    }

    /** The column the scroll is on, unless it is between two. */
    #column(position = this.#scroll.position): number | undefined {
        const index = this.#stops.findIndex((stop) => Math.abs(stop - position) < SLACK + CLOSE);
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
        const { position } = this.#scroll;
        const far = this.#stops.map((stop) => Math.abs(stop - position));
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
