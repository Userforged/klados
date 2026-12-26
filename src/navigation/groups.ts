import type { Parts } from '../components/frame.ts';
import type { Rest } from './fit.ts';
import { CLOSE, Scroll } from './scroll.ts';

interface Answers {
    /** Where the scroll may rest, as last fitted. */
    readonly fit: () => Rest;
    readonly held: () => boolean;
    readonly moves: () => void;
    /** At rest, once ended on a whole group. */
    readonly rests: () => void;
}

/** The scroll from group to group, up and down, and the stops it may rest on. */
export class Groups {
    readonly scroll: Scroll;
    readonly #parts: Parts;
    readonly #answers: Answers;

    constructor(parts: Parts, answers: Answers) {
        this.#parts = parts;
        this.#answers = answers;
        this.scroll = new Scroll(parts.down, 'top', {
            held: answers.held,
            moves: answers.moves,
            rests: (way) => {
                this.settle(way);
                answers.rests();
            },
        });
    }

    #stop(index: number): number {
        return this.#answers.fit().stops[index] ?? 0;
    }

    get #last(): number {
        return this.#answers.fit().stops.length - 1;
    }

    /** The stop nearest to this position. */
    group(position: number = this.scroll.position): number {
        const far = this.#answers.fit().stops.map((stop) => Math.abs(stop - position));
        return far.indexOf(Math.min(...far));
    }

    /** Where it rests one group further that way, from the group it is on or going to; none past the ends. */
    beside(way: number): number | undefined {
        return this.#answers.fit().stops[this.group(this.scroll.goal) + way];
    }

    stepOf(side: number, group: number): number {
        const { first, last } = this.#answers.fit().sides[side] ?? { first: 0, last: 0 };
        return this.#stop(Math.min(first + group, last));
    }

    /** The side on screen at this position; none when both show. */
    sideAt(position?: number): number {
        const group = this.group(position);
        const { together, sides } = this.#answers.fit();
        return together ? -1 : sides.findIndex(({ first, last }) => group >= first && group <= last);
    }

    /** Ends a scroll on the next whole group that way, the last one at most: below, the visitor reads what the view left out. */
    settle(way: number, least: number = way > 0 ? 0 : this.#last): void {
        const { position } = this.scroll;
        if (this.isOutdated() || position > this.#stop(this.#last)) return;
        const { stops } = this.#answers.fit();
        const next = stops.findIndex((stop) => stop >= position - CLOSE);
        const group =
            way > 0
                ? Math.max(least, next)
                : Math.min(
                      least,
                      stops.findLastIndex((stop) => stop <= position + CLOSE),
                  );
        this.scroll.glide(this.#stop(Math.max(0, Math.min(group, this.#last))));
    }

    /** The page changed a size and the browser moved the scroll: a redraw is coming. */
    isOutdated(): boolean {
        const { head, pitch } = this.#answers.fit();
        return Math.abs(this.#parts.band - head) + Math.abs(this.#parts.pitch - pitch) > 1;
    }
}
