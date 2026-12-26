import type { Way } from './gestures.ts';
import { marks, type Parts } from './parts.ts';
import { Scroll } from './scroll.ts';
import { SLACK } from './sheet.ts';
import { NOTHING, type Screen } from './zoom.ts';

interface Answers {
    readonly screen: () => Screen;
    /** A finger or a wheel is under way. */
    readonly held: () => boolean;
    /** A movement is under way. */
    readonly moving: () => boolean;
    /** Another round has come: the screen must begin on this column. */
    readonly arrives: (column: number) => void;
    /** At rest on the round already on screen. */
    readonly rests: () => void;
    /** Whether the scroll stands still has changed: lines stop at the edge of the frame, or go past it. */
    readonly turns: () => void;
}

/** What a redraw must not undo: how far the scroll was from its round, and the column it was sent to. */
interface Course {
    readonly moved: number;
    readonly heading: number;
}

/** The share of a round left to scroll from which the drawing no longer waits. */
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

    constructor(parts: Parts, answers: Answers) {
        this.#parts = parts;
        this.#answers = answers;
        this.#scroll = new Scroll(parts.across, 'left', {
            held: answers.held,
            moves: () => this.#scrolled(),
            rests: (way) => {
                if (!this.#arrive()) this.slide(way);
            },
        });
    }

    /** The scroll rests on the first round on screen. */
    get still(): boolean {
        return this.#still;
    }

    /** The column on screen, or the one on its way. */
    get heading(): number {
        return this.#column(this.#scroll.aim) ?? this.#answers.screen().first;
    }

    hasMore(way: Way): boolean {
        const { first, count, columns } = this.#answers.screen();
        return (way === 'left' && first > 0) || (way === 'right' && first + count < columns);
    }

    /** Asked before the next screen is laid out, which moves the scroll. */
    leave(next: Screen, sameRound: boolean): Course {
        const screen = this.#answers.screen();
        const course = {
            moved: sameRound && !this.#still && screen !== NOTHING ? this.#scroll.position - this.#stop(screen.first) : 0,
            heading: sameRound && this.#scroll.sent ? Math.min(this.heading, next.columns - next.count) : next.first,
        };
        if (!this.#landing) this.#scroll.loosen();
        return course;
    }

    /** The screen is laid out at this scale. */
    show(scale: number, { moved, heading }: Course): void {
        const { first } = this.#answers.screen();
        if (scale !== this.#scale) this.#landing = false;
        this.#scale = scale;
        this.#place();
        if (!this.#landing) {
            this.#scroll.jump(this.#stop(first) + moved);
            if (heading !== first) this.#scroll.glide(this.#stop(heading)); // Safari would stop there
        }
        this.#still = this.#column() === first;
    }

    /** Nothing is drawn any more. */
    clear(): void {
        this.#landing = false;
        this.#still = true;
    }

    /** One round that way, from where it is going. */
    step(way: number): void {
        const { columns, count } = this.#answers.screen();
        const column = this.heading + way;
        if (column >= 0 && column <= columns - count) this.turnTo(column);
    }

    /** The scroll leads there by itself when it is beside; further, or while a round still comes in, the drawing goes there at once. */
    turnTo(column: number): void {
        if (!this.#landing && this.#stops[column - this.#before]) this.#scroll.glide(this.#stop(column));
        else {
            this.#landing = false;
            this.#scroll.stop();
            this.#answers.arrives(column);
        }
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
        across.classList.toggle('last', end === columns);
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

    /** At rest on another round, that round becomes the first. Not before: what is left of the movement would carry the new drawing further. */
    #arrive(): boolean {
        const column = this.#column();
        if (column === undefined) return false;
        if (column !== this.#answers.screen().first) {
            this.#landing = false;
            this.#answers.arrives(column);
        } else if (this.#landing) this.recentre();
        else this.#answers.rests();
        return true;
    }
}
